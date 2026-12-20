import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { handleDodoWebhook } from './dodoHandlers.ts';
import { registerApiRoutes } from './routes.ts';

export function createApiApp(): Express {
  const app = express();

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

  // Mount MongoDB API & Google OAuth routes
  registerApiRoutes(app);

  return app;
}
