import { formatUsd } from '../utils/course';

export const SUPPORT_PRESET_AMOUNTS = [5, 9, 19, 29] as const;
export const RECOMMENDED_PRESET_AMOUNT = 9;
export const MIN_SUPPORT_AMOUNT = 1;
export const MAX_SUPPORT_AMOUNT = 10_000;

export function sanitizeSupportAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) {
    return cleaned.replace(/^0+(?=\d)/, '').slice(0, 5);
  }
  const intPart = cleaned.slice(0, firstDot).replace(/^0+(?=\d)/, '').slice(0, 5) || '0';
  const fracPart = cleaned
    .slice(firstDot + 1)
    .replace(/\./g, '')
    .slice(0, 2);
  return `${intPart}.${fracPart}`;
}

export function parseSupportAmount(raw: string): number {
  const sanitized = sanitizeSupportAmountInput(raw);
  if (!sanitized) return 0;
  const num = Number.parseFloat(sanitized);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(Math.round(num * 100) / 100, MAX_SUPPORT_AMOUNT);
}

interface SupportAmountInputProps {
  rawValue: string;
  onChangeRaw: (next: string) => void;
  error?: string;
  inputId?: string;
}

export function SupportAmountInput({
  rawValue,
  onChangeRaw,
  error,
  inputId = 'support-amount-input',
}: SupportAmountInputProps) {
  const parsedAmount = parseSupportAmount(rawValue);

  return (
    <div className="space-y-4">
      {/* Quick Suggestion Presets */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[13px] font-semibold text-zinc-200">
            Choose a Support Amount (Optional)
          </span>
          <span className="text-xs text-zinc-400">
            $1 USD min
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {SUPPORT_PRESET_AMOUNTS.map((preset) => {
            const active = parsedAmount === preset;
            const isPopular = preset === RECOMMENDED_PRESET_AMOUNT;

            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeRaw(String(preset))}
                className={`relative flex flex-col items-start justify-center rounded-xl border px-3.5 py-3 text-left transition-all ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/12 text-white shadow-[0_0_0_1px_rgba(16,185,129,0.25)]'
                    : isPopular
                      ? 'border-emerald-500/40 bg-[#09090B] text-zinc-100 hover:border-emerald-400/70'
                      : 'border-zinc-800 bg-[#09090B] text-zinc-200 hover:border-zinc-600 hover:text-white'
                }`}
              >
                {isPopular && (
                  <span className="mb-1 inline-flex items-center rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-zinc-950 whitespace-nowrap">
                    Most Popular
                  </span>
                )}
                <span className="text-base font-extrabold font-mono tabular-nums tracking-tight">
                  {formatUsd(preset)}
                </span>
                <span className="mt-0.5 text-xs text-zinc-400">
                  {preset === 5
                    ? 'Starter & full access'
                    : preset === 9
                      ? 'Supports daily lessons'
                      : preset === 19
                        ? 'Extra creator support'
                        : 'Super supporter'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom USD Amount Input */}
      <div>
        <label
          htmlFor={inputId}
          className="block text-[13px] font-medium text-zinc-400 mb-1.5"
        >
          Or enter any custom amount in USD
        </label>
        <div
          className={`flex items-center rounded-xl border bg-[#09090B] px-3.5 py-2.5 transition-colors ${
            error
              ? 'border-rose-500 focus-within:border-rose-400'
              : 'border-zinc-700 focus-within:border-emerald-500'
          }`}
        >
          <span className="text-base font-bold text-zinc-400 font-mono mr-2 select-none">
            $
          </span>
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={rawValue}
            onChange={(e) => {
              onChangeRaw(sanitizeSupportAmountInput(e.target.value));
            }}
            placeholder="Enter any amount (min $1)"
            className="w-full bg-transparent text-base font-extrabold font-mono text-zinc-100 placeholder:text-[15px] placeholder:font-normal placeholder:font-sans placeholder:text-zinc-600 focus:outline-none tabular-nums"
          />
          <span className="text-[13px] font-mono font-semibold text-zinc-400 ml-2 select-none">
            USD
          </span>
        </div>
        {error ? (
          <p role="alert" className="mt-1.5 text-[13px] text-rose-400 font-medium">
            {error}
          </p>
        ) : (
          <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
            Pay what you want ($1 minimum) — one-time payment unlocks lifetime access.
          </p>
        )}
      </div>
    </div>
  );
}
