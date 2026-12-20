import { createClient } from '@supabase/supabase-js';
import {
  resolveStripePaymentStatus,
  verifyStripeWebhookSignature,
} from '../_lib/stripeSignature';

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req: any): Promise<string> {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');

  if (typeof req.on === 'function' && !req.readableEnded) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
    }
    if (chunks.length > 0) {
      return Buffer.concat(chunks).toString('utf8');
    }
  }

  if (req.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }
  return '';
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    return res.status(500).json({ error: 'Stripe webhook environment variables are not configured.' });
  }

  const rawBody = await readRawBody(req);
  const sigHeader = req.headers?.['stripe-signature'];
  const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

  if (!rawBody || !signature || !verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
    return res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
  }

  let event: {
    type?: string;
    data?: {
      object?: {
        id?: string;
        client_reference_id?: string | null;
        payment_status?: string;
        amount_total?: number | null;
        currency?: string | null;
        payment_method_types?: string[];
        metadata?: Record<string, string>;
      };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON webhook payload.' });
  }

  const eventType = event.type || '';
  const session = event.data?.object;
  if (!session) {
    return res.status(200).json({ received: true, ignored: true });
  }

  const orderId = session.metadata?.order_id || session.client_reference_id || '';
  if (!orderId) {
    return res.status(200).json({ received: true, ignored: 'missing_order_id' });
  }

  const nextStatus = resolveStripePaymentStatus(eventType, session.payment_status);

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: existingTx, error: txLookupError } = await supabaseAdmin
    .from('transactions')
    .select('id, user_id, amount, status')
    .eq('order_id', orderId)
    .maybeSingle();

  if (txLookupError || !existingTx) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  // Verify amount in cents matches stored USD amount when paid
  if (nextStatus === 'paid' && typeof session.amount_total === 'number') {
    const expectedCents = Math.round(Number(existingTx.amount) * 100);
    if (session.amount_total !== expectedCents) {
      return res.status(400).json({
        error: `Amount mismatch: expected ${expectedCents} cents, received ${session.amount_total} cents.`,
      });
    }
  }

  const paymentType =
    (Array.isArray(session.payment_method_types) && session.payment_method_types[0]) || 'card';

  const updatePayload: Record<string, unknown> = {
    status: nextStatus,
    payment_type: paymentType,
  };
  if (nextStatus === 'paid') {
    updatePayload.paid_at = new Date().toISOString();
  }

  const { error: updateTxError } = await supabaseAdmin
    .from('transactions')
    .update(updatePayload)
    .eq('id', existingTx.id);

  if (updateTxError) {
    return res.status(500).json({ error: 'Failed to update transaction status.' });
  }

  if (nextStatus === 'paid') {
    const { error: unlockError } = await supabaseAdmin
      .from('profiles')
      .update({ is_lifetime: true })
      .eq('id', existingTx.user_id);

    if (unlockError) {
      return res.status(500).json({ error: 'Transaction saved, but failed to unlock lifetime access.' });
    }
  }

  return res.status(200).json({
    received: true,
    orderId,
    status: nextStatus,
  });
}
