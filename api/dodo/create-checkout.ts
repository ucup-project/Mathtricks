import { handleCreateDodoCheckout } from '../../server/dodoHandlers.ts';

export default async function handler(req: any, res: any) {
  return handleCreateDodoCheckout(req, res);
}
