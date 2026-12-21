/**
 * In-process login rate limiter (local-development & single-instance defense-in-depth).
 *
 * IMPORTANT PRODUCTION LIMITATION:
 * This implementation stores attempt counters in process memory (Map). In multi-instance
 * or serverless deployments (e.g., Vercel), each instance maintains isolated memory and
 * cold starts clear counters. Distributed rate limiting requires shared external state
 * (such as Redis / Upstash) or a dedicated database-backed throttling store.
 */

interface RateLimitBucket {
  attempts: number;
  windowStart: number;
  blockedUntil: number | null;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes temporary cooldown
const MAX_FAILED_ATTEMPTS = 5;
const MAX_BUCKETS = 2000;

const buckets = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number): void {
  if (buckets.size <= MAX_BUCKETS) return;
  for (const [key, bucket] of buckets.entries()) {
    const isWindowExpired = now - bucket.windowStart > WINDOW_MS;
    const isBlockExpired = !bucket.blockedUntil || now >= bucket.blockedUntil;
    if (isWindowExpired && isBlockExpired) {
      buckets.delete(key);
    }
  }
}

export function checkLoginRateLimit(keys: string[]): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  let maxRetryAfterMs = 0;

  for (const key of keys) {
    const bucket = buckets.get(key);
    if (!bucket) continue;

    if (bucket.blockedUntil !== null) {
      if (now < bucket.blockedUntil) {
        maxRetryAfterMs = Math.max(maxRetryAfterMs, bucket.blockedUntil - now);
      } else {
        // Cooldown elapsed; reset bucket so legitimate users are never permanently locked out
        buckets.delete(key);
      }
    } else if (now - bucket.windowStart > WINDOW_MS) {
      buckets.delete(key);
    }
  }

  if (maxRetryAfterMs > 0) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(maxRetryAfterMs / 1000),
    };
  }

  return { allowed: true };
}

export function recordFailedLoginAttempt(keys: string[]): void {
  const now = Date.now();
  pruneExpiredBuckets(now);

  for (const key of keys) {
    const existing = buckets.get(key);
    if (!existing || now - existing.windowStart > WINDOW_MS) {
      buckets.set(key, {
        attempts: 1,
        windowStart: now,
        blockedUntil: null,
      });
      continue;
    }

    const nextAttempts = existing.attempts + 1;
    buckets.set(key, {
      attempts: nextAttempts,
      windowStart: existing.windowStart,
      blockedUntil: nextAttempts >= MAX_FAILED_ATTEMPTS ? now + COOLDOWN_MS : existing.blockedUntil,
    });
  }
}

export function clearLoginRateLimit(keys: string[]): void {
  for (const key of keys) {
    buckets.delete(key);
  }
}
