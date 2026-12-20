import { CreditCard, Globe } from 'lucide-react';

interface MobilePaymentGuideProps {
  isLocalPreview?: boolean;
}

export function MobilePaymentGuide({ isLocalPreview = false }: MobilePaymentGuideProps) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#09090B]/90 p-3.5 space-y-3">
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0 mt-0.5">
          <CreditCard className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-100">
            Cards, Apple Pay, Google Pay &amp; Global Methods (USD)
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
            {isLocalPreview
              ? 'Local Preview Mode — instant simulated USD Dodo Payments checkout for testing.'
              : 'Pay securely worldwide in USD via Dodo Payments using Visa, Mastercard, Apple Pay, Google Pay, and local payment methods.'}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-zinc-800/80 bg-[#111217] px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200 mb-1.5">
          <Globe className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>How global checkout works:</span>
        </p>
        <ol className="space-y-1 text-[11px] text-zinc-400 leading-relaxed">
          <li className="flex items-start gap-2">
            <span className="font-mono text-[10px] font-bold text-emerald-400 mt-0.5 shrink-0">
              1.
            </span>
            <span>Pick a preset or enter any custom USD amount ($1 minimum).</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-[10px] font-bold text-emerald-400 mt-0.5 shrink-0">
              2.
            </span>
            <span>Complete checkout securely on Dodo Payments with card or 1-tap wallet.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="font-mono text-[10px] font-bold text-emerald-400 mt-0.5 shrink-0">
              3.
            </span>
            <span>Every video trick unlocks immediately and permanently on your account.</span>
          </li>
        </ol>
      </div>
    </div>
  );
}
