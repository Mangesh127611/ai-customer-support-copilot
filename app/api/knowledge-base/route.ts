import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createEmbeddings } from "@/lib/embeddings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 120 * 1024;
const MAX_TITLE_LENGTH = 180;
const MAX_CONTENT_LENGTH = 100_000;
const MAX_CHUNK_LENGTH = 8_000;
const MAX_CHUNKS = 20;

async function readLimitedBody(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function splitIntoChunks(content: string): string[] {
  const paragraphs = content.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if (paragraph.length > MAX_CHUNK_LENGTH) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let offset = 0; offset < paragraph.length; offset += MAX_CHUNK_LENGTH) {
        chunks.push(paragraph.slice(offset, offset + MAX_CHUNK_LENGTH));
      }
      continue;
    }

    if (current && current.length + paragraph.length + 2 > MAX_CHUNK_LENGTH) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = current ? current + "\n\n" + paragraph : paragraph;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

async function getWorkspace() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Authentication required.", status: 401 as const };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("organization_id,role")
    .eq("id", user.id)
    .single();

  if (error || !profile?.organization_id) {
    return { error: "Workspace profile is unavailable.", status: 403 as const };
  }
  return { supabase, user, organizationId: profile.organization_id, role: profile.role };
}

export async function GET() {
  const workspace = await getWorkspace();
  if ("error" in workspace) {
    return NextResponse.json({ success: false, error: workspace.error }, { status: workspace.status });
  }

  const { data, error } = await workspace.supabase
    .from("kb_documents")
    .select("id,title,mime_type,status,created_at,error_message")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Knowledge base list failed:", error);
    return NextResponse.json({ success: false, error: "Could not load knowledge documents." }, { status: 503 });
  }

  const { count: pendingEmbeddings, error: pendingError } = await workspace.supabase
    .from("kb_chunks")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", workspace.organizationId)
    .is("embedding", null);

  if (pendingError) {
    console.error("Knowledge embedding status lookup failed:", pendingError);
  }

  return NextResponse.json({
    success: true,
    data: {
      documents: data,
      role: workspace.role,
      pendingEmbeddings: pendingError ? null : (pendingEmbeddings ?? 0),
      semanticIndexingConfigured: Boolean(process.env.OPENAI_API_KEY),
    },
  });
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  const isJson = contentType.includes("application/json");
  const isMultipart = contentType.includes("multipart/form-data");
  if (!isJson && !isMultipart) {
    return NextResponse.json({ success: false, error: "Use JSON text or multipart .txt upload." }, { status: 415 });
  }

  const workspace = await getWorkspace();
  if ("error" in workspace) {
    return NextResponse.json({ success: false, error: workspace.error }, { status: workspace.status });
  }

  try {
    const contentLength = request.headers.get("content-length");
    if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_REQUEST_BYTES) {
      return NextResponse.json({ success: false, error: "Request body is too large." }, { status: 413 });
    }

    const requestBody = await readLimitedBody(request);
    if (!requestBody) {
      return NextResponse.json({ success: false, error: "Request body is too large." }, { status: 413 });
    }

    let titleValue: unknown;
    let contentValue: unknown;
    let uploadFile: File | null = null;

    if (isMultipart) {
      const boundedRequest = new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body: requestBody as unknown as BodyInit,
      });
      const form = await boundedRequest.formData();
      titleValue = form.get("title");
      const fileValue = form.get("file");
      if (fileValue instanceof File) {
        uploadFile = fileValue;
        if (uploadFile.size > MAX_CONTENT_LENGTH) {
          return NextResponse.json({ success: false, error: "Text file must be 100 KB or smaller." }, { status: 413 });
        }
        if (!uploadFile.name.toLowerCase().endsWith(".txt") ||
            (uploadFile.type && uploadFile.type !== "text/plain")) {
          return NextResponse.json({ success: false, error: "Only plain .txt files are supported." }, { status: 415 });
        }
        contentValue = await uploadFile.text();
        if (typeof titleValue !== "string" || !titleValue.trim()) {
          titleValue = uploadFile.name.replace(/\.txt$/i, "");
        }
      } else {
        contentValue = form.get("content");
      }
    } else {
      const rawBody = new TextDecoder().decode(requestBody);
      let body: unknown;
      try {
        body = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ success: false, error: "Request body must be valid JSON." }, { status: 400 });
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return NextResponse.json({ success: false, error: "A JSON object is required." }, { status: 400 });
      }
      const input = body as { title?: unknown; content?: unknown };
      titleValue = input.title;
      contentValue = input.content;
    }

    if (typeof titleValue !== "string" || typeof contentValue !== "string") {
      return NextResponse.json({ success: false, error: "Title and text content are required." }, { status: 400 });
    }

    const title = titleValue.trim();
    const content = contentValue.replace(/\r\n/g, "\n").trim();
    if (!title || title.length > MAX_TITLE_LENGTH) {
      return NextResponse.json({ success: false, error: "Title must be 1–" + MAX_TITLE_LENGTH + " characters." }, { status: 400 });
    }
    if (!content || content.length > MAX_CONTENT_LENGTH) {
      return NextResponse.json({ success: false, error: "Content must be 1–" + MAX_CONTENT_LENGTH + " characters." }, { status: 400 });
    }

    const chunks = splitIntoChunks(content);
    if (!chunks.length || chunks.length > MAX_CHUNKS) {
      return NextResponse.json({ success: false, error: "Document is too large after splitting (maximum " + MAX_CHUNKS + " sections)." }, { status: 413 });
    }

    const { data: document, error: documentError } = await workspace.supabase
      .from("kb_documents")
      .insert({
        organization_id: workspace.organizationId,
        uploaded_by: workspace.user.id,
        title,
        storage_path: "inline://pending",
        mime_type: "text/plain",
        status: "queued",
      })
      .select("id,title,mime_type,status,created_at")
      .single();

    if (documentError || !document) {
      console.error("Knowledge document creation failed:", documentError);
      return NextResponse.json({ success: false, error: "Could not create this knowledge document." }, { status: 503 });
    }

    let storagePath = "inline://" + document.id;
    if (uploadFile) {
      const safeName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "knowledge.txt";
      storagePath = workspace.organizationId + "/" + workspace.user.id + "/" + document.id + "-" + safeName;
      const { error: uploadError } = await workspace.supabase.storage
        .from("workspace-knowledge")
        .upload(storagePath, uploadFile, { contentType: "text/plain", upsert: false });
      if (uploadError) {
        console.error("Knowledge text upload failed:", uploadError);
        await workspace.supabase.from("kb_documents").update({ status: "failed", error_message: "Text file upload failed." }).eq("id", document.id);
        return NextResponse.json({ success: false, error: "Could not upload the text file. Apply the knowledge storage migration and retry." }, { status: 503 });
      }
    }

    const { error: locatorError } = await workspace.supabase
      .from("kb_documents")
      .update({ storage_path: storagePath })
      .eq("id", document.id);
    if (locatorError) {
      console.error("Knowledge document locator update failed:", locatorError);
      await workspace.supabase.from("kb_documents").update({ status: "failed", error_message: "Document setup failed." }).eq("id", document.id);
      return NextResponse.json({ success: false, error: "Could not prepare this document." }, { status: 503 });
    }

    // Embeddings are optional: if the model/key is unavailable, keyword search still works.
    const embeddings = await createEmbeddings(chunks);
    const rows = chunks.map((chunk, index) => ({
      organization_id: workspace.organizationId,
      document_id: document.id,
      content: chunk,
      ...(embeddings ? { embedding: embeddings[index] } : {}),
      metadata: { title, chunk_index: index + 1, chunk_count: chunks.length },
    }));
    const { error: chunkError } = await workspace.supabase.from("kb_chunks").insert(rows);

    if (chunkError) {
      console.error("Knowledge chunk insertion failed:", chunkError);
      await workspace.supabase.from("kb_documents")
        .update({ status: "failed", error_message: "Content indexing failed. Please retry with a shorter document." })
        .eq("id", document.id);
      return NextResponse.json({ success: false, error: "The document was saved but its content could not be indexed." }, { status: 503 });
    }

    const { data: readyDocument, error: readyError } = await workspace.supabase
      .from("kb_documents")
      .update({ status: "ready", error_message: null })
      .eq("id", document.id)
      .select("id,title,mime_type,status,created_at")
      .single();

    if (readyError || !readyDocument) {
      console.error("Knowledge document status update failed:", readyError);
      return NextResponse.json({ success: false, error: "Content was indexed, but status could not be updated." }, { status: 503 });
    }

    return NextResponse.json({
      success: true,
      data: { ...readyDocument, semanticIndexed: Boolean(embeddings) },
    }, { status: 201 });
  } catch (error) {
    console.error("Knowledge base create failed:", error);
    return NextResponse.json({ success: false, error: "Invalid request or unable to save document." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const workspace = await getWorkspace();
  if ("error" in workspace) {
    return NextResponse.json({ success: false, error: workspace.error }, { status: workspace.status });
  }

  const id = new URL(request.url).searchParams.get("id");
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!id || !uuidPattern.test(id)) {
    return NextResponse.json({ success: false, error: "A valid document ID is required." }, { status: 400 });
  }

  const { data: profile, error: profileError } = await workspace.supabase
    .from("profiles").select("role").eq("id", workspace.user.id).single();
  if (profileError || !profile || !["owner", "admin"].includes(profile.role)) {
    return NextResponse.json({ success: false, error: "Only workspace owners and admins can delete knowledge documents." }, { status: 403 });
  }

  const { data: document, error: lookupError } = await workspace.supabase
    .from("kb_documents")
    .select("id,storage_path")
    .eq("id", id)
    .eq("organization_id", workspace.organizationId)
    .maybeSingle();
  if (lookupError) {
    console.error("Knowledge document lookup before delete failed:", lookupError);
    return NextResponse.json({ success: false, error: "Could not find this document." }, { status: 503 });
  }
  if (!document) return NextResponse.json({ success: false, error: "Document not found." }, { status: 404 });

  if (!document.storage_path.startsWith("inline://")) {
    const { error: storageError } = await workspace.supabase.storage
      .from("workspace-knowledge")
      .remove([document.storage_path]);
    if (storageError) {
      console.error("Knowledge file removal failed:", storageError);
      return NextResponse.json({ success: false, error: "Could not remove the stored text file." }, { status: 503 });
    }
  }

  const { data, error } = await workspace.supabase
    .from("kb_documents")
    .delete()
    .eq("id", id)
    .eq("organization_id", workspace.organizationId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Knowledge document deletion failed:", error);
    return NextResponse.json({ success: false, error: "Could not delete this document." }, { status: 503 });
  }
  if (!data) {
    return NextResponse.json({ success: false, error: "Document not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: { id: data.id } });
}
