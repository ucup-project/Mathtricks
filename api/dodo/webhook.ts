import { handleDodoWebhook } from '../../server/dodoHandlers.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: any, res: any) {
  return handleDodoWebhook(req, res);
}
