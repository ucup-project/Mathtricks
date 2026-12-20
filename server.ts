import 'dotenv/config';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { handleLemonSqueezyWebhook } from './server/lemonSqueezyHandlers';
import { registerApiRoutes } from './server/routes';

async function startServer() {
  const app = express();
  const port = Number(process.env['PORT'] || 3000);

  // Trust reverse proxy headers (X-Forwarded-Proto, X-Forwarded-Host) for Secure cookies
  app.set('trust proxy', 1);

  // Mount Lemon Squeezy webhook with raw body parser BEFORE express.json() for exact HMAC verification
  app.post(
    '/api/lemonsqueezy/webhook',
    express.raw({ type: '*/*', limit: '1mb' }),
    (req, res) => {
      void handleLemonSqueezyWebhook(req, res);
    }
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Mount MongoDB API & OAuth routes
  registerApiRoutes(app);

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MathTricks server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MathTricks server:', err);
  process.exit(1);
});
