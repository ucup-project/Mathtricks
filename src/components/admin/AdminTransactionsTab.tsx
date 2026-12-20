import { useMemo } from 'react';
import { BarChart3, Crown, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDate, formatUsd } from '../../utils/course';

const PAYMENT_LABEL: Record<string, string> = {
  dodopayments: 'Dodo Payments (Global USD)',
  credit: 'Credit Card',
  debit: 'Debit Card',
  card: 'Credit / Debit Card',
  paypal: 'PayPal',
  apple_pay: 'Apple Pay',
  google_pay: 'Google Pay',
  us_bank_account: 'Bank Transfer',
  sepa_debit: 'SEPA Direct Debit',
};

function formatUtmSourceLabel(source?: string | null): string {
  const normalized = (source ?? '').trim().toLowerCase();
  if (!normalized || normalized === 'direct') return 'Direct / Organic';
  if (normalized === 'instagram' || normalized === 'ig') return 'Instagram';
  if (normalized === 'tiktok') return 'TikTok';
  if (normalized === 'youtube' || normalized === 'yt') return 'YouTube';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function AdminTransactionsTab() {
  const { transactions, members, toggleMemberLifetime } = useApp();

  const utmSummary = useMemo(() => {
    const paidTxs = transactions.filter((tx) => tx.status === 'paid');
    const totalPaidRevenue =
      Math.round(paidTxs.reduce((sum, tx) => sum + tx.amount, 0) * 100) / 100;

    const bucketMap = new Map<
      string,
      { key: string; label: string; count: number; revenue: number }
    >();

    for (const tx of paidTxs) {
      const key = (tx.utm_source ?? '').trim().toLowerCase() || 'direct';
      const existing = bucketMap.get(key) ?? {
        key,
        label: formatUtmSourceLabel(key),
        count: 0,
        revenue: 0,
      };
      existing.count += 1;
      existing.revenue = Math.round((existing.revenue + tx.amount) * 100) / 100;
      bucketMap.set(key, existing);
    }

    const sources = Array.from(bucketMap.values()).sort((a, b) => b.revenue - a.revenue);
    return {
      totalPaidCount: paidTxs.length,
      totalPaidRevenue,
      sources,
    };
  }, [transactions]);

  return (
    <div className="space-y-8">
      {/* Revenue Performance by UTM Source */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-4">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-zinc-100">
              <BarChart3 className="h-4 w-4 text-emerald-400" />
              <span>Revenue by Traffic Source (UTM)</span>
            </h2>
            <p className="text-[13px] text-zinc-400 mt-0.5">
              Track paid USD conversions across Instagram, TikTok, YouTube, referrals, and direct visits.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[13px] text-zinc-400 tabular-nums">
            <span>
              Paid Transactions:{' '}
              <strong className="font-mono text-zinc-100">{utmSummary.totalPaidCount}</strong>
            </span>
          </div>
        </div>

        {utmSummary.sources.length === 0 ? (
          <p className="mt-4 text-[13px] text-zinc-400">
            No paid transactions yet to calculate UTM source performance.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {utmSummary.sources.map((src) => {
              const share =
                utmSummary.totalPaidRevenue > 0
                  ? Math.round((src.revenue / utmSummary.totalPaidRevenue) * 100)
                  : 0;
              return (
                <div
                  key={src.key}
                  className="rounded-xl border border-zinc-800/90 bg-[#09090B] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-zinc-200">{src.label}</span>
                    <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                      {share}%
                    </span>
                  </div>
                  <p className="mt-2 text-lg font-extrabold font-mono text-zinc-100 tabular-nums">
                    {formatUsd(src.revenue)}
                  </p>
                  <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                    {src.count} {src.count === 1 ? 'paid transaction' : 'paid transactions'}
                  </p>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.max(share, 4)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Dodo Payments Transactions History Table */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm overflow-hidden">
        <div className="border-b border-zinc-800 px-6 py-4">
          <h2 className="text-base font-bold text-zinc-100">
            Dodo Payments History ({transactions.length})
          </h2>
          <p className="text-[13px] text-zinc-400 mt-0.5">
            Transactions update automatically via Dodo Payments webhook when USD payments settle.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-zinc-800 bg-[#09090B]/60 text-[13px] font-semibold text-zinc-400">
                <th className="px-5 py-3">Order ID</th>
                <th className="px-4 py-3">Name &amp; Email</th>
                <th className="px-4 py-3">UTM Source</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Amount (USD)</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[15px] text-zinc-400">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const statusStyle =
                    tx.status === 'paid'
                      ? 'text-emerald-400'
                      : tx.status === 'pending'
                        ? 'text-amber-400'
                        : 'text-rose-400';

                  return (
                    <tr key={tx.id} className="hover:bg-zinc-800/25 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-[13px] text-zinc-200 whitespace-nowrap">
                        {tx.order_id}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[15px] font-medium text-zinc-100">
                          {tx.user_name ?? 'Member'}
                        </p>
                        <p className="text-[13px] text-zinc-400">{tx.user_email ?? '-'}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] whitespace-nowrap">
                        <span className="font-semibold text-zinc-200">
                          {formatUtmSourceLabel(tx.utm_source)}
                        </span>
                        {tx.utm_campaign && (
                          <span className="block text-xs font-mono text-zinc-400 truncate max-w-[160px]">
                            {tx.utm_campaign}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-zinc-300 whitespace-nowrap">
                        {tx.payment_type
                          ? PAYMENT_LABEL[tx.payment_type] ?? tx.payment_type
                          : '-'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-[13px] font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
                        {formatUsd(tx.amount)}
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatDate(tx.created_at)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`text-[13px] font-semibold uppercase ${statusStyle}`}>
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Member Management Table */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm overflow-hidden">
        <div className="border-b border-zinc-800 px-6 py-4">
          <h2 className="text-base font-bold text-zinc-100">
            Member Management ({members.length})
          </h2>
          <p className="text-[13px] text-zinc-400 mt-0.5">
            Admins can manually grant or revoke Lifetime Member access for any user.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-zinc-800 bg-[#09090B]/60 text-[13px] font-semibold text-zinc-400">
                <th className="px-5 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Access Status</th>
                <th className="px-4 py-3 text-right">Manual Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-zinc-800/25 transition-colors">
                  <td className="px-5 py-3.5">
                    <p className="text-[15px] font-medium text-zinc-100">{member.full_name}</p>
                    <p className="text-[13px] text-zinc-400">{member.email}</p>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {member.role === 'admin' ? (
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-zinc-400">
                        <UserIcon className="h-3.5 w-3.5" />
                        User
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {member.is_lifetime ? (
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-amber-400">
                        <Crown className="h-3.5 w-3.5" />
                        Lifetime
                      </span>
                    ) : (
                      <span className="text-[13px] text-zinc-400">Free</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    {member.role === 'admin' ? (
                      <span className="text-[13px] text-zinc-400">Full Admin Access</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void toggleMemberLifetime(member.id, !member.is_lifetime)}
                        className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                          member.is_lifetime
                            ? 'border border-zinc-700 bg-[#09090B] text-zinc-300 hover:bg-zinc-800'
                            : 'bg-amber-400/15 border border-amber-400/30 text-amber-300 hover:bg-amber-400/25'
                        }`}
                      >
                        {member.is_lifetime ? 'Revert to Free' : 'Grant Lifetime'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
