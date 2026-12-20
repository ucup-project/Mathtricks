import { useEffect } from 'react';
import { ArrowRight, Play, Sparkles, X } from 'lucide-react';
import type { Trick } from '../types';
import { trackViewContent } from '../utils/tracking';
import { AnswerCommentBox } from './learn/AnswerCommentBox';
import { ProtectedYoutubePlayer } from './learn/ProtectedYoutubePlayer';

interface TrickPreviewModalProps {
  trick: Trick | null;
  categoryName?: string;
  totalTricks: number;
  onClose: () => void;
  onUnlockAll: () => void;
}

export function TrickPreviewModal({
  trick,
  categoryName,
  totalTricks,
  onClose,
  onUnlockAll,
}: TrickPreviewModalProps) {
  useEffect(() => {
    if (!trick) return;
    trackViewContent({
      contentName: trick.title,
      contentCategory: categoryName ?? 'Free Preview',
    });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [trick, categoryName, onClose]);

  if (!trick) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trick-preview-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl rounded-2xl border border-zinc-800 bg-[#111217] p-4 sm:p-6 shadow-2xl max-h-[94vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close trick preview"
          className="absolute right-3.5 top-3.5 sm:right-5 sm:top-5 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <div className="pr-10">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 font-bold text-emerald-300">
              <Play className="h-3 w-3 fill-emerald-300" />
              Free Preview
            </span>
            {categoryName && (
              <>
                <span className="text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-zinc-400">{categoryName}</span>
              </>
            )}
          </div>
          <h2
            id="trick-preview-modal-title"
            className="mt-2 text-lg sm:text-2xl font-extrabold tracking-tight text-zinc-100 leading-snug"
          >
            {trick.title}
          </h2>
          {trick.description && (
            <p className="mt-1 text-[13px] sm:text-[15px] text-zinc-400 leading-relaxed">
              {trick.description}
            </p>
          )}
        </div>

        {/* Interactive Video Player */}
        <div className="mt-4">
          <ProtectedYoutubePlayer youtubeUrl={trick.youtube_url} title={trick.title} />
        </div>

        {/* Interactive Answer Check */}
        <AnswerCommentBox trick={trick} showShareButton={false} />

        {/* Conversion CTA Banner */}
        <div className="mt-6 rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/12 via-emerald-500/8 to-[#09090B] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Lifetime Full Access · Updated Daily</span>
            </p>
            <p className="mt-1 text-[15px] sm:text-base font-bold text-zinc-100">
              Loved this trick? Unlock all {totalTricks}+ tricks forever →
            </p>
            <p className="mt-0.5 text-[13px] text-zinc-400">
              Sign up in 30 seconds with Email or Google, then pay what you want in USD (starting at $1).
            </p>
          </div>
          <button
            type="button"
            onClick={onUnlockAll}
            data-testid="preview-modal-unlock-cta"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Unlock All Tricks</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
