import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createEmbeddings } from "@/lib/embeddings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH_SIZE = 10;

export async function POST() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("organization_id,role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile?.organization_id) {
    return NextResponse.json({ success: false, error: "Workspace profile is unavailable." }, { status: 403 });
  }
  if (!["owner", "admin"].includes(profile.role)) {
    return NextResponse.json({ success: false, error: "Only workspace owners and admins can generate embeddings." }, { status: 403 });
  }
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ success: false, error: "Add the server-side OPENAI_API_KEY to enable semantic indexing." }, { status: 503 });
  }

  const { data: chunks, error: fetchError } = await supabase
    .from("kb_chunks")
    .select("id,content")
    .eq("organization_id", profile.organization_id)
    .is("embedding", null)
    .order("created_at", { ascending: true })
    .limit(BATCH_SIZE);

  if (fetchError) {
    console.error("Knowledge embedding backfill lookup failed:", fetchError);
    return NextResponse.json({ success: false, error: "Could not load chunks awaiting semantic indexing." }, { status: 503 });
  }

  if (!chunks?.length) {
    return NextResponse.json({ success: true, data: { processed: 0, remaining: 0 } });
  }

  const embeddings = await createEmbeddings(chunks.map((chunk) => chunk.content));
  if (!embeddings || embeddings.length !== chunks.length) {
    return NextResponse.json({ success: false, error: "Embedding generation failed. Check the OpenAI key and try again." }, { status: 503 });
  }

  let processed = 0;
  for (let index = 0; index < chunks.length; index += 1) {
    const { data, error } = await supabase
      .from("kb_chunks")
      .update({ embedding: embeddings[index] })
      .eq("id", chunks[index].id)
      .eq("organization_id", profile.organization_id)
      .is("embedding", null)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Knowledge chunk embedding update failed:", error);
      return NextResponse.json({
        success: false,
        error: "Some chunks may have been indexed. Refresh and continue to retry safely.",
        data: { processed },
      }, { status: 503 });
    }
    if (data) processed += 1;
  }

  const { count, error: countError } = await supabase
    .from("kb_chunks")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", profile.organization_id)
    .is("embedding", null);

  if (countError) {
    console.error("Remaining knowledge embedding count failed:", countError);
    return NextResponse.json({ success: true, data: { processed, remaining: null } });
  }

  return NextResponse.json({ success: true, data: { processed, remaining: count ?? 0 } });
}
