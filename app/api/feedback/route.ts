import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_REQUEST_BYTES = 4 * 1024;

async function readLimitedBody(request: Request): Promise<{ text: string; tooLarge: boolean }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_REQUEST_BYTES) {
    return { text: "", tooLarge: true };
  }
  if (!request.body) return { text: "", tooLarge: false };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return { text: "", tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { text: new TextDecoder().decode(body), tooLarge: false };
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      return NextResponse.json({ success: false, error: "Content-Type must be application/json." }, { status: 415 });
    }
    const { text: rawBody, tooLarge } = await readLimitedBody(request);
    if (tooLarge) {
      return NextResponse.json({ success: false, error: "Request body is too large." }, { status: 413 });
    }
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, error: "Request body must be valid JSON." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "A JSON object is required." }, { status: 400 });
    }
    const input = body as { messageId?: unknown; rating?: unknown };
    if (typeof input.messageId !== "string" || !UUID_PATTERN.test(input.messageId) ||
        (input.rating !== "helpful" && input.rating !== "not_helpful")) {
      return NextResponse.json({ success: false, error: "A valid message ID and feedback rating are required." }, { status: 400 });
    }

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

    const { data: message, error: messageError } = await supabase
      .from("messages")
      .select("id,conversation_id")
      .eq("id", input.messageId)
      .eq("organization_id", profile.organization_id)
      .eq("sender", "assistant")
      .single();
    if (messageError || !message) {
      return NextResponse.json({ success: false, error: "Assistant response not found." }, { status: 404 });
    }

    const feedbackMetadata = { message_id: message.id, user_id: user.id, rating: input.rating };
    const { data: initialFeedback, error: lookupError } = await supabase
      .from("analytics_events")
      .select("id,metadata")
      .eq("organization_id", profile.organization_id)
      .eq("event_type", "response_feedback")
      .contains("metadata", { message_id: message.id, user_id: user.id })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    let existingFeedback = initialFeedback;
    if (lookupError) {
      console.error("Response feedback lookup failed:", lookupError);
      return NextResponse.json({ success: false, error: "Could not save feedback." }, { status: 503 });
    }

    if (existingFeedback) {
      // Allow the workspace user to change their rating without creating duplicate events.
      const { error } = await supabase
        .from("analytics_events")
        .update({ metadata: feedbackMetadata })
        .eq("id", existingFeedback.id)
        .eq("organization_id", profile.organization_id);
      if (error) {
        console.error("Response feedback update failed:", error);
        return NextResponse.json({ success: false, error: "Could not update feedback." }, { status: 503 });
      }
    } else {
      const { error } = await supabase.from("analytics_events").insert({
        organization_id: profile.organization_id,
        conversation_id: message.conversation_id,
        event_type: "response_feedback",
        metadata: feedbackMetadata,
      });
      if (error?.code === "23505") {
        const retry = await supabase
          .from("analytics_events")
          .select("id,metadata")
          .eq("organization_id", profile.organization_id)
          .eq("event_type", "response_feedback")
          .contains("metadata", { message_id: message.id, user_id: user.id })
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        if (retry.error || !retry.data) {
          console.error("Concurrent feedback lookup failed:", retry.error ?? error);
          return NextResponse.json({ success: false, error: "Could not save feedback." }, { status: 503 });
        }
        const retryUpdate = await supabase
          .from("analytics_events")
          .update({ metadata: feedbackMetadata })
          .eq("id", retry.data.id)
          .eq("organization_id", profile.organization_id);
        if (retryUpdate.error) {
          console.error("Concurrent feedback update failed:", retryUpdate.error);
          return NextResponse.json({ success: false, error: "Could not update feedback." }, { status: 503 });
        }
      } else if (error) {
        console.error("Response feedback save failed:", error);
        return NextResponse.json({ success: false, error: "Could not save feedback." }, { status: 503 });
      }
    }

    const storedRating = input.rating;
    return NextResponse.json({ success: true, data: { rating: storedRating } });
  } catch (error) {
    console.error("Feedback API failed:", error);
    return NextResponse.json({ success: false, error: "Unable to save feedback." }, { status: 400 });
  }
}
