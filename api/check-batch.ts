import type { IncomingMessage, ServerResponse } from 'node:http';
import { SlidingWindowLimiter, checkDiscordUsernamesBatch } from '../src/lib/discordCheck.ts';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => VercelResponse;
}

const limiter = new SlidingWindowLimiter(60, 60_000);

function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].split(',')[0].trim();
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

function extractUsernames(req: VercelRequest): unknown {
  if (req.body && typeof req.body === 'object' && 'usernames' in req.body) {
    return (req.body as { usernames?: unknown }).usernames;
  }

  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body) as { usernames?: unknown };
      return parsed.usernames;
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  const clientIp = getClientIp(req);
  const limit = limiter.allow(clientIp);
  if (!limit.allowed) {
    return res.status(429).json({
      results: [],
      retryAfter: limit.retryAfter,
      error: `Pause ${limit.retryAfter}s`,
    });
  }

  const usernames = extractUsernames(req);
  const { httpStatus, results } = await checkDiscordUsernamesBatch(usernames);
  return res.status(httpStatus).json({ results });
}
