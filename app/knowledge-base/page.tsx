"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Document = {
  id: string;
  title: string;
  mime_type: string;
  status: "queued" | "processing" | "ready" | "failed";
  created_at: string;
  error_message?: string | null;
};

export default function KnowledgeBasePage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [canDelete, setCanDelete] = useState(false);
  const [pendingEmbeddings, setPendingEmbeddings] = useState<number | null>(null);
  const [semanticIndexingConfigured, setSemanticIndexingConfigured] = useState(false);
  const [reembedding, setReembedding] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDocuments = useCallback(async () => {
    try {
      const response = await fetch("/api/knowledge-base", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load documents.");
      setDocuments(result.data.documents);
      setCanDelete(["owner", "admin"].includes(result.data.role));
      setPendingEmbeddings(typeof result.data.pendingEmbeddings === "number" ? result.data.pendingEmbeddings : null);
      setSemanticIndexingConfigured(result.data.semanticIndexingConfigured === true);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(() => loadDocuments()); }, [loadDocuments]);

  async function deleteDocument(id: string) {
    if (!canDelete || !window.confirm("Delete this knowledge document? This cannot be undone.")) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/knowledge-base?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not delete document.");
      setNotice("Knowledge document deleted.");
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete document.");
    }
  }

  async function generateMissingEmbeddings() {
    if (!canDelete || reembedding || pendingEmbeddings === null || pendingEmbeddings === 0) return;
    setReembedding(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/knowledge-base/reembed", { method: "POST" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not generate embeddings.");
      const processed = Number(result.data?.processed ?? 0);
      const remaining = typeof result.data?.remaining === "number" ? result.data.remaining : null;
      setPendingEmbeddings(remaining);
      setNotice(remaining === 0
        ? `Semantic indexing complete. Generated embeddings for ${processed} chunks in this batch.`
        : `Generated embeddings for ${processed} chunks. ${remaining === null ? "Refresh to check what remains." : `${remaining} chunks remain; run the action again to continue.`}`);
      if (remaining === null) await loadDocuments();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not generate embeddings.";
      if (/embedding generation failed|OPENAI_API_KEY|available API credits|billing/i.test(message)) {
        setNotice("Semantic indexing needs an active OpenAI API key with available API credits. You can skip this for now; full-text search remains available.");
      } else {
        setError(message);
      }
    } finally {
      setReembedding(false);
    }
  }

  async function addDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = file
        ? await fetch("/api/knowledge-base", {
            method: "POST",
            body: (() => {
              const form = new FormData();
              form.set("title", title);
              form.set("file", file);
              return form;
            })(),
          })
        : await fetch("/api/knowledge-base", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title, content }),
          });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not save document.");
      setTitle("");
      setContent("");
      setFile(null);
      setNotice(result.data?.semanticIndexed
        ? "Knowledge document saved and indexed for keyword and semantic search."
        : "Knowledge document saved and added to full-text search. Semantic indexing can be enabled later with an OpenAI API key and API credits.");
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save document.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <p className="text-sm text-slate-400">Support Copilot</p>
        <h1 className="mt-2 text-3xl font-bold">Knowledge Base</h1>
        <p className="mt-2 text-slate-400">Add workspace-approved information for your support team.</p>

        <form onSubmit={addDocument} className="mt-8 space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-lg font-semibold">Add knowledge</h2>
          <label className="block text-sm text-slate-300">
            Document title
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} required={!file}
              placeholder="e.g. Support policies" className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-slate-500" />
          </label>
          <label className="block text-sm text-slate-300">
            Upload a text file (.txt, max 100 KB)
            <input type="file" accept=".txt,text/plain" onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="mt-2 block w-full text-sm text-slate-400 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-800 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-700" />
            {file && <span className="mt-1 block text-xs text-slate-500">{file.name} · {Math.ceil(file.size / 1024)} KB</span>}
          </label>
          <label className="block text-sm text-slate-300">
            Or paste content
            <textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={100000} required={!file} rows={9}
              placeholder="Paste service policies, FAQs, troubleshooting steps, or company documentation..."
              className="mt-2 w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-slate-500" />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">{content.length.toLocaleString()} / 100,000 characters</p>
            <button type="submit" disabled={saving || (!title.trim() && !file) || (!content.trim() && !file)}
              className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving..." : "Save knowledge"}
            </button>
          </div>
        </form>

        {error && <p role="alert" className="mt-4 rounded-xl border border-red-900 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-xl border border-emerald-900 bg-emerald-950/30 p-3 text-sm text-emerald-200">{notice}</p>}

        {canDelete && pendingEmbeddings !== null && pendingEmbeddings > 0 && (
          <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold">Semantic search indexing</h2>
                <p className="mt-1 text-sm text-slate-400">
                  {pendingEmbeddings.toLocaleString()} existing knowledge chunks do not have embeddings yet.
                  Generate them in small batches of up to 10.
                </p>
              </div>
              <button type="button" onClick={() => void generateMissingEmbeddings()} disabled={reembedding}
                className="rounded-xl border border-slate-600 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                {reembedding ? "Generating..." : "Generate missing embeddings"}
              </button>
            </div>
          </section>
        )}
        {canDelete && !semanticIndexingConfigured && pendingEmbeddings !== null && pendingEmbeddings > 0 && (
          <p className="mt-4 rounded-xl border border-slate-800 bg-slate-900 p-3 text-sm text-slate-400">
            Semantic indexing is paused because no OpenAI API key is configured. Knowledge documents remain searchable with full-text search.
          </p>
        )}
        {canDelete && pendingEmbeddings === null && (
          <p className="mt-4 text-xs text-slate-500">Semantic indexing status is currently unavailable.</p>
        )}

        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Workspace documents</h2>
            <button onClick={() => { setLoading(true); void loadDocuments(); }} className="text-sm text-slate-400 hover:text-white">Refresh</button>
          </div>
          {loading ? <p className="text-sm text-slate-400">Loading documents...</p> :
            documents.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">No documents yet. Add your first knowledge document above.</div> :
            <div className="space-y-3">
              {documents.map((document) => (
                <article key={document.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate font-medium">{document.title}</h3>
                    <p className="mt-1 text-xs text-slate-500">{new Date(document.created_at).toLocaleString()} · Text document</p>
                    {document.error_message && <p className="mt-1 text-xs text-red-300">{document.error_message}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-3 py-1 text-xs capitalize ${document.status === "ready" ? "bg-emerald-950 text-emerald-300" : document.status === "failed" ? "bg-red-950 text-red-300" : "bg-amber-950 text-amber-300"}`}>{document.status}</span>
                    {canDelete && <button onClick={() => void deleteDocument(document.id)} className="text-xs text-red-300 hover:text-red-200">Delete</button>}
                  </div>
                </article>
              ))}
            </div>}
        </section>
        <p className="mt-8 text-xs leading-5 text-slate-500">Supports pasted text and private, tenant-scoped .txt uploads. New documents are automatically embedded for semantic search when the workspace OpenAI key is configured; otherwise keyword search remains available. PDF and office-file extraction are planned next.</p>
      </div>
    </main>
  );
}
