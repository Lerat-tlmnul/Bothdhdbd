import type { IncomingMessage, ServerResponse } from 'node:http';
import { SlidingWindowLimiter, checkDiscordUsername } from '../src/lib/discordCheck.ts';

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => VercelResponse;
}

const limiter = new SlidingWindowLimiter(30, 60_000);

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

function extractUsername(req: VercelRequest): unknown {
  if (req.method === 'GET') {
    const raw = req.query?.username;
    return Array.isArray(raw) ? raw[0] : raw;
  }

  if (req.body && typeof req.body === 'object' && 'username' in req.body) {
    return (req.body as { username?: unknown }).username;
  }

  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body) as { username?: unknown };
      return parsed.username;
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  const clientIp = getClientIp(req);
  const limit = limiter.allow(clientIp);
  if (!limit.allowed) {
    return res.status(429).json({
      username: '',
      status: 'rate_limited',
      retryAfter: limit.retryAfter,
      message: `Trop de vérifications locales. Patientez ${limit.retryAfter}s.`,
      checkedAt: new Date().toISOString(),
    });
  }

  const username = extractUsername(req);
  const { httpStatus, payload } = await checkDiscordUsername(username);
  return res.status(httpStatus).json(payload);
}
