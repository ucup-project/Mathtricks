import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Lock, Play } from 'lucide-react';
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

const METHOD_STEPS = [
  {
    n: '01',
    title: 'Watch',
    body: 'A focused 1–2 minute video works through one technique, from the first step to the final answer.',
  },
  {
    n: '02',
    title: 'Solve',
    body: 'Enter your own answer in the checker beneath the video and get immediate feedback on whether you understood it.',
  },
  {
    n: '03',
    title: 'Track',
    body: 'Mark each lesson complete and follow your progress across every module of the curriculum.',
  },
];

function SectionHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2
        className="mt-3 text-[26px] font-semibold tracking-tight text-zinc-100 sm:text-[30px]"
        style={{ textWrap: 'balance' }}
      >
        {title}
      </h2>
      {description && (
        <p className="mt-3 text-base leading-relaxed text-zinc-300 sm:text-base">{description}</p>
      )}
    </div>
  );
}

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
  const outlineModules = orderedCategories
    .filter((cat) => (trickCountByCategory.get(cat.id) ?? 0) > 0)
    .slice(0, 6);
  const hiddenModuleCount = Math.max(
    0,
    orderedCategories.filter((cat) => (trickCountByCategory.get(cat.id) ?? 0) > 0).length -
      outlineModules.length
  );

  const facts = [
    { label: 'Modules', value: orderedCategories.length > 0 ? String(orderedCategories.length) : '—' },
    { label: 'Video lessons', value: displayTrickCount > 0 ? String(displayTrickCount) : '—' },
    { label: 'Free previews', value: String(freeTricksCount) },
    { label: 'Access', value: 'Lifetime' },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-zinc-800 bg-[#09090B]/55 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0">
            <BrandLogo compactMobile />
          </div>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-8 text-[15px] text-zinc-400 md:flex"
          >
            <a href="#tricks-list" className="whitespace-nowrap transition-colors hover:text-zinc-100">
              Curriculum
            </a>
            <a href="#method" className="whitespace-nowrap transition-colors hover:text-zinc-100">
              Method
            </a>
            <a href="#faq" className="whitespace-nowrap transition-colors hover:text-zinc-100">
              FAQ
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <UserMenu compact />
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-zinc-800">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:py-28">
            <div className="lg:col-span-7">
              <p className="eyebrow">Structured mathematics</p>
              <h1
                className="mt-4 text-[34px] font-semibold leading-[1.15] tracking-tight text-zinc-100 sm:text-[42px] lg:text-[50px]"
                style={{ textWrap: 'balance' }}
              >
                Build real fluency in mathematics.
              </h1>
              <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-zinc-300 sm:text-lg">
                Short, focused video lessons organised into clear modules. Every lesson ends with
                an answer check, so you know you have understood a technique before you move on.
              </p>
              {freeTricksCount > 0 && (
                <p className="mt-3 max-w-xl text-[15px] text-zinc-400">
                  Start with {freeTricksCount} free preview {freeTricksCount === 1 ? 'lesson' : 'lessons'} — no
                  payment required.
                </p>
              )}

              <div className="mt-9 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-5">
                <button
                  type="button"
                  onClick={() => openAuthModal('/learn')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 py-3 text-[15px] font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                >
                  <span>Start learning</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#tricks-list"
                  className="inline-flex items-center justify-center gap-2 px-2 py-3 text-[15px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
                >
                  View the curriculum
                </a>
              </div>
            </div>

            {/* Curriculum outline */}
            <aside
              aria-label="Curriculum outline"
              className="self-start rounded-xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
                <p className="text-[15px] font-semibold text-zinc-100">Curriculum outline</p>
                <p className="font-mono text-[13px] tabular-nums text-zinc-400">
                  {displayTrickCount > 0 ? `${displayTrickCount} lessons` : 'In preparation'}
                </p>
              </div>

              {outlineModules.length === 0 ? (
                <p className="px-5 py-8 text-[15px] text-zinc-400">
                  New modules are being prepared.
                </p>
              ) : (
                <ol className="divide-y divide-zinc-800">
                  {outlineModules.map((cat, idx) => (
                    <li key={cat.id} className="flex items-center gap-4 px-5 py-3.5">
                      <span className="font-mono text-[13px] tabular-nums text-zinc-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[15px] text-zinc-200">{cat.name}</span>
                      <span className="font-mono text-[13px] tabular-nums text-zinc-400">
                        {trickCountByCategory.get(cat.id) ?? 0}
                      </span>
                    </li>
                  ))}
                </ol>
              )}

              {hiddenModuleCount > 0 && (
                <p className="border-t border-zinc-800 px-5 py-3 text-[13px] text-zinc-400">
                  + {hiddenModuleCount} more {hiddenModuleCount === 1 ? 'module' : 'modules'}
                </p>
              )}
            </aside>
          </div>

          {/* Facts */}
          <div className="border-t border-zinc-800">
            <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-px bg-zinc-800 lg:grid-cols-4 lg:border-x lg:border-zinc-800">
              {facts.map((fact) => (
                <div key={fact.label} className="bg-[#09090B]/60 px-4 py-6 sm:px-6">
                  <dt className="text-[13px] text-zinc-400">{fact.label}</dt>
                  <dd className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-zinc-100">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Method */}
        <section id="method" className="scroll-mt-16 border-b border-zinc-800 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="Method"
              title="One technique per lesson. Verified before you continue."
              description="Short lessons keep the focus on a single idea. The answer checker turns watching into practice."
            />

            <ol className="mt-12 grid gap-px overflow-hidden rounded-xl border border-zinc-800 bg-zinc-800 md:grid-cols-3">
              {METHOD_STEPS.map((step) => (
                <li key={step.n} className="bg-[#111217]/75 backdrop-blur-sm p-6 sm:p-8">
                  <span className="font-mono text-[13px] tabular-nums text-emerald-400">{step.n}</span>
                  <h3 className="mt-4 text-lg font-semibold text-zinc-100">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-zinc-300">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Curriculum */}
        <section id="tricks-list" className="scroll-mt-16 border-b border-zinc-800 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeader
              eyebrow="Curriculum"
              title="Every lesson, organised by module."
              description={
                freeTricksCount > 0
                  ? 'Open any lesson marked Free preview to watch it and test the answer checker. New lessons are added daily.'
                  : 'Every lesson unlocks permanently once you sign in and support the project. New lessons are added daily.'
              }
            />

            {/* Module tabs */}
            {orderedCategories.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter lessons by module"
                className="mt-10 flex items-center gap-6 overflow-x-auto border-b border-zinc-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryId === 'all'}
                  onClick={() => setActiveCategoryId('all')}
                  className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-3 text-[15px] font-medium transition-colors ${
                    activeCategoryId === 'all'
                      ? 'border-emerald-500 text-zinc-100'
                      : 'border-transparent text-zinc-400 hover:text-zinc-300'
                  }`}
                >
                  All <span className="ml-1 font-mono text-[13px] tabular-nums">{orderedTricks.length}</span>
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
                      className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-3 text-[15px] font-medium transition-colors ${
                        active
                          ? 'border-emerald-500 text-zinc-100'
                          : 'border-transparent text-zinc-400 hover:text-zinc-300'
                      }`}
                    >
                      {cat.name}{' '}
                      <span className="ml-1 font-mono text-[13px] tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Lesson list */}
            {visibleTricks.length === 0 ? (
              <div className="mt-8 rounded-xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-10 text-center">
                <p className="text-[15px] font-medium text-zinc-300">
                  {orderedTricks.length === 0
                    ? 'New lessons are being prepared.'
                    : 'No lessons available in this module yet.'}
                </p>
                <p className="mt-1 text-[13px] text-zinc-400">New lessons are added every day.</p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-800 border-b border-zinc-800">
                {visibleTricks.map((trick, idx) => {
                  const cat = categoryMap.get(trick.category_id);
                  const isFreePreview = Boolean(trick.is_free);
                  return (
                    <li key={trick.id}>
                      <button
                        type="button"
                        data-testid={
                          isFreePreview ? `free-trick-card-${trick.id}` : `locked-trick-card-${trick.id}`
                        }
                        onClick={() => {
                          if (isFreePreview) {
                            setPreviewTrick(trick);
                          } else {
                            openAuthModal('/learn');
                          }
                        }}
                        className="group grid w-full grid-cols-[2rem_1fr_auto] items-center gap-x-4 py-4 text-left transition-colors hover:bg-[#111217] sm:grid-cols-[3rem_1fr_auto_1.25rem] sm:px-3"
                      >
                        <span className="font-mono text-[13px] tabular-nums text-zinc-400">
                          {String(idx + 1).padStart(2, '0')}
                        </span>

                        <span className="min-w-0">
                          <span className="block text-[15px] font-medium leading-snug text-zinc-100 sm:text-base">
                            {trick.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-zinc-400">
                            {cat?.name ?? 'Math Module'}
                          </span>
                        </span>

                        {isFreePreview ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-emerald-400">
                            <Play className="h-3 w-3 fill-emerald-400" />
                            Free preview
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-zinc-400">
                            <Lock className="h-3 w-3" />
                            Members
                          </span>
                        )}

                        <ArrowRight className="hidden h-4 w-4 text-zinc-600 transition-all group-hover:translate-x-0.5 group-hover:text-emerald-400 sm:block" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Access */}
        <section className="border-b border-zinc-800 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-8 rounded-xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="eyebrow">Access</p>
                <h2
                  className="mt-3 text-[26px] font-semibold tracking-tight text-zinc-100 sm:text-[30px]"
                  style={{ textWrap: 'balance' }}
                >
                  Lifetime access, priced by you.
                </h2>
                <p className="mt-3 max-w-xl text-base leading-relaxed text-zinc-300">
                  Pay what you want in USD, starting from $1. One payment unlocks every lesson,
                  including those added later. No subscription.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:justify-end">
                <button
                  type="button"
                  onClick={() => openAuthModal('/learn')}
                  className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-6 py-3 text-[15px] font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                >
                  <span>Unlock lifetime access</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-16 py-16 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <SectionHeader eyebrow="FAQ" title="Frequently asked questions" />

            <div className="mt-10 divide-y divide-zinc-800 border-y border-zinc-800">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left"
                    >
                      <span className="text-[15px] font-medium text-zinc-100 sm:text-base">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-400' : 'text-zinc-400'
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-6 pr-8 text-[15px] leading-relaxed text-zinc-300">{item.a}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800 bg-[#09090B]/60 py-10 pb-20 sm:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <BrandLogo to="/" />
            <p className="mt-2 max-w-sm text-[15px] text-zinc-400">
              Structured math lessons in short videos. Try the free previews, then unlock lifetime
              access in USD.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-[15px]">
            <Link
              to="/terms"
              className="whitespace-nowrap text-zinc-400 transition-colors hover:text-zinc-200"
            >
              Terms &amp; Conditions
            </Link>
            <button
              type="button"
              onClick={() => openAuthModal('/learn')}
              className="whitespace-nowrap font-medium text-emerald-400 transition-colors hover:text-emerald-300"
            >
              Start learning →
            </button>
          </div>
        </div>
      </footer>

      {/* Free lesson preview modal */}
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
