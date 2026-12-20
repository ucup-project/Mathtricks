import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { copyTextToClipboard, detectInAppBrowser } from '../utils/browser';
import { GoogleIcon } from './GoogleIcon';

type AuthMode = 'signin' | 'signup' | 'magic';

export function AuthModal() {
  const {
    authModalOpen,
    authRedirectPath,
    setAuthModalOpen,
    isLocalPreview,
    signInWithEmail,
    signUpWithEmail,
    signInWithMagicLink,
    signInWithGoogle,
    pushToast,
  } = useApp();

  const navigate = useNavigate();
  const inAppInfo = useMemo(() => detectInAppBrowser(), []);

  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!authModalOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    setCopiedLink(false);

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        setAuthModalOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, setAuthModalOpen, submitting]);

  if (!authModalOpen) return null;

  async function handleCopyLink() {
    const ok = await copyTextToClipboard(window.location.href);
    if (ok) {
      setCopiedLink(true);
      pushToast({
        type: 'success',
        title: 'Link copied',
        description: 'Open Chrome or Safari and paste this link to sign in with Google.',
      });
      window.setTimeout(() => setCopiedLink(false), 3000);
    } else {
      pushToast({
        type: 'error',
        title: 'Unable to copy automatically',
        description: 'Copy the page URL manually and open it in Chrome or Safari.',
      });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Unable to sign in with email.');
          return;
        }
        navigate(authRedirectPath);
      } else if (mode === 'signup') {
        const res = await signUpWithEmail(email, password, fullName);
        if (!res.ok) {
          setErrorMsg(res.error || 'Unable to create an account with email.');
          return;
        }
        if (res.needsConfirmation) {
          setInfoMsg(
            `A confirmation link has been sent to ${email.trim()}. Open your inbox to enter the learning workspace.`
          );
          return;
        }
        navigate(authRedirectPath);
      } else {
        const res = await signInWithMagicLink(email, authRedirectPath);
        if (!res.ok) {
          setErrorMsg(res.error || 'Unable to send sign-in link.');
          return;
        }
        if (isLocalPreview) {
          navigate(authRedirectPath);
        } else {
          setInfoMsg(
            `An instant sign-in link has been sent to ${email.trim()}. Check your inbox (or spam folder) and click the link.`
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          setAuthModalOpen(false);
        }
      }}
    >
      <div className="relative w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-zinc-800 bg-[#111217] p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={() => !submitting && setAuthModalOpen(false)}
          aria-label="Close sign-in modal"
          className="absolute right-4 top-4 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-8">
          <p className="text-xs font-semibold text-emerald-400">
            Access the MathTricks Workspace
          </p>
          <h2 id="auth-modal-title" className="mt-1 text-xl font-bold text-zinc-100">
            {mode === 'signup' ? 'Create Your Account' : 'Sign In to Your Account'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
            Use email to sign in smoothly from Instagram, TikTok, or any browser worldwide.
          </p>
        </div>

        {/* In-App Browser Friendly Warning (Instagram / TikTok / Facebook / LINE) */}
        {inAppInfo.isInAppBrowser && (
          <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-semibold text-amber-200 leading-snug">
                  You are browsing inside {inAppInfo.appName ?? 'an in-app browser'}
                </p>
                <p className="text-amber-100/80 leading-relaxed">
                  Google sign-in is restricted by {inAppInfo.appName ?? 'this app'}. Use{' '}
                  <span className="font-semibold text-white">Sign In with Email</span> below for instant access, or copy the link to open in Chrome/Safari.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#09090B]/70 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Link Copied · Open in Chrome/Safari</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Link (Open in Chrome/Safari)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Method: Email Auth */}
        <div className="mt-5">
          <div
            role="tablist"
            aria-label="Choose email sign-in method"
            className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-800 bg-[#09090B] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'magic'}
              onClick={() => {
                setMode('magic');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'magic'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Email Link
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  Display Name (optional)
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  maxLength={60}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Emma Carter"
                  className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-zinc-300 mb-1"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {mode !== 'magic' && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-zinc-300 mb-1"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={mode === 'signup' ? 'Minimum 6 characters' : 'Enter your password'}
                  className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            )}

            {mode === 'magic' && (
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                No password required — we will email you a one-click sign-in link directly to your inbox.
              </p>
            )}

            {errorMsg && (
              <p role="alert" className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {errorMsg}
              </p>
            )}

            {infoMsg && (
              <p role="status" className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200 leading-relaxed">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              data-testid="auth-email-submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : mode === 'signup' ? (
                <>
                  <Mail className="h-4 w-4" />
                  <span>Sign Up &amp; Start Learning</span>
                </>
              ) : mode === 'magic' ? (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Send Sign-In Link</span>
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  <span>Sign In with Email</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-800" />
          <span className="text-[11px] font-medium text-zinc-500">or</span>
          <div className="h-px flex-1 bg-zinc-800" />
        </div>

        {/* Secondary Method: Google OAuth */}
        {inAppInfo.isInAppBrowser ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#09090B] px-4 py-3 text-xs sm:text-sm font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
            >
              <ExternalLink className="h-4 w-4 text-zinc-400" />
              <span>Copy Link to Sign In with Google in Chrome/Safari</span>
            </button>
            <p className="text-center text-[11px] text-zinc-500">
              Tap the three dots (⋮ / •••) in the corner and choose &ldquo;Open in Browser&rdquo;.
            </p>
          </div>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void signInWithGoogle(authRedirectPath)}
            data-testid="auth-google-btn"
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-zinc-700 bg-white px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-zinc-100 disabled:opacity-60 transition-colors"
          >
            <GoogleIcon className="h-4 w-4 shrink-0" />
            <span>Continue with Google</span>
          </button>
        )}

        {isLocalPreview && (
          <p className="mt-4 text-center text-[11px] text-zinc-500">
            Local Preview Mode: any email signs in immediately without server verification.
          </p>
        )}
      </div>
    </div>
  );
}
