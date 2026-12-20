import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Crown,
  Heart,
  Menu,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { UserMenu } from '../components/UserMenu';
import { AnswerCommentBox } from '../components/learn/AnswerCommentBox';
import { CourseSidebar } from '../components/learn/CourseSidebar';
import { ProtectedYoutubePlayer } from '../components/learn/ProtectedYoutubePlayer';
import { SupportGateView } from '../components/learn/SupportGateView';
import { useApp } from '../context/AppContext';
import {
  canAccessTrick,
  getAdjacentTricks,
  getOrderedTricks,
} from '../utils/course';

export function LearnPage() {
  const {
    user,
    categories,
    tricks,
    completedTrickIds,
    toggleTrickCompleted,
    openCheckoutFlow,
    loading,
  } = useApp();

  const orderedTricks = useMemo(
    () => getOrderedTricks(categories, tricks),
    [categories, tricks]
  );

  const freeTricks = useMemo(
    () => orderedTricks.filter((t) => t.is_free),
    [orderedTricks]
  );

  const [selectedTrickId, setSelectedTrickId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Pick initial trick cleanly
  useEffect(() => {
    if (orderedTricks.length === 0) {
      setSelectedTrickId(null);
      return;
    }
    const exists = selectedTrickId && orderedTricks.some((t) => t.id === selectedTrickId);
    if (!exists) {
      setSelectedTrickId(orderedTricks[0].id);
    }
  }, [orderedTricks, selectedTrickId]);

  const activeTrick = useMemo(
    () => orderedTricks.find((t) => t.id === selectedTrickId) ?? null,
    [orderedTricks, selectedTrickId]
  );

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === activeTrick?.category_id) ?? null,
    [activeTrick, categories]
  );

  const { prevTrick, nextTrick, currentIndex } = useMemo(
    () => getAdjacentTricks(orderedTricks, activeTrick?.id ?? null),
    [orderedTricks, activeTrick]
  );

  const totalTricks = orderedTricks.length;
  const completedCount = orderedTricks.filter((t) => completedTrickIds.has(t.id)).length;
  const progressPercent = totalTricks > 0 ? Math.round((completedCount / totalTricks) * 100) : 0;

  const isLifetimeOrAdmin = Boolean(user?.is_lifetime || user?.role === 'admin');
  const canWatchActiveTrick = activeTrick ? canAccessTrick(activeTrick, user) : false;
  const isCompleted = activeTrick ? completedTrickIds.has(activeTrick.id) : false;

  if (loading) {
    return (
      <div className="min-h-screen overflow-x-clip bg-transparent text-zinc-100 flex flex-col" aria-busy="true">
        <header className="sticky top-0 z-40 h-16 border-b border-zinc-800 bg-[#09090B]/55 backdrop-blur-md">
          <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
            <BrandLogo compactMobile />
            <div className="hidden md:block h-4 w-44 rounded-md bg-zinc-900 animate-pulse" />
            <div className="flex items-center gap-2.5">
              <div className="hidden sm:block h-9 w-40 rounded-lg bg-zinc-900 border border-zinc-800 animate-pulse" />
              <div className="h-9 w-28 rounded-lg bg-zinc-900 border border-zinc-800 animate-pulse" />
            </div>
          </div>
        </header>

        <div className="flex flex-1 min-w-0">
          <aside className="hidden lg:block w-80 xl:w-[340px] shrink-0 border-r border-zinc-800 bg-[#111217] p-4 space-y-3">
            <div className="h-9 w-full rounded-lg bg-zinc-900 animate-pulse" />
            <div className="h-8 w-full rounded-lg bg-zinc-900 animate-pulse" />
            <div className="pt-2 space-y-2.5">
              <div className="h-24 w-full rounded-xl bg-zinc-900/80 border border-zinc-800/80 animate-pulse" />
              <div className="h-24 w-full rounded-xl bg-zinc-900/80 border border-zinc-800/80 animate-pulse" />
              <div className="h-24 w-full rounded-xl bg-zinc-900/80 border border-zinc-800/80 animate-pulse" />
            </div>
          </aside>

          <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
            <div className="mx-auto max-w-4xl space-y-4 animate-pulse">
              <div className="aspect-video w-full rounded-2xl bg-zinc-900 border border-zinc-800" />
              <div className="h-7 w-2/3 rounded-lg bg-zinc-900" />
              <div className="h-4 w-full rounded-lg bg-zinc-900" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-zinc-100 flex flex-col">
      {/* A. Top Learning Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-800 bg-[#09090B]/55 backdrop-blur-md">
        <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open modules and tricks list"
              className="inline-flex lg:hidden items-center justify-center rounded-lg border border-zinc-800 bg-[#111217] p-2 text-zinc-200 hover:bg-zinc-800 transition-colors shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <BrandLogo compactMobile />
          </div>

          {/* Learning Progress Indicator */}
          <div className="hidden md:flex items-center gap-3 min-w-[200px] max-w-xs flex-1 justify-center">
            <div className="w-full max-w-[220px]">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-medium text-zinc-300">
                  {completedCount} / {totalTricks} Completed
                </span>
                <span className="font-mono text-emerald-400">{progressPercent}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {isLifetimeOrAdmin ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap">
                <Crown className="h-3.5 w-3.5" />
                <span>Lifetime Member</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={openCheckoutFlow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Unlock All</span>
              </button>
            )}

            {user.role === 'admin' && (
              <Link
                to="/admin"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin</span>
              </Link>
            )}

            <UserMenu compact />
          </div>
        </div>
      </header>

      {/* Mobile Compact Progress Bar */}
      <div className="border-b border-zinc-800/80 bg-[#111217] px-4 py-2.5 md:hidden">
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-zinc-300 font-medium">
            Progress: {completedCount} / {totalTricks} ({progressPercent}%)
          </span>
          {isLifetimeOrAdmin ? (
            <span className="text-[11px] font-semibold text-amber-300">Lifetime Member</span>
          ) : (
            <span className="text-[11px] font-semibold text-emerald-400">
              Free Preview ({freeTricks.length})
            </span>
          )}
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-1 min-w-0">
        {/* B. Left Sidebar */}
        <CourseSidebar
          categories={categories}
          tricks={tricks}
          activeTrickId={activeTrick?.id ?? null}
          completedTrickIds={completedTrickIds}
          user={user}
          onSelectTrick={(id) => setSelectedTrickId(id)}
          mobileOpen={mobileDrawerOpen}
          onCloseMobile={() => setMobileDrawerOpen(false)}
        />

        {/* C. Main Stage */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 pt-6 lg:pt-8 pb-24 sm:pb-24">
          <div className="mx-auto max-w-4xl">
            {!activeTrick ? (
              <div className="rounded-2xl border border-zinc-800 bg-[#111217] p-10 text-center">
                <h1 className="text-lg font-bold text-zinc-100">No math tricks available yet</h1>
                <p className="mt-2 text-sm text-zinc-400">
                  Admins can add module categories and video tricks from the Admin Dashboard.
                </p>
              </div>
            ) : !canWatchActiveTrick ? (
              /* Locked trick for non-lifetime logged-in user -> Embedded Support Gate */
              <SupportGateView
                embedded
                trickTitle={activeTrick.title}
                categoryName={activeCategory?.name}
                freeTricksCount={freeTricks.length}
                onTryFreeTrick={
                  freeTricks.length > 0
                    ? () => setSelectedTrickId(freeTricks[0].id)
                    : undefined
                }
              />
            ) : (
              <>
                {/* Protected Custom YouTube Player */}
                <ProtectedYoutubePlayer
                  key={activeTrick.id}
                  youtubeUrl={activeTrick.youtube_url}
                  title={activeTrick.title}
                />

                {/* Trick Header & Action Controls */}
                <div className="mt-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-zinc-800 pb-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span className="font-medium text-emerald-400">
                        {activeCategory?.name ?? 'Math Module'}
                      </span>
                      <span aria-hidden="true" className="text-zinc-700">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500">
                        Trick {currentIndex + 1} of {totalTricks}
                      </span>
                      {!isLifetimeOrAdmin && activeTrick.is_free && (
                        <>
                          <span aria-hidden="true" className="text-zinc-700">
                            ·
                          </span>
                          <span className="font-semibold text-emerald-300">
                            Free Preview
                          </span>
                        </>
                      )}
                    </div>

                    <h1 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-zinc-100 leading-snug">
                      {activeTrick.title}
                    </h1>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleTrickCompleted(activeTrick.id)}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isCompleted
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                    }`}
                  >
                    {isCompleted ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Completed</span>
                      </>
                    ) : (
                      <>
                        <Circle className="h-4 w-4" />
                        <span>Mark Complete</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Instant Answer Checker + Share Progress */}
                <AnswerCommentBox trick={activeTrick} />

                {/* Conversion CTA Banner for Free Preview Users */}
                {!isLifetimeOrAdmin && (
                  <div className="mt-6 rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/10 via-[#111217] to-[#111217] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-emerald-400">
                        Free Preview · Unlock Full Library
                      </p>
                      <p className="mt-1 text-sm sm:text-base font-bold text-zinc-100">
                        Enjoying the tricks? Unlock all {totalTricks}+ lessons forever →
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        Pay what you want in USD ($1 min) — instant activation plus daily new math tricks.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCheckoutFlow}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Unlock Now</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Cross-Module Navigation (Prev / Next) */}
                <nav
                  aria-label="Lesson navigation"
                  className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-zinc-800 pt-6"
                >
                  <button
                    type="button"
                    disabled={!prevTrick}
                    onClick={() => prevTrick && setSelectedTrickId(prevTrick.id)}
                    className="inline-flex items-center justify-center sm:justify-start rounded-xl border border-zinc-800 bg-[#111217] px-4 py-3 text-sm font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-800/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    ← Previous Trick
                  </button>

                  <button
                    type="button"
                    disabled={!nextTrick}
                    onClick={() => nextTrick && setSelectedTrickId(nextTrick.id)}
                    className="inline-flex items-center justify-center sm:justify-end rounded-xl border border-zinc-800 bg-[#111217] px-4 py-3 text-sm font-medium text-zinc-200 hover:border-emerald-500/40 hover:bg-zinc-800/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    Next Trick →
                  </button>
                </nav>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Floating Bottom-Left "Support Us" Button for Lifetime Members */}
      {isLifetimeOrAdmin && (
        <button
          type="button"
          onClick={openCheckoutFlow}
          data-testid="floating-support-btn"
          aria-label="Leave extra support"
          className="fixed bottom-4 left-4 sm:bottom-5 sm:left-5 z-40 inline-flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-[#111217]/95 px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm font-semibold text-emerald-300 shadow-2xl backdrop-blur-md hover:border-emerald-400 hover:bg-emerald-500/15 hover:text-emerald-200 transition-all"
        >
          <Heart className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Support Us</span>
        </button>
      )}
    </div>
  );
}
