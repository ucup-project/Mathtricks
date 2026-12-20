import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Layers,
  Lock,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { TrickPreviewModal } from '../components/TrickPreviewModal';
import { UserMenu } from '../components/UserMenu';
import { useApp } from '../context/AppContext';
import type { Trick } from '../types';
import { getOrderedTricks, sortCategories } from '../utils/course';
import { trackViewContent } from '../utils/tracking';

const FAQ_ITEMS = [
  {
    q: 'Can I try free lessons before paying?',
    a: 'Yes! Click any trick marked "Free Preview" in the list above to watch the video and test the instant answer checker right away — no account or payment required.',
  },
  {
    q: 'How does Pay What You Want Lifetime Access work?',
    a: 'Simply sign up or sign in with your Email or Google account, then choose any support amount in USD ($1 minimum). Once payment is confirmed, every module, video lesson, and future daily update unlocks permanently with no recurring subscription.',
  },
  {
    q: 'Is there a minimum payment amount?',
    a: 'You can pay what you want starting from $1 USD. Pick one of the suggested tiers ($5, $9, $19, or $29) or enter any custom amount in US dollars.',
  },
  {
    q: 'Which payment methods are supported worldwide?',
    a: 'Payments are processed securely in USD via Dodo Payments using Visa, Mastercard, American Express, Apple Pay, Google Pay, and local payment methods from almost any country.',
  },
  {
    q: 'Does it work on mobile and include new tricks?',
    a: 'Absolutely. MathTricks is built for phones, tablets, and desktops, and every new short math trick added daily is automatically included in your lifetime access.',
  },
];

export function LandingPage() {
  const { user, loading, categories, tricks, publicStats, openAuthModal } = useApp();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [previewTrick, setPreviewTrick] = useState<Trick | null>(null);

  useEffect(() => {
    trackViewContent({ contentName: 'MathTricks Landing Page' });
  }, []);

  const orderedCategories = useMemo(() => sortCategories(categories), [categories]);
  const orderedTricks = useMemo(
    () => getOrderedTricks(categories, tricks),
    [categories, tricks]
  );

  const freeTricksCount = useMemo(
    () => orderedTricks.filter((t) => t.is_free).length,
    [orderedTricks]
  );

  const categoryMap = useMemo(
    () => new Map(orderedCategories.map((cat) => [cat.id, cat])),
    [orderedCategories]
  );

  const visibleTricks = useMemo(() => {
    if (activeCategoryId === 'all') return orderedTricks;
    return orderedTricks.filter((trick) => trick.category_id === activeCategoryId);
  }, [activeCategoryId, orderedTricks]);

  const trickCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    orderedTricks.forEach((t) => {
      counts.set(t.category_id, (counts.get(t.category_id) ?? 0) + 1);
    });
    return counts;
  }, [orderedTricks]);

  if (!loading && user) {
    return <Navigate to="/learn" replace />;
  }

  const displayTrickCount = Math.max(orderedTricks.length, publicStats.total_tricks);

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-zinc-100">
      {/* 1. Sticky Minimal Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/55 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-6">
          <div className="min-w-0">
            <BrandLogo compactMobile />
          </div>

          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400"
          >
            <a href="#tricks-list" className="hover:text-zinc-100 transition-colors whitespace-nowrap">
              Tricks Catalog
            </a>
            <a href="#benefits" className="hover:text-zinc-100 transition-colors whitespace-nowrap">
              Why MathTricks
            </a>
            <a href="#faq" className="hover:text-zinc-100 transition-colors whitespace-nowrap">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <UserMenu compact />
          </div>
        </div>
      </header>

      <main>
        {/* 2. Hero Section */}
        <section className="relative overflow-hidden border-b border-zinc-800/70">
          {/* Animated Green Aurora Background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="hero-aurora-ribbon-a absolute -top-28 -left-1/4 h-[380px] sm:h-[460px] w-[95%] sm:w-[75%] rounded-full" />
            <div className="hero-aurora-ribbon-b absolute -top-16 -right-1/4 h-[360px] sm:h-[440px] w-[90%] sm:w-[72%] rounded-full" />
            <div className="hero-aurora-core absolute top-8 left-1/2 h-[300px] sm:h-[360px] w-[85%] sm:w-[60%] rounded-full" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#09090B]/30 to-[#09090B]" />
          </div>

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-24 lg:pb-24">
            <div className="mx-auto max-w-3xl text-center flex flex-col items-center">
              <h1
                className="w-[min(calc(100vw-2rem),68rem)] max-w-none text-[clamp(1.75rem,4.2vw,3rem)] font-extrabold tracking-tight text-zinc-100 leading-[1.14]"
                style={{ textWrap: 'balance' }}
              >
                <span className="block sm:whitespace-nowrap">
                  Master 100+ Fast <span className="text-emerald-400">Math Tricks</span>
                </span>
                <span className="block sm:whitespace-nowrap">Without Reading Thick, Boring Textbooks</span>
              </h1>

              <p className="mt-4 sm:mt-5 text-[15px] sm:text-lg text-zinc-400 leading-relaxed max-w-2xl">
                Every shortcut is taught in crisp 1–2 minute videos organized cleanly by topic.{' '}
                {freeTricksCount > 0 ? (
                  <>
                    Try <span className="text-emerald-400 font-semibold">{freeTricksCount} free tricks</span> right now, then unlock lifetime access with{' '}
                    <span className="text-zinc-200 font-semibold">pay-what-you-want USD support</span>.
                  </>
                ) : (
                  <>
                    Unlock every lesson forever with{' '}
                    <span className="text-zinc-200 font-semibold">pay-what-you-want USD support</span>.
                  </>
                )}
              </p>

              <div className="mt-7 sm:mt-8 flex w-full justify-center">
                <button
                  type="button"
                  onClick={() => openAuthModal('/learn')}
                  className="btn-emerald-glow inline-flex w-4/5 sm:w-[320px] items-center justify-center gap-2 rounded-full border border-emerald-500/50 bg-[#111217] px-8 py-3.5 text-sm sm:text-base font-semibold text-zinc-100 hover:bg-zinc-800/80 transition-colors text-center sm:whitespace-nowrap"
                >
                  <span>Try It Now →</span>
                </button>
              </div>

              {/* Dynamic Info Strip */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-zinc-400">
                {displayTrickCount > 0 ? (
                  <span className="tabular-nums">
                    <strong className="font-mono text-zinc-100 mr-1">{displayTrickCount}</strong>
                    video tricks
                  </span>
                ) : (
                  <span className="text-zinc-200 font-medium">Short Video Lessons</span>
                )}
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-emerald-400">Updated Daily</span>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span>Pay in USD · Lifetime Access</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById('tricks-list')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="group mt-7 inline-flex flex-col items-center gap-1.5 text-xs sm:text-sm font-medium text-zinc-400 hover:text-emerald-300 transition-colors cursor-pointer"
              >
                <span>Browse all math tricks</span>
                <ArrowDown className="h-4 w-4 text-emerald-400 transition-transform duration-200 group-hover:translate-y-1" />
              </button>
            </div>
          </div>
        </section>

        {/* 3. Dynamic Math Tricks Catalog */}
        <section id="tricks-list" className="scroll-mt-16 border-b border-zinc-800/70 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Updated daily</span>
                </p>
                <h2
                  className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100"
                  style={{ textWrap: 'balance' }}
                >
                  Fast Math Tricks Ready to Master
                </h2>
                <p className="mt-2.5 text-base text-zinc-400 leading-relaxed">
                  {freeTricksCount > 0 ? (
                    <>
                      Click any lesson marked{' '}
                      <span className="text-emerald-400 font-semibold">Free Preview</span> to watch immediately &amp; test your answer. New lessons are{' '}
                      <span className="text-emerald-400 font-medium">added every day</span>.
                    </>
                  ) : (
                    <>
                      Every lesson below unlocks permanently as soon as you sign in and support — new tricks are{' '}
                      <span className="text-emerald-400 font-medium">added every day</span>.
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs sm:text-sm text-zinc-400 tabular-nums shrink-0">
                <span className="inline-flex items-center gap-1.5 text-zinc-200 font-medium">
                  <Layers className="h-4 w-4 text-emerald-400" />
                  {orderedCategories.length} Modules
                </span>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 text-zinc-200 font-medium">
                  <BookOpen className="h-4 w-4 text-emerald-400" />
                  {orderedTricks.length} Video Tricks
                </span>
              </div>
            </div>

            {/* Category Filter Bar */}
            {orderedCategories.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter trick modules"
                className="mt-8 flex items-center gap-2 overflow-x-auto pb-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryId === 'all'}
                  onClick={() => setActiveCategoryId('all')}
                  className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeCategoryId === 'all'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                      : 'border border-zinc-800 bg-[#111217] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  All ({orderedTricks.length})
                </button>
                {orderedCategories.map((cat) => {
                  const count = trickCountByCategory.get(cat.id) ?? 0;
                  if (count === 0) return null;
                  const active = activeCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCategoryId(cat.id)}
                      className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                          : 'border border-zinc-800 bg-[#111217] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      {cat.name} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Trick List Grid */}
            {visibleTricks.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-zinc-800 bg-[#111217] p-10 text-center">
                <p className="text-sm font-medium text-zinc-300">
                  {orderedTricks.length === 0
                    ? 'New math tricks are being prepared.'
                    : 'No tricks available in this module yet.'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Fresh math shortcuts are being added every day.
                </p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleTricks.map((trick, idx) => {
                  const cat = categoryMap.get(trick.category_id);
                  const isFreePreview = Boolean(trick.is_free);
                  return (
                    <button
                      key={trick.id}
                      type="button"
                      data-testid={isFreePreview ? `free-trick-card-${trick.id}` : `locked-trick-card-${trick.id}`}
                      onClick={() => {
                        if (isFreePreview) {
                          setPreviewTrick(trick);
                        } else {
                          openAuthModal('/learn');
                        }
                      }}
                      className={`group flex items-start gap-3.5 rounded-xl border p-4 text-left transition-all ${
                        isFreePreview
                          ? 'border-emerald-500/45 bg-emerald-500/[0.04] hover:border-emerald-400 hover:bg-emerald-500/[0.08]'
                          : 'border-zinc-700/60 bg-[#111217]/60 backdrop-blur-sm hover:border-emerald-500/40 hover:bg-[#111217]/90'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition-colors tabular-nums ${
                          isFreePreview
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-[#09090B] text-zinc-400 group-hover:border-emerald-500/40 group-hover:text-emerald-400'
                        }`}
                      >
                        {isFreePreview ? (
                          <Play className="h-3.5 w-3.5 fill-emerald-300 ml-0.5" />
                        ) : (
                          String(idx + 1).padStart(2, '0')
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-zinc-100 leading-snug group-hover:text-white transition-colors">
                            {trick.title}
                          </p>
                          {isFreePreview && (
                            <span className="inline-flex items-center rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 whitespace-nowrap">
                              Free Preview
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                          <span className="text-emerald-400/90 font-medium">
                            {cat?.name ?? 'Math Module'}
                          </span>
                          <span aria-hidden="true" className="text-zinc-700">
                            ·
                          </span>
                          {isFreePreview ? (
                            <span className="font-medium text-emerald-300">
                              Click to watch &amp; check your answer live
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-zinc-400">
                              <Lock className="h-3 w-3 text-zinc-500" />
                              Lifetime Access
                            </span>
                          )}
                        </div>
                      </div>

                      <ArrowRight className="h-4 w-4 text-zinc-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Inline Conversion Strip */}
            <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-[#111217] p-5 sm:p-6">
              <div>
                <p className="text-sm sm:text-base font-bold text-zinc-100">
                  {displayTrickCount > 0
                    ? `Ready to unlock all ${displayTrickCount} video tricks + daily updates?`
                    : 'Ready to unlock every video trick + daily updates?'}
                </p>
                <p className="mt-1 text-xs sm:text-sm text-zinc-400">
                  Pay what you want in USD ($1 minimum) — one-time payment, lifetime access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal('/learn')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Unlock Lifetime Access</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* 4. Problem vs Solution */}
        <section id="benefits" className="scroll-mt-16 border-b border-zinc-800/70 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-emerald-400">Why MathTricks?</p>
              <h2
                className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100"
                style={{ textWrap: 'balance' }}
              >
                Stop Wasting Hours on Long, Dry Textbook Chapters
              </h2>
              <p className="mt-3 text-base text-zinc-400 leading-relaxed">
                See the difference between traditional textbook memorization and learning through curated short-form math shortcuts.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* Old Way */}
              <div className="rounded-2xl border border-zinc-800 bg-[#111217] p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-zinc-300">The Old Way (Heavy Textbooks)</h3>
                    <BookOpen className="w-5 h-5 text-zinc-500" />
                  </div>
                  <p className="mt-1.5 text-sm text-zinc-500">
                    Buried in walls of theory that take forever to apply.
                  </p>

                  <ul className="mt-6 space-y-4 text-sm text-zinc-400">
                    <li className="flex items-start gap-3">
                      <X className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>Hundreds of dense pages before you ever see a practical shortcut.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <X className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>Clunky formulas that are easy to blank out on under timed exams.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <X className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>Takes hours of reading just to master a single calculation pattern.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <X className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>Hard to review quickly on the go right before a test or interview.</span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* MathTricks Way */}
              <div className="rounded-2xl border border-emerald-500/35 bg-[#111217] p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-zinc-100">The MathTricks Way</h3>
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  </div>
                  <p className="mt-1.5 text-sm text-emerald-400/90">
                    Straight to the pattern, cleanly organized, and effortless to revisit anytime.
                  </p>

                  <ul className="mt-6 space-y-4 text-sm text-zinc-200">
                    <li className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Focused 1–2 minute videos that jump straight into worked examples.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Practical mental math &amp; algebra shortcuts built for exams and everyday speed.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Instant answer checker right beneath each video to lock in the technique.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Accessible anywhere on mobile, tablet, or desktop with Email or Google sign-in.</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. FAQ Accordion */}
        <section id="faq" className="scroll-mt-16 py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <div className="text-center">
              <p className="text-sm font-semibold text-emerald-400">Frequently Asked Questions</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                Got Questions? We Have Answers
              </h2>
            </div>

            <div className="mt-10 divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-[#111217]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 sm:px-6 py-4.5 text-left hover:bg-zinc-800/30 transition-colors"
                    >
                      <span className="text-sm sm:text-base font-semibold text-zinc-100">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 sm:px-6 pb-5 text-sm text-zinc-400 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 6. Minimal Footer */}
      <footer className="border-t border-zinc-800/80 bg-[#09090B]/60 py-10 pb-20 sm:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 sm:px-6">
          <div>
            <BrandLogo to="/" />
            <p className="mt-2 text-sm text-zinc-400">
              Master fast math tricks through concise short videos — try free previews, unlock lifetime access in USD.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-sm">
            <Link
              to="/terms"
              className="text-zinc-400 hover:text-zinc-200 transition-colors whitespace-nowrap"
            >
              Terms &amp; Conditions
            </Link>
            <button
              type="button"
              onClick={() => openAuthModal('/learn')}
              className="font-semibold text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              Start Learning →
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Free Trick Preview Modal */}
      <TrickPreviewModal
        trick={previewTrick}
        categoryName={previewTrick ? categoryMap.get(previewTrick.category_id)?.name : undefined}
        totalTricks={displayTrickCount}
        onClose={() => setPreviewTrick(null)}
        onUnlockAll={() => {
          setPreviewTrick(null);
          openAuthModal('/learn');
        }}
      />
    </div>
  );
}
