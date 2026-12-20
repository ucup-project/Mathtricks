import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { FeedbackCategory } from '../types';

const CATEGORY_OPTIONS: Array<{
  id: FeedbackCategory;
  label: string;
  hint: string;
  placeholder: string;
  Icon: typeof Lightbulb;
}> = [
  {
    id: 'suggestion',
    label: 'Suggestion',
    hint: 'Topic or feature idea',
    placeholder: 'e.g. Please add fast division tricks or extra mental math practice sets...',
    Icon: Lightbulb,
  },
  {
    id: 'issue',
    label: 'Account Issue',
    hint: 'Access or billing problem',
    placeholder: 'e.g. My Dodo Payments checkout succeeded, but Lifetime Access has not unlocked yet...',
    Icon: AlertTriangle,
  },
  {
    id: 'bug',
    label: 'Bug / Error',
    hint: 'Video or UI glitch',
    placeholder: 'e.g. A video in the Algebra module did not load on my mobile browser...',
    Icon: Bug,
  },
  {
    id: 'other',
    label: 'Other',
    hint: 'General question',
    placeholder: 'Write your question or message here...',
    Icon: HelpCircle,
  },
];

export function FeedbackWidget() {
  const { user, loading, submitFeedback } = useApp();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isAdminPage = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting]);

  useEffect(() => {
    if (open && !submitted) {
      const timer = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [open, submitted]);

  if (loading || isAdminPage) {
    return null;
  }

  const activeCategory =
    CATEGORY_OPTIONS.find((item) => item.id === category) ?? CATEGORY_OPTIONS[0];

  function handleOpenModal() {
    setValidationError('');
    setSubmitted(false);
    setOpen(true);
  }

  function handleCloseModal() {
    if (submitting) return;
    setOpen(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      setValidationError('Please write at least 5 characters.');
      textareaRef.current?.focus();
      return;
    }

    setValidationError('');
    setSubmitting(true);
    try {
      const ok = await submitFeedback({
        category,
        message: trimmed,
        senderName: user ? user.full_name : senderName,
        senderEmail: user ? user.email : senderEmail,
        pagePath: location.pathname,
      });
      if (ok) {
        setMessage('');
        setSubmitted(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* Floating Feedback Button — Bottom Right */}
      <button
        type="button"
        onClick={handleOpenModal}
        data-testid="floating-feedback-btn"
        aria-label="Open feedback and support form"
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 inline-flex items-center gap-2 rounded-xl border border-zinc-700/90 bg-[#111217]/95 px-3.5 py-2.5 sm:px-4 sm:py-3 text-[13px] sm:text-[15px] font-semibold text-zinc-100 shadow-2xl backdrop-blur-md hover:border-emerald-500/60 hover:bg-zinc-900 hover:text-white transition-all"
      >
        <MessageSquarePlus className="h-4 w-4 text-emerald-400 shrink-0" />
        <span className="sm:hidden">Feedback</span>
        <span className="hidden sm:inline">Feedback &amp; Support</span>
      </button>

      {/* Feedback Modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
        >
          <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-zinc-800 bg-[#111217] p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-emerald-400 text-[13px] font-semibold">
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>Feedback &amp; Support</span>
                </div>
                <h2
                  id="feedback-modal-title"
                  className="mt-1 text-lg sm:text-xl font-bold text-zinc-100"
                >
                  Send Feedback or Report an Issue
                </h2>
                <p className="mt-0.5 text-[13px] sm:text-[15px] text-zinc-400">
                  Share topic requests, bugs, or account issues so our team can help you fast.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close feedback form"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitted ? (
              <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <h3 className="mt-3 text-base font-bold text-zinc-100">
                  Your Feedback Has Been Sent!
                </h3>
                <p className="mt-1.5 text-[13px] sm:text-[15px] text-zinc-300 leading-relaxed">
                  Thank you for helping improve MathTricks. Our team will review your message shortly.
                </p>
                <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="w-full sm:w-auto rounded-lg border border-zinc-700 bg-[#09090B] px-4 py-2 text-[13px] font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
                  >
                    Send Another Message
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="w-full sm:w-auto rounded-lg bg-emerald-500 px-5 py-2 text-[13px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {/* Report Type */}
                <div>
                  <label className="block text-[13px] font-semibold text-zinc-300 mb-2">
                    Category
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {CATEGORY_OPTIONS.map((opt) => {
                      const active = opt.id === category;
                      const Icon = opt.Icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCategory(opt.id)}
                          aria-pressed={active}
                          className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-emerald-500/60 bg-emerald-500/12 text-zinc-100'
                              : 'border-zinc-800 bg-[#09090B] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 mt-0.5 shrink-0 ${
                              active ? 'text-emerald-400' : 'text-zinc-400'
                            }`}
                          />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-zinc-100">
                              {opt.label}
                            </span>
                            <span className="block text-xs text-zinc-400 leading-snug mt-0.5">
                              {opt.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sender Identity */}
                {user ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[13px]">
                    <div className="min-w-0">
                      <span className="text-zinc-400">Sending as </span>
                      <span className="font-semibold text-zinc-200">{user.full_name}</span>
                      <span className="block text-xs text-zinc-400 truncate mt-0.5">
                        {user.email}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="feedback-sender-name"
                        className="block text-[13px] font-medium text-zinc-300 mb-1"
                      >
                        Name (optional)
                      </label>
                      <input
                        id="feedback-sender-name"
                        type="text"
                        maxLength={80}
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Your name"
                        className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3 py-2 text-[13px] sm:text-[15px] text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="feedback-sender-email"
                        className="block text-[13px] font-medium text-zinc-300 mb-1"
                      >
                        Email (optional)
                      </label>
                      <input
                        id="feedback-sender-email"
                        type="email"
                        maxLength={120}
                        value={senderEmail}
                        onChange={(e) => setSenderEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3 py-2 text-[13px] sm:text-[15px] text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Message */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="feedback-message"
                      className="text-[13px] font-semibold text-zinc-300"
                    >
                      {activeCategory.label} Details
                    </label>
                    <span className="text-xs font-mono text-zinc-400 tabular-nums">
                      {message.length}/1500
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id="feedback-message"
                    rows={4}
                    maxLength={1500}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder={activeCategory.placeholder}
                    className={`w-full rounded-xl border bg-[#09090B] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder-zinc-600 focus:outline-none resize-y ${
                      validationError
                        ? 'border-rose-500 focus:border-rose-400'
                        : 'border-zinc-800 focus:border-emerald-500'
                    }`}
                  />
                  {validationError && (
                    <p className="mt-1 text-[13px] text-rose-400">{validationError}</p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={submitting}
                    className="rounded-xl border border-zinc-800 bg-[#09090B] px-4 py-2.5 text-[13px] sm:text-[15px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-[13px] sm:text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Send {activeCategory.label}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
