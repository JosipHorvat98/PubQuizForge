// file: lib/rate-limit.ts
import "server-only";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export type RateLimitResult = {
    allowed: boolean;
    retryAfterSeconds: number;
};

export function getClientIp(request: Request): string {
    const forwarded = request.headers.get("x-forwarded-for");

    if (forwarded) {
        const first = forwarded.split(",")[0]?.trim();

        if (first) {
            return first;
        }
    }

    return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Best-effort in-memory rate limiter (per serverless instance).
 *
 * It stops casual form spam and accidental double submits. For global,
 * cross-instance limits move this to Upstash Redis or Vercel KV.
 */
export function checkRateLimit(
    request: Request,
    scope: string,
    options: { limit: number; windowMs: number }
): RateLimitResult {
    const now = Date.now();
    const key = `${scope}:${getClientIp(request)}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
        if (buckets.size >= MAX_BUCKETS) {
            for (const [bucketKey, bucket] of buckets) {
                if (bucket.resetAt <= now) {
                    buckets.delete(bucketKey);
                }
            }
        }

        buckets.set(key, { count: 1, resetAt: now + options.windowMs });

        return { allowed: true, retryAfterSeconds: 0 };
    }

    existing.count += 1;

    if (existing.count > options.limit) {
        return {
            allowed: false,
            retryAfterSeconds: Math.max(
                1,
                Math.ceil((existing.resetAt - now) / 1000)
            )
        };
    }

    return { allowed: true, retryAfterSeconds: 0 };
}

/** Hidden form field: humans never fill it, bots usually do. */
export function isHoneypotTripped(value: unknown): boolean {
    return typeof value === "string" && value.trim().length > 0;
}
