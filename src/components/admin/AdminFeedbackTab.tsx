import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { FeedbackCategory, FeedbackStatus } from '../../types';
import { formatDate } from '../../utils/course';

const CATEGORY_META: Record<
  FeedbackCategory,
  { label: string; color: string; Icon: typeof Lightbulb }
> = {
  suggestion: { label: 'Suggestion', color: 'text-emerald-400', Icon: Lightbulb },
  issue: { label: 'Issue', color: 'text-amber-400', Icon: AlertTriangle },
  bug: { label: 'Bug / Error', color: 'text-rose-400', Icon: Bug },
  other: { label: 'Other', color: 'text-zinc-300', Icon: HelpCircle },
};

const STATUS_META: Record<
  FeedbackStatus,
  { label: string; color: string; border: string; bg: string }
> = {
  new: {
    label: 'New',
    color: 'text-amber-300',
    border: 'border-amber-500/35',
    bg: 'bg-amber-500/10',
  },
  reviewed: {
    label: 'Reviewed',
    color: 'text-sky-300',
    border: 'border-sky-500/35',
    bg: 'bg-sky-500/10',
  },
  resolved: {
    label: 'Resolved',
    color: 'text-emerald-300',
    border: 'border-emerald-500/35',
    bg: 'bg-emerald-500/10',
  },
};

export function AdminFeedbackTab() {
  const { feedbacks, updateFeedbackStatus, deleteFeedback } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FeedbackCategory>('all');

  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [categoryFilter, feedbacks, statusFilter]);

  const counts = useMemo(
    () => ({
      new: feedbacks.filter((f) => f.status === 'new').length,
      reviewed: feedbacks.filter((f) => f.status === 'reviewed').length,
      resolved: feedbacks.filter((f) => f.status === 'resolved').length,
    }),
    [feedbacks]
  );

  return (
    <div className="space-y-6">
      {/* Header & Filter */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-zinc-100">
              User Feedback &amp; Support ({feedbacks.length})
            </h2>
            <p className="mt-0.5 text-[13px] text-zinc-400">
              Messages submitted via the Feedback button in the bottom-right corner.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[13px] tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
              <Clock className="h-3.5 w-3.5" />
              {counts.new} New
            </span>
            <span className="text-zinc-700">·</span>
            <span className="text-sky-300 font-medium">{counts.reviewed} Reviewed</span>
            <span className="text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {counts.resolved} Resolved
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'new', 'reviewed', 'resolved'] as const).map((status) => {
              const active = statusFilter === status;
              const label =
                status === 'all' ? 'All Statuses' : STATUS_META[status].label;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      : 'border border-zinc-800 bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | FeedbackCategory)}
            aria-label="Filter feedback by category"
            className="rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-1.5 text-[13px] font-medium text-zinc-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="suggestion">Suggestion</option>
            <option value="issue">Issue</option>
            <option value="bug">Bug / Error</option>
            <option value="other">Other</option>
          </select>
        </div>
      </section>

      {/* Feedback List */}
      {filteredFeedbacks.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm px-6 py-12 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-[15px] font-medium text-zinc-300">
            No feedback matches this filter yet.
          </p>
          <p className="mt-1 text-[13px] text-zinc-400">
            New submissions from users will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredFeedbacks.map((item) => {
            const catMeta = CATEGORY_META[item.category] ?? CATEGORY_META.other;
            const statusMeta = STATUS_META[item.status] ?? STATUS_META.new;
            const CatIcon = catMeta.Icon;

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-5 transition-colors hover:border-zinc-700"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className={`inline-flex items-center gap-1 font-semibold ${catMeta.color}`}>
                        <CatIcon className="h-3.5 w-3.5" />
                        {catMeta.label}
                      </span>
                      <span className="text-zinc-700">·</span>
                      <span className="font-semibold text-zinc-100">
                        {item.sender_name || 'Visitor'}
                      </span>
                      {item.sender_email && (
                        <>
                          <span className="text-zinc-700">·</span>
                          <span className="text-zinc-400">{item.sender_email}</span>
                        </>
                      )}
                      <span className="text-zinc-700">·</span>
                      <span className="font-mono text-xs text-zinc-400">
                        {item.page_path || '/'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                      {formatDate(item.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={item.status}
                      onChange={(e) =>
                        void updateFeedbackStatus(item.id, e.target.value as FeedbackStatus)
                      }
                      aria-label={`Change feedback status from ${item.sender_name || 'Visitor'}`}
                      className={`rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold focus:outline-none ${statusMeta.border} ${statusMeta.bg} ${statusMeta.color}`}
                    >
                      <option value="new" className="bg-[#111217]/75 backdrop-blur-sm text-amber-300">
                        New
                      </option>
                      <option value="reviewed" className="bg-[#111217]/75 backdrop-blur-sm text-sky-300">
                        Reviewed
                      </option>
                      <option value="resolved" className="bg-[#111217]/75 backdrop-blur-sm text-emerald-300">
                        Resolved
                      </option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void deleteFeedback(item.id)}
                      aria-label="Delete feedback"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090B] text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-wrap text-[15px] text-zinc-200 leading-relaxed">
                  {item.message}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
