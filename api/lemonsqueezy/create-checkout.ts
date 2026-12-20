import { handleCreateLemonSqueezyCheckout } from '../../server/lemonSqueezyHandlers';

export default async function handler(req: any, res: any) {
  return handleCreateLemonSqueezyCheckout(req, res);
}
