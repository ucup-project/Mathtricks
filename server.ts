import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { handleDodoWebhook } from './server/dodoHandlers.ts';
import { registerApiRoutes } from './server/routes.ts';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env['PORT'] || 3000);

  // Trust reverse proxy headers (X-Forwarded-Proto, X-Forwarded-Host) for Secure cookies
  app.set('trust proxy', 1);

  // Mount Dodo Payments webhook with raw body parser BEFORE express.json() for exact Standard Webhooks HMAC verification
  app.post(
    '/api/dodo/webhook',
    express.raw({ type: '*/*', limit: '1mb' }),
    (req, res) => {
      void handleDodoWebhook(req, res);
    }
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Mount MongoDB API & OAuth routes
  registerApiRoutes(app);

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env['DISABLE_HMR'] === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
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

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`MathTricks server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MathTricks server:', err);
  process.exit(1);
});
