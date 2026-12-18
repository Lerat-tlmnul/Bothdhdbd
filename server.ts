import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  SlidingWindowLimiter,
  checkDiscordUsername,
  checkDiscordUsernamesBatch,
} from './src/lib/discordCheck.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const singleLimiter = new SlidingWindowLimiter(120, 60_000);
  const batchLimiter = new SlidingWindowLimiter(60, 60_000);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const handleCheck: express.RequestHandler = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limit = singleLimiter.allow(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        username: '',
        status: 'rate_limited',
        retryAfter: limit.retryAfter,
        message: `Pause ${limit.retryAfter}s`,
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    const rawUsername =
      req.method === 'GET' ? req.query.username : req.body?.username;

    const { httpStatus, payload } = await checkDiscordUsername(rawUsername);
    res.status(httpStatus).json(payload);
  };

  app.get('/api/check', handleCheck);
  app.post('/api/check', handleCheck);

  app.post('/api/check-batch', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const limit = batchLimiter.allow(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        results: [],
        retryAfter: limit.retryAfter,
        error: `Pause ${limit.retryAfter}s`,
      });
      return;
    }

    const { httpStatus, results } = await checkDiscordUsernamesBatch(req.body?.usernames);
    res.status(httpStatus).json({ results });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PseudoBot server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
