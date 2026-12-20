import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, Check, Crown, Heart, Menu, ShieldCheck } from 'lucide-react';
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

  // Pick initial lesson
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
      <div className="flex min-h-screen flex-col overflow-x-clip bg-transparent text-zinc-100" aria-busy="true">
        <header className="sticky top-0 z-40 h-16 border-b border-zinc-800 bg-[#09090B]/55 backdrop-blur-md">
          <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
            <BrandLogo compactMobile />
            <div className="hidden h-3 w-44 animate-pulse rounded bg-zinc-900 md:block" />
            <div className="h-9 w-28 animate-pulse rounded-lg border border-zinc-800 bg-zinc-900" />
          </div>
        </header>

        <div className="flex min-w-0 flex-1">
          <aside className="hidden w-80 shrink-0 space-y-3 border-r border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-4 lg:block xl:w-[340px]">
            <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-900" />
            <div className="h-8 w-full animate-pulse rounded-lg bg-zinc-900" />
            <div className="space-y-2 pt-2">
              <div className="h-12 w-full animate-pulse rounded-lg bg-zinc-900/80" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-zinc-900/80" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-zinc-900/80" />
            </div>
          </aside>

          <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div className="mx-auto max-w-4xl animate-pulse space-y-4">
              <div className="aspect-video w-full rounded-xl border border-zinc-800 bg-zinc-900" />
              <div className="h-7 w-2/3 rounded bg-zinc-900" />
              <div className="h-4 w-full rounded bg-zinc-900" />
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
    <div className="flex min-h-screen flex-col overflow-x-clip bg-transparent text-zinc-100">
      {/* Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-800 bg-[#09090B]/55 backdrop-blur-md">
        <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open modules and lessons list"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-zinc-800 p-2 text-zinc-300 transition-colors hover:bg-zinc-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <BrandLogo compactMobile />
          </div>

          {/* Overall progress */}
          <div className="hidden min-w-[200px] max-w-xs flex-1 justify-center md:flex">
            <div className="w-full max-w-[240px]">
              <div className="flex items-center justify-between text-[13px] tabular-nums">
                <span className="text-zinc-400">
                  {completedCount} of {totalTricks} lessons complete
                </span>
                <span className="font-mono text-zinc-200">{progressPercent}%</span>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {isLifetimeOrAdmin ? (
              <span className="hidden items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[13px] font-medium text-amber-300 sm:inline-flex">
                <Crown className="h-3.5 w-3.5" />
                <span>Lifetime member</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={openCheckoutFlow}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-1.5 text-[13px] font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
              >
                <span>Unlock all</span>
              </button>
            )}

            {user.role === 'admin' && (
              <Link
                to="/admin"
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-800 px-3 py-1.5 text-[13px] font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 sm:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Admin</span>
              </Link>
            )}

            <UserMenu compact />
          </div>
        </div>
      </header>

      {/* Mobile progress */}
      <div className="border-b border-zinc-800 bg-[#111217]/75 backdrop-blur-sm px-4 py-2.5 md:hidden">
        <div className="flex items-center justify-between gap-2 text-[13px] tabular-nums">
          <span className="text-zinc-400">
            {completedCount} of {totalTricks} complete · {progressPercent}%
          </span>
          {isLifetimeOrAdmin ? (
            <span className="text-xs font-medium text-amber-300">Lifetime member</span>
          ) : (
            <span className="text-xs font-medium text-emerald-400">
              {freeTricks.length} free {freeTricks.length === 1 ? 'preview' : 'previews'}
            </span>
          )}
        </div>
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Workspace */}
      <div className="flex min-w-0 flex-1">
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

        <main className="min-w-0 flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pt-8">
          <div className="mx-auto max-w-4xl">
            {!activeTrick ? (
              <div className="rounded-xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-10 text-center">
                <h1 className="text-lg font-semibold text-zinc-100">No lessons available yet</h1>
                <p className="mt-2 text-[15px] text-zinc-400">
                  Admins can add modules and video lessons from the Admin Dashboard.
                </p>
              </div>
            ) : !canWatchActiveTrick ? (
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
                <ProtectedYoutubePlayer
                  key={activeTrick.id}
                  youtubeUrl={activeTrick.youtube_url}
                  title={activeTrick.title}
                />

                {/* Lesson header */}
                <div className="mt-8">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                    <span className="eyebrow">{activeCategory?.name ?? 'Math module'}</span>
                    <span aria-hidden="true" className="text-zinc-700">
                      /
                    </span>
                    <span className="font-mono tabular-nums text-zinc-400">
                      Lesson {currentIndex + 1} of {totalTricks}
                    </span>
                    {!isLifetimeOrAdmin && activeTrick.is_free && (
                      <>
                        <span aria-hidden="true" className="text-zinc-700">
                          /
                        </span>
                        <span className="font-medium text-emerald-400">Free preview</span>
                      </>
                    )}
                  </div>

                  <div className="mt-3 flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                    <h1 className="min-w-0 text-2xl font-semibold leading-tight tracking-tight text-zinc-100 sm:text-[26px]">
                      {activeTrick.title}
                    </h1>

                    <button
                      type="button"
                      onClick={() => void toggleTrickCompleted(activeTrick.id)}
                      aria-pressed={isCompleted}
                      className={`inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-[15px] font-semibold transition-colors ${
                        isCompleted
                          ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15'
                          : 'border border-zinc-700 text-zinc-100 hover:border-emerald-500/60 hover:text-emerald-300'
                      }`}
                    >
                      <Check className={`h-4 w-4 ${isCompleted ? 'text-emerald-400' : 'text-zinc-400'}`} />
                      <span>{isCompleted ? 'Completed' : 'Mark as complete'}</span>
                    </button>
                  </div>

                  {activeTrick.description?.trim() && (
                    <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-300">
                      {activeTrick.description}
                    </p>
                  )}
                </div>

                {/* Answer check */}
                <section aria-label="Check your answer" className="mt-10 border-t border-zinc-800 pt-8">
                  <AnswerCommentBox trick={activeTrick} />
                </section>

                {/* Upgrade prompt */}
                {!isLifetimeOrAdmin && (
                  <div className="mt-10 flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-5 sm:flex-row sm:items-center sm:p-6">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-zinc-100">
                        Continue with the full curriculum
                      </p>
                      <p className="mt-1 text-[15px] text-zinc-400">
                        Unlock all {totalTricks} lessons with one payment. Pay what you want from $1.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCheckoutFlow}
                      className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-5 py-2.5 text-[15px] font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
                    >
                      <span>Unlock lifetime access</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Previous / next */}
                <nav
                  aria-label="Lesson navigation"
                  className="mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-800 bg-zinc-800 sm:grid-cols-2"
                >
                  <button
                    type="button"
                    disabled={!prevTrick}
                    onClick={() => prevTrick && setSelectedTrickId(prevTrick.id)}
                    className="bg-[#111217]/75 backdrop-blur-sm p-4 text-left transition-colors hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#111217]"
                  >
                    <span className="block text-[13px] text-zinc-400">← Previous</span>
                    <span className="mt-1 block truncate text-[15px] font-medium text-zinc-200">
                      {prevTrick?.title ?? 'Start of curriculum'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!nextTrick}
                    onClick={() => nextTrick && setSelectedTrickId(nextTrick.id)}
                    className="bg-[#111217]/75 backdrop-blur-sm p-4 text-left transition-colors hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#111217] sm:text-right"
                  >
                    <span className="block text-[13px] text-zinc-400">Next →</span>
                    <span className="mt-1 block truncate text-[15px] font-medium text-zinc-200">
                      {nextTrick?.title ?? 'End of curriculum'}
                    </span>
                  </button>
                </nav>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Support button for lifetime members */}
      {isLifetimeOrAdmin && (
        <button
          type="button"
          onClick={openCheckoutFlow}
          data-testid="floating-support-btn"
          aria-label="Leave extra support"
          className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#111217]/95 px-3.5 py-2.5 text-[13px] font-medium text-zinc-200 backdrop-blur-md transition-colors hover:border-emerald-500/50 hover:text-emerald-300 sm:bottom-5 sm:left-5 sm:text-[15px]"
        >
          <Heart className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Support us</span>
        </button>
      )}
    </div>
  );
}
