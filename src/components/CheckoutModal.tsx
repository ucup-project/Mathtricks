import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CreditCard, Heart, Lock, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatUsd } from '../utils/course';
import { MobilePaymentGuide } from './MobilePaymentGuide';
import {
  MIN_SUPPORT_AMOUNT,
  parseSupportAmount,
  RECOMMENDED_PRESET_AMOUNT,
  SupportAmountInput,
} from './SupportAmountInput';

export function CheckoutModal() {
  const {
    checkoutOpen,
    setCheckoutOpen,
    openAuthModal,
    user,
    loading,
    isLocalPreview,
    startPayment,
  } = useApp();

  const isAlreadyLifetime = Boolean(user?.is_lifetime || user?.role === 'admin');

  const [rawAmount, setRawAmount] = useState(String(RECOMMENDED_PRESET_AMOUNT));
  const [amountError, setAmountError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (checkoutOpen) {
      setAmountError('');
      setRawAmount(isAlreadyLifetime ? '5' : String(RECOMMENDED_PRESET_AMOUNT));
    }
  }, [checkoutOpen, isAlreadyLifetime]);

  if (!checkoutOpen || loading) return null;

  const parsedAmount = parseSupportAmount(rawAmount);

  async function handlePay() {
    if (parsedAmount < MIN_SUPPORT_AMOUNT) {
      setAmountError(`Please enter at least $${MIN_SUPPORT_AMOUNT} USD to continue.`);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          setCheckoutOpen(false);
        }
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111217] p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={() => !submitting && setCheckoutOpen(false)}
          aria-label="Close support modal"
          className="absolute right-4 top-4 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pr-8">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <Heart className="h-3.5 w-3.5" />
            <span>
              {isAlreadyLifetime
                ? 'Extra Support'
                : 'Pay What You Want · Lifetime Access'}
            </span>
          </div>
          <h2 id="checkout-modal-title" className="mt-1 text-xl font-bold text-zinc-100">
            {isAlreadyLifetime
              ? 'Thank You for Supporting MathTricks!'
              : 'Unlock Every Math Trick Forever'}
          </h2>
          <p className="mt-1 text-sm text-zinc-400 leading-relaxed">
            {isAlreadyLifetime
              ? 'Your Lifetime Access is already active. If you would like to leave extra support, choose any amount in USD.'
              : 'Pay what you want (starting at $1 USD) once to unlock all short video lessons and every future daily trick.'}
          </p>
        </div>

        {!user ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-4">
              <ul className="space-y-2 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Full access to every module &amp; video lesson</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Free access to new tricks added every day</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Pay what you want in USD — one-time, no subscription</span>
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 text-sm text-zinc-300">
              Sign in with Email or Google first so your lifetime access is saved permanently to your account.
            </div>
            <button
              type="button"
              onClick={() => {
                setCheckoutOpen(false);
                openAuthModal('/learn');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 transition-colors"
            >
              <UserIcon className="w-4 h-4" />
              <span>Sign In / Sign Up to Continue</span>
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-[#09090B]/70 p-4">
              <SupportAmountInput
                rawValue={rawAmount}
                onChangeRaw={(next) => {
                  setRawAmount(next);
                  if (amountError) setAmountError('');
                }}
                error={amountError}
                inputId="checkout-modal-support-amount"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/50 px-3.5 py-2.5 text-xs">
              <span className="text-zinc-400">Account</span>
              <span className="font-medium text-zinc-100 truncate max-w-[220px]">
                {user.email}
              </span>
            </div>

            <MobilePaymentGuide isLocalPreview={isLocalPreview} />

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePay()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>
                {submitting
                  ? 'Opening Lemon Squeezy...'
                  : parsedAmount >= MIN_SUPPORT_AMOUNT
                    ? isAlreadyLifetime
                      ? `Support Us — ${formatUsd(parsedAmount)}`
                      : `Pay & Unlock Lifetime — ${formatUsd(parsedAmount)}`
                    : 'Enter Support Amount ($1 min)'}
              </span>
            </button>

            <div className="flex items-center justify-center gap-4 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Secured by Lemon Squeezy
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                {isAlreadyLifetime ? 'Thank You!' : 'Instant Access'}
              </span>
            </div>

            <p className="text-center text-[11px] text-zinc-500">
              By continuing, you agree to our{' '}
              <Link
                to="/terms"
                onClick={() => setCheckoutOpen(false)}
                className="text-zinc-300 underline hover:text-emerald-400 transition-colors"
              >
                Terms &amp; Conditions
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
