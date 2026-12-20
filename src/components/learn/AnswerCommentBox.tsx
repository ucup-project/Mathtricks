import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Send, Share2, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Trick } from '../../types';
import { checkTrickAnswer, type AnswerCheckStatus } from '../../utils/answerCheck';
import { copyTextToClipboard } from '../../utils/browser';

interface AnswerCommentBoxProps {
  trick: Trick;
  showShareButton?: boolean;
}

export function AnswerCommentBox({ trick, showShareButton = true }: AnswerCommentBoxProps) {
  const { user } = useApp();
  const [answerText, setAnswerText] = useState('');
  const [status, setStatus] = useState<AnswerCheckStatus | 'idle'>('idle');
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    setAnswerText('');
    setStatus('idle');
    setShareCopied(false);
  }, [trick.id]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!answerText.trim()) return;
    const result = checkTrickAnswer(answerText, trick.correct_answer);
    setStatus(result);
  }

  async function handleShareProgress() {
    if (typeof window === 'undefined') return;
    const refParam = user?.id ? `?ref=${encodeURIComponent(user.id)}` : '';
    const shareUrl = `${window.location.origin}/${refParam}`;
    const shareText = `I just solved "${trick.title}" on MathTricks! Try these fast math shortcuts too:`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'MathTricks — Fast Math Shortcuts',
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported — fallback to clipboard
      }
    }

    const copied = await copyTextToClipboard(`${shareText} ${shareUrl}`);
    if (copied) {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 3000);
    }
  }

  const outlineClasses =
    status === 'correct'
      ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-500/[0.06]'
      : status === 'wrong'
        ? 'border-rose-500 ring-2 ring-rose-500/40 bg-rose-500/[0.06]'
        : 'border-zinc-800 bg-[#111217]/75 backdrop-blur-sm focus-within:border-zinc-600';

  return (
    <section aria-label="Answer check box" className="mt-6">
      <form
        onSubmit={handleSubmit}
        data-testid="answer-comment-box"
        data-answer-status={status}
        className={`flex items-center gap-2 rounded-2xl border p-2 pl-4 transition-all duration-200 ${outlineClasses}`}
      >
        <input
          type="text"
          value={answerText}
          onChange={(e) => {
            setAnswerText(e.target.value);
            if (status !== 'idle') {
              setStatus('idle');
            }
          }}
          placeholder="Type your answer here..."
          aria-label="Type your answer here"
          data-testid="answer-comment-input"
          className="min-w-0 flex-1 bg-transparent py-2 text-[15px] sm:text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
        />

        <button
          type="submit"
          disabled={!answerText.trim()}
          data-testid="answer-comment-submit"
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-[13px] sm:text-[15px] font-bold transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
            status === 'correct'
              ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
              : status === 'wrong'
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          <span>Check</span>
        </button>
      </form>

      {status === 'correct' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <p
            role="status"
            data-testid="answer-feedback"
            className="inline-flex items-center gap-1.5 text-[13px] sm:text-[15px] font-semibold text-emerald-400"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Correct! Nice work!</span>
          </p>

          {showShareButton && (
            <button
              type="button"
              onClick={() => void handleShareProgress()}
              data-testid="share-referral-btn"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm px-3 py-1.5 text-[13px] font-medium text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Invite link copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Invite a Friend</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {status === 'wrong' && (
        <p
          role="status"
          data-testid="answer-feedback"
          className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] sm:text-[15px] font-semibold text-rose-400"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>Not quite right — give it another try!</span>
        </p>
      )}

      {status === 'unconfigured' && (
        <p
          role="status"
          data-testid="answer-feedback"
          className="mt-2.5 text-[13px] text-amber-300"
        >
          An answer key has not been configured for this video yet.
        </p>
      )}
    </section>
  );
}
