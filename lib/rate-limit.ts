import { createHash } from "node:crypto";

const REQUEST_LIMIT = 20;
const WINDOW_MS = 60_000;
const REDIS_TIMEOUT_MS = 3_000;

type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfter: number }
  | { allowed: false; unavailable: true };

const RATE_LIMIT_SCRIPT = [
  "local current = redis.call('INCR', KEYS[1])",
  "if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "local ttl = redis.call('PTTL', KEYS[1])",
  "return {current, ttl}",
].join("\n");

function getClientAddress(request: Request): string | null {
  // In production, only trust Vercel's platform-provided client IP header.
  // Never fall back to x-forwarded-for there: clients may be able to spoof it
  // on non-Vercel paths and obtain fresh rate-limit buckets.
  const forwardedFor =
    process.env.NODE_ENV === "production"
      ? request.headers.get("x-vercel-forwarded-for")
      : request.headers.get("x-vercel-forwarded-for") ??
        request.headers.get("x-forwarded-for");
  const address = forwardedFor?.split(",")[0]?.trim();
  return address || null;
}

export async function checkChatRateLimit(
  request: Request
): Promise<RateLimitResult> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!redisUrl || !redisToken) {
    if (process.env.NODE_ENV !== "production") {
      return { allowed: true };
    }
    console.error("Chat rate limiting is unavailable: Upstash is not configured.");
    return { allowed: false, unavailable: true };
  }

  const clientAddress = getClientAddress(request);
  if (!clientAddress) {
    console.error("Chat rate limiting is unavailable: trusted client IP header is missing.");
    return { allowed: false, unavailable: true };
  }

  try {
    const addressHash = createHash("sha256")
      .update(clientAddress)
      .digest("hex");
    const redisKey = `chat-rate-limit:v1:${addressHash}`;

    const response = await fetch(redisUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        RATE_LIMIT_SCRIPT,
        "1",
        redisKey,
        String(WINDOW_MS),
      ]),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Upstash returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      !("result" in payload) ||
      !Array.isArray(payload.result) ||
      typeof payload.result[0] !== "number" ||
      typeof payload.result[1] !== "number"
    ) {
      throw new Error("Upstash returned an invalid rate-limit response.");
    }

    const [count, ttl] = payload.result;
    if (count > REQUEST_LIMIT) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil(ttl / 1000)),
      };
    }

    return { allowed: true };
  } catch (error) {
    console.error("Chat rate-limit check failed:", error);
    return { allowed: false, unavailable: true };
  }
}
