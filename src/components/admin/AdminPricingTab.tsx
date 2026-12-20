import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Percent, RotateCcw, Save, Tag } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatUsd } from '../../utils/course';
import { getEffectivePricing, toDateTimeLocalValue } from '../../utils/pricing';
import { DiscountCountdown } from '../DiscountCountdown';

const DURATION_PRESETS = [
  { label: '+6 Hours', hours: 6 },
  { label: '+24 Hours', hours: 24 },
  { label: '+3 Days', hours: 72 },
  { label: '+7 Days', hours: 168 },
];

export function AdminPricingTab() {
  const { settings, updateSettings } = useApp();

  const [originalPrice, setOriginalPrice] = useState<string>(String(settings.original_price));
  const [salePrice, setSalePrice] = useState<string>(String(settings.sale_price));
  const [discountEnabled, setDiscountEnabled] = useState<boolean>(settings.discount_enabled);
  const [discountLabel, setDiscountLabel] = useState<string>(settings.discount_label);
  const [discountEndLocal, setDiscountEndLocal] = useState<string>(() =>
    toDateTimeLocalValue(settings.discount_end_at)
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setOriginalPrice(String(settings.original_price));
    setSalePrice(String(settings.sale_price));
    setDiscountEnabled(settings.discount_enabled);
    setDiscountLabel(settings.discount_label);
    setDiscountEndLocal(toDateTimeLocalValue(settings.discount_end_at));
  }, [settings]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const draftEndIso = useMemo(() => {
    if (!discountEndLocal.trim()) return null;
    const d = new Date(discountEndLocal);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }, [discountEndLocal]);

  const draftPricing = useMemo(() => {
    const parsedOriginal = Number(originalPrice) || 29;
    const parsedSale = Number(salePrice) || parsedOriginal;
    return getEffectivePricing(
      {
        original_price: parsedOriginal,
        sale_price: parsedSale,
        discount_enabled: discountEnabled,
        discount_label: discountLabel.trim() || 'Special Offer',
        discount_end_at: draftEndIso,
      },
      nowMs
    );
  }, [discountEnabled, discountLabel, draftEndIso, nowMs, originalPrice, salePrice]);

  function applyDurationPreset(hours: number) {
    const targetIso = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    setDiscountEndLocal(toDateTimeLocalValue(targetIso));
    setDiscountEnabled(true);
    setFormError(null);
  }

  function handleResetDraft() {
    setOriginalPrice(String(settings.original_price));
    setSalePrice(String(settings.sale_price));
    setDiscountEnabled(settings.discount_enabled);
    setDiscountLabel(settings.discount_label);
    setDiscountEndLocal(toDateTimeLocalValue(settings.discount_end_at));
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedOriginal = Math.round(Number(originalPrice) * 100) / 100;
    const parsedSale = Math.round(Number(salePrice) * 100) / 100;

    if (!Number.isFinite(parsedOriginal) || parsedOriginal < 1) {
      setFormError('Regular price must be at least $1.');
      return;
    }

    if (!Number.isFinite(parsedSale) || parsedSale < 1) {
      setFormError('Promo price must be at least $1.');
      return;
    }

    if (discountEnabled && parsedSale >= parsedOriginal) {
      setFormError('Promo price must be lower than the regular price when a discount is active.');
      return;
    }

    setSaving(true);
    try {
      await updateSettings({
        original_price: parsedOriginal,
        sale_price: parsedSale,
        discount_enabled: discountEnabled,
        discount_label: discountLabel.trim() || 'Special Offer',
        discount_end_at: draftEndIso,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Pricing & Countdown Settings Form */}
      <section className="lg:col-span-7 min-w-0 rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-5 sm:p-6">
        <div className="border-b border-zinc-800 pb-4">
          <h2 className="text-lg font-bold text-zinc-100">
            Pricing &amp; Promo Settings (USD)
          </h2>
          <p className="mt-1 text-[13px] text-zinc-400">
            Updates sync immediately to the Landing Page, Learning Workspace, and Dodo Payments USD checkout.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Regular & Promo Price */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="pricing-original"
                className="block text-[13px] font-semibold text-zinc-300 mb-1.5"
              >
                Regular Price (USD $) <span className="text-rose-400">*</span>
              </label>
              <input
                id="pricing-original"
                type="number"
                min={1}
                step={0.5}
                required
                value={originalPrice}
                onChange={(e) => setOriginalPrice(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] font-mono tabular-nums text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <p className="mt-1 text-xs text-zinc-400">
                Shown as the strikethrough price during a promo, or as the standard price otherwise.
              </p>
            </div>

            <div>
              <label
                htmlFor="pricing-sale"
                className="block text-[13px] font-semibold text-zinc-300 mb-1.5"
              >
                Promo Price (USD $) <span className="text-rose-400">*</span>
              </label>
              <input
                id="pricing-sale"
                type="number"
                min={1}
                step={0.5}
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] font-mono tabular-nums text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <p className="mt-1 text-xs text-zinc-400">
                Active USD checkout amount charged via Dodo Payments while the promo is live.
              </p>
            </div>
          </div>

          {/* Toggle Discount Active */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-[#09090B] px-4 py-3.5">
            <div>
              <label
                htmlFor="pricing-discount-enabled"
                className="text-[15px] font-semibold text-zinc-100 cursor-pointer"
              >
                Enable Promo Discount &amp; Countdown
              </label>
              <p className="mt-0.5 text-[13px] text-zinc-400">
                When turned off or once the countdown expires, pricing reverts to the Regular Price.
              </p>
            </div>
            <input
              id="pricing-discount-enabled"
              type="checkbox"
              checked={discountEnabled}
              onChange={(e) => setDiscountEnabled(e.target.checked)}
              className="h-5 w-5 rounded border-zinc-700 bg-zinc-900 accent-emerald-500 cursor-pointer shrink-0"
            />
          </div>

          {/* Promo Label */}
          <div>
            <label
              htmlFor="pricing-discount-label"
              className="block text-[13px] font-semibold text-zinc-300 mb-1.5"
            >
              Landing Page Promo Label
            </label>
            <input
              id="pricing-discount-label"
              type="text"
              maxLength={48}
              value={discountLabel}
              onChange={(e) => setDiscountLabel(e.target.value)}
              placeholder="e.g. Special Offer, Weekend Flash Sale"
              className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          {/* Countdown Deadline */}
          <div className="min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-[#09090B] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pricing-discount-end"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-zinc-200"
              >
                <CalendarClock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Promo Countdown Deadline</span>
              </label>
              {discountEndLocal && (
                <button
                  type="button"
                  onClick={() => setDiscountEndLocal('')}
                  className="text-[13px] font-medium text-zinc-400 hover:text-zinc-200 transition-colors whitespace-nowrap"
                >
                  No Deadline
                </button>
              )}
            </div>

            <div className="w-full min-w-0 overflow-hidden">
              <input
                id="pricing-discount-end"
                type="datetime-local"
                value={discountEndLocal}
                onChange={(e) => setDiscountEndLocal(e.target.value)}
                className="block w-full max-w-full min-w-0 box-border appearance-none rounded-xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm px-3 py-2.5 text-[15px] font-mono text-zinc-100 focus:border-emerald-500/60 focus:outline-none [color-scheme:dark]"
              />
            </div>

            <div>
              <p className="text-xs text-zinc-400 mb-2">Quick set from now:</p>
              <div className="flex flex-wrap gap-2">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyDurationPreset(preset.hours)}
                    className="rounded-lg border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm px-3 py-1.5 text-[13px] font-semibold text-zinc-200 hover:border-amber-400/40 hover:text-amber-300 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-[15px] font-medium text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Pricing Settings'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetDraft}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#09090B] px-4 py-2.5 text-[13px] font-semibold text-zinc-300 hover:bg-zinc-900 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </form>
      </section>

      {/* Live Landing Page Preview */}
      <aside className="lg:col-span-5 min-w-0 rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2 min-w-0">
            <Tag className="h-4 w-4 text-emerald-400 shrink-0" />
            <h3 className="text-[15px] font-bold text-zinc-100 truncate">Live Price Preview</h3>
          </div>
          <span
            className={`text-[13px] font-semibold shrink-0 ${
              draftPricing.discountActive ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            {draftPricing.discountActive ? 'Promo Active' : 'Regular Price'}
          </span>
        </div>

        <div className="mt-5 rounded-xl border border-zinc-800 bg-[#09090B] p-4 sm:p-5 text-center">
          {draftPricing.discountActive ? (
            <p className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[13px] font-bold uppercase tracking-wider text-amber-400 font-mono tabular-nums">
              <Percent className="h-3.5 w-3.5 shrink-0" />
              <span>
                {draftPricing.discountLabel} · Save {draftPricing.discountPercent}%
              </span>
            </p>
          ) : (
            <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-400">
              Lifetime Access · One-Time Payment
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
            {draftPricing.discountActive && (
              <span className="text-base text-zinc-400 line-through font-mono tabular-nums">
                {formatUsd(draftPricing.originalPrice)}
              </span>
            )}
            <span className="text-3xl sm:text-4xl font-extrabold text-zinc-50 font-mono tabular-nums">
              {formatUsd(draftPricing.activePrice)}
            </span>
          </div>

          {draftPricing.discountActive && (
            <p className="mt-1.5 text-[13px] text-emerald-400 font-medium tabular-nums">
              Save {formatUsd(draftPricing.savings)} off the regular price
            </p>
          )}

          {draftPricing.discountActive &&
            draftPricing.countdown.hasDeadline &&
            !draftPricing.countdown.expired && (
              <DiscountCountdown countdown={draftPricing.countdown} variant="card" />
            )}

          {discountEnabled && draftPricing.countdown.hasDeadline && draftPricing.countdown.expired && (
            <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[13px] text-rose-300">
              The countdown deadline has already passed. Pick a future date or click a quick preset (+24 Hours / +3 Days).
            </div>
          )}
        </div>

        <div className="mt-5 space-y-2.5 text-[13px] text-zinc-400">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Global USD payments are processed securely via{' '}
              <strong className="text-zinc-200">Dodo Payments</strong> (Cards, Apple Pay, Google Pay &amp; Global Methods).
            </span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Checkout totals are validated server-side to prevent tampering.
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
