import { Check, Heart, Lock, User as UserIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Trick } from '../../types';

interface PaywallCardProps {
  trick: Trick;
  categoryName: string;
}

export function PaywallCard({ trick, categoryName }: PaywallCardProps) {
  const { user, openAuthModal, openCheckoutFlow } = useApp();

  return (
    <div className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-6 sm:p-10">
      <div className="mx-auto max-w-xl text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-400/10 text-emerald-400">
          <Lock className="h-6 w-6" />
        </div>

        <p className="mt-5 text-[13px] font-semibold text-emerald-400">
          Lifetime Access · {categoryName}
        </p>

        <h2
          className="mt-2 text-xl sm:text-2xl font-bold text-zinc-100 leading-snug"
          style={{ textWrap: 'balance' }}
        >
          {trick.title}
        </h2>

        <div className="mt-7 rounded-xl border border-zinc-800 bg-[#09090B] p-5">
          <p className="text-[13px] font-semibold text-emerald-400">
            Pay What You Want — Lifetime Access
          </p>

          <p className="mt-2 text-2xl font-extrabold text-zinc-100">
            Any Amount ($1+ USD)
          </p>

          <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[13px] text-zinc-300">
            <li className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              All modules &amp; video lessons unlocked
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Cards, Apple Pay &amp; Google Pay
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Free daily trick updates forever
            </li>
          </ul>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => openCheckoutFlow()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors"
            >
              <Heart className="h-4 w-4" />
              <span>Unlock All Tricks Forever</span>
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => openAuthModal('/learn')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#111217]/75 backdrop-blur-sm px-4 py-2.5 text-[13px] font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
              >
                <UserIcon className="h-3.5 w-3.5 text-emerald-400" />
                <span>Already a member? Sign in with Email / Google</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
