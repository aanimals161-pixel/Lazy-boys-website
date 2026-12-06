/**
 * Lightweight in-memory rate limiter.
 *
 * Works per server instance (good enough for serverless burst protection and
 * always active in dev). For stronger global limits across many instances, put
 * the app behind a CDN/WAF rate rule (Vercel Firewall, Cloudflare, etc.).
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function now() {
  return Date.now();
}

function prune() {
  if (buckets.size < 5000) return;
  const t = now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= t) buckets.delete(key);
  }
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function rateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
}): { ok: boolean; remaining: number; retryAfterSeconds: number } {
  prune();
  const t = now();
  const current = buckets.get(options.key);

  if (!current || current.resetAt <= t) {
    buckets.set(options.key, { count: 1, resetAt: t + options.windowMs });
    return { ok: true, remaining: options.limit - 1, retryAfterSeconds: 0 };
  }

  if (current.count >= options.limit) {
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - t) / 1000)),
    };
  }

  current.count += 1;
  return {
    ok: true,
    remaining: options.limit - current.count,
    retryAfterSeconds: 0,
  };
}

export function rateLimitResponse(retryAfterSeconds: number, message: string): Response {
  return Response.json(
    { ok: false, error: message },
    {
      status: 429,
      headers: { "Retry-After": String(retryAfterSeconds) },
    },
  );
}
