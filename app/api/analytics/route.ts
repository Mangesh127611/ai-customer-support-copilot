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

    const [total, answered, escalated, feedbackTotal, helpfulFeedback, responseTimes] = await Promise.all([
      supabase.from("analytics_events").select("id", { count: "exact", head: true })
        .eq("organization_id", profile.organization_id).eq("event_type", "chat_response"),
      supabase.from("analytics_events").select("id", { count: "exact", head: true })
        .eq("organization_id", profile.organization_id).eq("event_type", "chat_response").eq("resolved_by_ai", true),
      supabase.from("analytics_events").select("id", { count: "exact", head: true })
        .eq("organization_id", profile.organization_id).eq("event_type", "chat_response").eq("escalated", true),
      supabase.from("analytics_events").select("id", { count: "exact", head: true })
        .eq("organization_id", profile.organization_id).eq("event_type", "response_feedback"),
      supabase.from("analytics_events").select("id", { count: "exact", head: true })
        .eq("organization_id", profile.organization_id).eq("event_type", "response_feedback")
        .contains("metadata", { rating: "helpful" }),
      supabase.from("analytics_events").select("response_time_ms")
        .eq("organization_id", profile.organization_id).eq("event_type", "chat_response")
        .not("response_time_ms", "is", null).order("created_at", { ascending: false }).limit(500),
    ]);

    const failed = [total.error, answered.error, escalated.error, feedbackTotal.error, helpfulFeedback.error, responseTimes.error].find(Boolean);
    if (failed) {
      console.error("Analytics query failed:", failed);
      return NextResponse.json({ success: false, error: "Could not load workspace analytics." }, { status: 503 });
    }

    const totalQuestions = total.count ?? 0;
    const answeredQuestions = answered.count ?? 0;
    const escalations = escalated.count ?? 0;
    const feedbackCount = feedbackTotal.count ?? 0;
    const helpfulCount = helpfulFeedback.count ?? 0;
    const measuredTimes = (responseTimes.data ?? []).map((item) => item.response_time_ms).filter((value): value is number => typeof value === "number");
    const averageResponseTimeMs = measuredTimes.length
      ? Math.round(measuredTimes.reduce((sum, value) => sum + value, 0) / measuredTimes.length)
      : null;
    return NextResponse.json({
      success: true,
      data: {
        totalQuestions,
        answeredQuestions,
        escalations,
        resolutionRate: totalQuestions ? Math.round(answeredQuestions / totalQuestions * 100) : 0,
        feedbackCount,
        helpfulnessRate: feedbackCount ? Math.round(helpfulCount / feedbackCount * 100) : 0,
        averageResponseTimeMs,
      },
    });
  } catch (error) {
    console.error("Analytics API failed:", error);
    return NextResponse.json({ success: false, error: "Unable to load analytics." }, { status: 500 });
  }
}
