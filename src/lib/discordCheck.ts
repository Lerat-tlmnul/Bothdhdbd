import {
  type DiscordCheckResult,
  computeBackoffSeconds,
  parseDiscordAttemptResponse,
  validateDiscordUsername,
} from './username.ts';

const DISCORD_ENDPOINT =
  'https://discord.com/api/v9/unique-username/username-attempt-unauthed';

const TAKEN_TTL_MS = 10 * 60 * 1000;
const AVAILABLE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 8000;
const REQUEST_TIMEOUT_MS = 6000;
const MAX_BATCH_SIZE = 5;

interface CacheEntry {
  result: DiscordCheckResult;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function pruneCacheIfNeeded() {
  if (cache.size <= MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(key);
    }
  }
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    cache.delete(oldestKey);
  }
}

export async function checkDiscordUsername(rawUsername: unknown): Promise<{
  httpStatus: number;
  payload: DiscordCheckResult;
}> {
  const validation = validateDiscordUsername(rawUsername);
  if (!validation.valid) {
    return {
      httpStatus: 400,
      payload: {
        username: validation.normalized,
        status: 'invalid',
        message: validation.error,
        checkedAt: new Date().toISOString(),
      },
    };
  }

  const username = validation.normalized;
  const now = Date.now();
  const cached = cache.get(username);
  if (cached && cached.expiresAt > now) {
    return {
      httpStatus: 200,
      payload: {
        ...cached.result,
        cached: true,
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(DISCORD_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'PseudoBot/1.0 (+https://discord.com)',
      },
      body: JSON.stringify({ username }),
      signal: controller.signal,
    });

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    const headerRetryAfter = response.headers.get('retry-after');
    if (
      response.status === 429 &&
      headerRetryAfter &&
      (!body || typeof body !== 'object' || !('retry_after' in body))
    ) {
      body = { retry_after: computeBackoffSeconds(headerRetryAfter) };
    }

    const parsed = parseDiscordAttemptResponse(response.status, body, username);

    if (parsed.status === 'taken') {
      pruneCacheIfNeeded();
      cache.set(username, { result: parsed, expiresAt: Date.now() + TAKEN_TTL_MS });
    } else if (parsed.status === 'available') {
      pruneCacheIfNeeded();
      cache.set(username, { result: parsed, expiresAt: Date.now() + AVAILABLE_TTL_MS });
    }

    return {
      httpStatus:
        parsed.status === 'rate_limited'
          ? 429
          : parsed.status === 'error'
            ? 502
            : 200,
      payload: parsed,
    };
  } catch (error) {
    const isAbort = error instanceof Error && error.name === 'AbortError';
    return {
      httpStatus: 504,
      payload: {
        username,
        status: 'error',
        message: isAbort
          ? 'Délai dépassé.'
          : 'Impossible de joindre Discord.',
        checkedAt: new Date().toISOString(),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkDiscordUsernamesBatch(rawUsernames: unknown): Promise<{
  httpStatus: number;
  results: DiscordCheckResult[];
}> {
  if (!Array.isArray(rawUsernames) || rawUsernames.length === 0) {
    return { httpStatus: 400, results: [] };
  }

  const slice = rawUsernames.slice(0, MAX_BATCH_SIZE);
  const results: DiscordCheckResult[] = [];
  // Check sequentially to avoid bursting a single IP and triggering Discord's shared 429 limiter.
  for (const item of slice) {
    const outcome = await checkDiscordUsername(item);
    results.push(outcome.payload);
    if (outcome.payload.status === 'rate_limited') {
      break;
    }
  }

  return {
    httpStatus: 200,
    results,
  };
}

export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  allow(key: string, now = Date.now()): { allowed: boolean; retryAfter: number } {
    const cutoff = now - this.windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfter = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, timestamps);
      return { allowed: false, retryAfter };
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);

    if (this.buckets.size > 2000) {
      for (const [bucketKey, list] of this.buckets) {
        if (list.length === 0 || list[list.length - 1] <= cutoff) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    return { allowed: true, retryAfter: 0 };
  }
}
