import OpenAI from "openai";

const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_TIMEOUT_MS = 10_000;

function getClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  return apiKey ? new OpenAI({ apiKey, timeout: EMBEDDING_TIMEOUT_MS, maxRetries: 1 }) : null;
}

/** Returns null when OpenAI is not configured or embedding generation fails. */
export async function createEmbeddings(input: string[]): Promise<number[][] | null> {
  const client = getClient();
  if (!client || input.length === 0) return null;
  try {
    const response = await client.embeddings.create({
      model: EMBEDDING_MODEL,
      input: input.map((value) => value.slice(0, 8_000)),
      encoding_format: "float",
    });
    const ordered = [...response.data].sort((a, b) => a.index - b.index);
    if (ordered.length !== input.length || ordered.some((item) => item.embedding.length !== 1536)) return null;
    return ordered.map((item) => item.embedding);
  } catch (error) {
    console.error("Knowledge embedding generation failed; retaining full-text fallback:", error);
    return null;
  }
}

export async function createQueryEmbedding(input: string): Promise<number[] | null> {
  const embeddings = await createEmbeddings([input]);
  return embeddings?.[0] ?? null;
}
