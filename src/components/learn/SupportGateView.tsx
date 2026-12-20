import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CreditCard,
  Heart,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatUsd } from '../../utils/course';
import { BrandLogo } from '../BrandLogo';
import { MobilePaymentGuide } from '../MobilePaymentGuide';
import { UserMenu } from '../UserMenu';
import {
  MIN_SUPPORT_AMOUNT,
  parseSupportAmount,
  RECOMMENDED_PRESET_AMOUNT,
  SupportAmountInput,
} from '../SupportAmountInput';

interface SupportGateViewProps {
  embedded?: boolean;
  trickTitle?: string;
  categoryName?: string;
  freeTricksCount?: number;
  onTryFreeTrick?: () => void;
}

export function SupportGateView({
  embedded = false,
  trickTitle,
  categoryName,
  freeTricksCount = 0,
  onTryFreeTrick,
}: SupportGateViewProps) {
  const { user, categories, tricks, publicStats, startPayment } = useApp();
  const [rawAmount, setRawAmount] = useState(String(RECOMMENDED_PRESET_AMOUNT));
  const [amountError, setAmountError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parsedAmount = parseSupportAmount(rawAmount);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (parsedAmount < MIN_SUPPORT_AMOUNT) {
      setAmountError(`Please enter at least $${MIN_SUPPORT_AMOUNT} USD to unlock lifetime access.`);
      return;
    }
    setAmountError('');
    setSubmitting(true);
    try {
      await startPayment(parsedAmount);
    } finally {
      setSubmitting(false);
    }
  }

  const cardContent = (
    <div className="w-full max-w-xl mx-auto">
      <div className="rounded-2xl border border-emerald-500/30 bg-[#111217]/75 backdrop-blur-sm p-5 sm:p-7 shadow-2xl">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
            <Heart className="h-3.5 w-3.5" />
            <span>Pay What You Want · Lifetime Access</span>
          </div>

          <h1
            className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-100 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {trickTitle
              ? `Unlock "${trickTitle}" & Every Lesson`
              : 'One Step Away from Unlocking All Tricks'}
          </h1>

          <p className="mt-2 text-[15px] text-zinc-400 leading-relaxed">
            {categoryName ? (
              <>
                Part of the <span className="font-semibold text-zinc-200">{categoryName}</span> module.{' '}
              </>
            ) : null}
            Support with any amount in USD ($1 min) to unlock all{' '}
            <span className="font-semibold text-zinc-200">{tricks.length} video tricks</span> across{' '}
            {categories.length} modules — plus new tricks added daily forever.
          </p>

          {/* Dynamic Social Proof Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] text-zinc-300">
            {publicStats.total_lifetime_members > 0 && (
              <>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Users className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span className="font-mono font-bold text-white tabular-nums">
                    {publicStats.total_lifetime_members.toLocaleString('en-US')}+
                  </span>
                  <span className="text-zinc-400">learners worldwide</span>
                </span>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
              </>
            )}
            <span className="font-medium text-emerald-400">Updated Daily</span>
          </div>
        </div>

        {embedded && freeTricksCount > 0 && onTryFreeTrick && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5">
            <span className="text-[13px] text-zinc-300">
              Want to sample our teaching style first? There are{' '}
              <strong className="text-emerald-400">{freeTricksCount} free tricks</strong> ready to watch.
            </span>
            <button
              type="button"
              onClick={onTryFreeTrick}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[13px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3 w-3" />
              <span>Try Free</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-[#09090B]/70 p-4">
            <SupportAmountInput
              rawValue={rawAmount}
              onChangeRaw={(next) => {
                setRawAmount(next);
                if (amountError) setAmountError('');
              }}
              error={amountError}
              inputId="gate-support-amount"
            />
          </div>

          {/* Account & Benefits Summary */}
          <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-4 space-y-3">
            {user && (
              <div className="flex items-center justify-between gap-2 text-[13px] border-b border-zinc-800/80 pb-2.5">
                <span className="text-zinc-400">Account</span>
                <span className="font-semibold text-zinc-100 truncate max-w-[230px]">
                  {user.email}
                </span>
              </div>
            )}

            <ul className="space-y-1.5 text-[13px] text-zinc-300">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>Instant access to all {tricks.length} short video tricks</span>
              </li>
              <li className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>Free access to every new trick added daily</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>One-time USD support — lifetime access with zero recurring fees</span>
              </li>
            </ul>
          </div>

          <MobilePaymentGuide />

          <button
            type="submit"
            disabled={submitting}
            data-testid="support-gate-pay-btn"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-4 text-[15px] sm:text-base font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors"
          >
            <CreditCard className="h-4 w-4 shrink-0" />
            <span>
              {submitting
                ? 'Opening Dodo Payments...'
                : parsedAmount >= MIN_SUPPORT_AMOUNT
                  ? `Support ${formatUsd(parsedAmount)} & Unlock All Tricks`
                  : 'Enter Support Amount ($1 min)'}
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3" />
              Secured by Dodo Payments (USD)
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" />
              Instant Automatic Unlock
            </span>
          </div>

          <p className="text-center text-xs text-zinc-400">
            By continuing, you agree to our{' '}
            <Link
              to="/terms"
              className="text-zinc-300 underline hover:text-emerald-400 transition-colors"
            >
              Terms &amp; Conditions
            </Link>
            .
          </p>
        </form>
      </div>
    </div>
  );

  if (embedded) {
    return <div className="py-2">{cardContent}</div>;
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-zinc-100 flex flex-col">
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-800 bg-[#09090B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandLogo compactMobile />
          <UserMenu compact />
        </div>
      </header>

      <main className="relative flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12 pb-24">
        {cardContent}
      </main>
    </div>
  );
}
