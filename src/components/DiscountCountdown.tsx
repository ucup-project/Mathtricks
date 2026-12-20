import { Clock } from 'lucide-react';
import { padTwo, type CountdownParts } from '../utils/pricing';

interface DiscountCountdownProps {
  countdown: CountdownParts;
  variant?: 'inline' | 'card';
}

export function DiscountCountdown({ countdown, variant = 'inline' }: DiscountCountdownProps) {
  if (!countdown.hasDeadline || countdown.expired) return null;

  const units = [
    ...(countdown.days > 0 ? [{ label: 'Days', value: padTwo(countdown.days) }] : []),
    { label: 'Hrs', value: padTwo(countdown.hours) },
    { label: 'Min', value: padTwo(countdown.minutes) },
    { label: 'Sec', value: padTwo(countdown.seconds) },
  ];

  if (variant === 'inline') {
    return (
      <div
        aria-label="Special offer countdown"
        className="mt-5 flex w-full sm:w-auto max-w-full flex-col sm:flex-row sm:inline-flex items-start sm:items-center gap-2 sm:gap-3 rounded-xl border border-amber-400/25 bg-[#111217] px-3.5 py-2.5 sm:px-4"
      >
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-amber-300 shrink-0">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>Offer ends in</span>
        </span>
        <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-1.5 gap-y-1 font-mono tabular-nums">
          {units.map((unit, idx) => (
            <span key={unit.label} className="inline-flex items-baseline gap-1">
              <span className="rounded-md bg-[#09090B] border border-zinc-800 px-1.5 sm:px-2 py-0.5 text-[13px] sm:text-[15px] font-bold text-zinc-100">
                {unit.value}
              </span>
              <span className="text-xs text-zinc-400">{unit.label}</span>
              {idx < units.length - 1 && (
                <span aria-hidden="true" className="text-zinc-600 font-bold">
                  :
                </span>
              )}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      aria-label="Special pricing countdown"
      className="mt-5 rounded-xl border border-amber-400/25 bg-[#09090B] p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-center gap-1.5 text-[13px] font-semibold text-amber-300">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>Special offer ends in</span>
      </div>
      <div
        className={`mt-3 grid gap-1.5 sm:gap-2 font-mono tabular-nums ${
          units.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {units.map((unit) => (
          <div
            key={unit.label}
            className="min-w-0 rounded-lg border border-zinc-800 bg-[#111217] px-1 py-2 text-center"
          >
            <span className="block text-base sm:text-xl font-bold text-zinc-100 leading-tight">
              {unit.value}
            </span>
            <span className="block text-[10px] sm:text-xs text-zinc-400 mt-0.5 font-sans truncate">
              {unit.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
