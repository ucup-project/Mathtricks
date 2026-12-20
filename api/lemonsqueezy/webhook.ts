import { handleLemonSqueezyWebhook } from '../../server/lemonSqueezyHandlers';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: any, res: any) {
  return handleLemonSqueezyWebhook(req, res);
}
