import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("organization_id").eq("id", user.id).single();
    if (profileError || !profile?.organization_id) {
      return NextResponse.json({ success: false, error: "Workspace profile is unavailable." }, { status: 403 });
    }

    const { data: conversations, error: conversationError } = await supabase
      .from("conversations")
      .select("id,customer_name,status,created_at")
      .eq("organization_id", profile.organization_id)
      .order("created_at", { ascending: false })
      .limit(30);

    if (conversationError) {
      console.error("Conversation history lookup failed:", conversationError);
      return NextResponse.json({ success: false, error: "Could not load conversation history." }, { status: 503 });
    }

    const ids = (conversations ?? []).map((item) => item.id);
    if (!ids.length) return NextResponse.json({ success: true, data: [] });

    const { data: messages, error: messagesError } = await supabase
      .from("messages")
      .select("id,conversation_id,sender,content,sources,confidence,created_at")
      .eq("organization_id", profile.organization_id)
      .in("conversation_id", ids)
      .order("created_at", { ascending: false })
      .limit(500);

    if (messagesError) {
      console.error("Conversation messages lookup failed:", messagesError);
      return NextResponse.json({ success: false, error: "Could not load conversation messages." }, { status: 503 });
    }

    const { data: feedbackEvents, error: feedbackError } = await supabase
      .from("analytics_events")
      .select("conversation_id,metadata")
      .eq("organization_id", profile.organization_id)
      .eq("event_type", "response_feedback")
      .contains("metadata", { user_id: user.id })
      .in("conversation_id", ids)
      .order("created_at", { ascending: false })
      .limit(500);

    if (feedbackError) {
      console.error("Conversation feedback lookup failed:", feedbackError);
      return NextResponse.json({ success: false, error: "Could not load conversation feedback." }, { status: 503 });
    }

    const feedbackByMessage = new Map<string, "helpful" | "not_helpful">();
    for (const event of feedbackEvents ?? []) {
      const metadata = event.metadata;
      if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) continue;
      const messageId = metadata.message_id;
      const rating = metadata.rating;
      if (typeof messageId === "string" && (rating === "helpful" || rating === "not_helpful") && !feedbackByMessage.has(messageId)) {
        feedbackByMessage.set(messageId, rating);
      }
    }

    const grouped = new Map<string, typeof messages>();
    for (const message of messages ?? []) {
      const current = grouped.get(message.conversation_id) ?? [];
      current.push(message);
      grouped.set(message.conversation_id, current);
    }

    // The query is newest-first and capped to keep history responses bounded.
    // Reverse each conversation so the UI still receives chronological messages.
    for (const conversationMessages of grouped.values()) {
      conversationMessages.reverse();
    }

    return NextResponse.json({
      success: true,
      data: (conversations ?? []).map((conversation) => ({
        ...conversation,
        messages: (grouped.get(conversation.id) ?? []).map((message) => ({
          ...message,
          feedback: feedbackByMessage.get(message.id) ?? null,
        })),
      })),
    });
  } catch (error) {
    console.error("Conversation history API failed:", error);
    return NextResponse.json({ success: false, error: "Unable to load conversation history." }, { status: 500 });
  }
}
