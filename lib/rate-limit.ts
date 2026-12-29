import { createHash } from "node:crypto";

const REQUEST_LIMIT = 20;
const WINDOW_MS = 60_000;
const REDIS_TIMEOUT_MS = 3_000;
const MAX_LOCAL_BUCKETS = 5_000;

type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfter: number };

const RATE_LIMIT_SCRIPT = [
  "local current = redis.call('INCR', KEYS[1])",
  "if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "local ttl = redis.call('PTTL', KEYS[1])",
  "return {current, ttl}",
].join("\n");

// Best-effort per-instance fallback keeps chat usable when shared Redis
// credentials are not configured. Redis remains the preferred distributed
// limiter; local buckets are intentionally bounded and expire automatically.
const localBuckets = new Map<string, { count: number; expiresAt: number }>();

function getClientAddress(request: Request): string | null {
  const forwardedFor =
    process.env.NODE_ENV === "production"
      ? request.headers.get("x-vercel-forwarded-for")
      : request.headers.get("x-vercel-forwarded-for") ??
        request.headers.get("x-forwarded-for");
  const address = forwardedFor?.split(",")[0]?.trim();
  return address || null;
}

function checkLocalRateLimit(key: string): RateLimitResult {
  const now = Date.now();
  const current = localBuckets.get(key);

  if (!current || current.expiresAt <= now) {
    if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
      for (const [bucketKey, bucket] of localBuckets) {
        if (bucket.expiresAt <= now) localBuckets.delete(bucketKey);
      }
      if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
        const oldestKey = localBuckets.keys().next().value;
        if (oldestKey) localBuckets.delete(oldestKey);
      }
    }
    localBuckets.set(key, { count: 1, expiresAt: now + WINDOW_MS });
    return { allowed: true };
  }

  current.count += 1;
  if (current.count > REQUEST_LIMIT) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((current.expiresAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

export async function checkChatRateLimit(
  request: Request
): Promise<RateLimitResult> {
  const clientAddress = getClientAddress(request) ?? "unknown";
  const addressHash = createHash("sha256").update(clientAddress).digest("hex");
  const redisKey = `chat-rate-limit:v1:${addressHash}`;

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!redisUrl || !redisToken) {
    return checkLocalRateLimit(redisKey);
  }

  try {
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
    console.error("Shared chat rate-limit unavailable; using local fallback:", error);
    return checkLocalRateLimit(redisKey);
  }
}
