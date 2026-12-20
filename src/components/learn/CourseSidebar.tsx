import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Lock,
  Play,
  Search,
  X,
} from 'lucide-react';
import type { Category, Profile, Trick, TrickFilterMode } from '../../types';
import { canAccessTrick, filterTricks, sortCategories } from '../../utils/course';

interface CourseSidebarProps {
  categories: Category[];
  tricks: Trick[];
  activeTrickId: string | null;
  completedTrickIds: Set<string>;
  user: Profile | null;
  onSelectTrick: (trickId: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function CourseSidebar({
  categories,
  tricks,
  activeTrickId,
  completedTrickIds,
  user,
  onSelectTrick,
  mobileOpen,
  onCloseMobile,
}: CourseSidebarProps) {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<TrickFilterMode>('all');
  const [expandedCatIds, setExpandedCatIds] = useState<Record<string, boolean>>({});

  const isLifetimeOrAdmin = Boolean(user?.is_lifetime || user?.role === 'admin');
  const filterTabs: { id: TrickFilterMode; label: string }[] = isLifetimeOrAdmin
    ? [
        { id: 'all', label: 'All' },
        { id: 'completed', label: 'Done' },
      ]
    : [
        { id: 'all', label: 'All' },
        { id: 'free', label: 'Free' },
        { id: 'completed', label: 'Done' },
      ];

  const orderedCategories = sortCategories(categories);
  const filteredTricks = filterTricks(tricks, {
    query,
    filterMode,
    completedTrickIds,
  });

  function toggleCategory(catId: string) {
    setExpandedCatIds((prev) => ({ ...prev, [catId]: !prev[catId] }));
  }

  function handleSelect(trickId: string) {
    onSelectTrick(trickId);
    onCloseMobile();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#111217]">
      {/* Search & Filter Controls */}
      <div className="border-b border-zinc-800 p-4 space-y-3 shrink-0">
        <div className="flex items-center justify-between lg:hidden">
          <span className="text-sm font-bold text-zinc-100">Modules &amp; Tricks</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close modules list"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search math tricks..."
            aria-label="Search math tricks"
            className="w-full rounded-lg border border-zinc-800 bg-[#09090B] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter tricks list"
          className={`grid gap-1 rounded-lg bg-[#09090B] p-1 border border-zinc-800/80 ${
            filterTabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {filterTabs.map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Accordions */}
      <div className="flex-1 overflow-y-auto p-3 pb-20 space-y-2">
        {filteredTricks.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-6 text-center">
            <p className="text-sm font-medium text-zinc-300">No matching tricks</p>
            <p className="mt-1 text-xs text-zinc-500">
              {filterMode === 'completed'
                ? 'You have not marked any tricks as completed yet.'
                : filterMode === 'free'
                  ? 'There are no free preview tricks available right now.'
                  : 'Try another search keyword or switch to the All filter.'}
            </p>
            {(query || filterMode !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilterMode('all');
                }}
                className="mt-3 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          orderedCategories.map((category) => {
            const catTricks = filteredTricks
              .filter((t) => t.category_id === category.id)
              .sort((a, b) => a.sort_order - b.sort_order);

            if (catTricks.length === 0) return null;

            const isOpen = query.trim().length > 0 || Boolean(expandedCatIds[category.id]);

            return (
              <div
                key={category.id}
                className="rounded-xl border border-zinc-800/80 bg-[#09090B]/60 overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleCategory(category.id)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-zinc-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <span className="block text-xs font-bold text-zinc-200 truncate">
                      {category.name}
                    </span>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {catTricks.length} {catTricks.length === 1 ? 'trick' : 'tricks'}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-zinc-500 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-zinc-300' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-zinc-800/70 p-1.5 space-y-1">
                    {catTricks.map((trick) => {
                      const isActive = trick.id === activeTrickId;
                      const isDone = completedTrickIds.has(trick.id);
                      const unlocked = canAccessTrick(trick, user);

                      return (
                        <button
                          key={trick.id}
                          type="button"
                          onClick={() => handleSelect(trick.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors ${
                            isActive
                              ? 'bg-emerald-500/12 text-zinc-100 ring-1 ring-inset ring-emerald-500/35'
                              : 'text-zinc-300 hover:bg-zinc-800/60 hover:text-zinc-100'
                          }`}
                        >
                          <span className="mt-0.5 shrink-0">
                            {isDone ? (
                              <CheckCircle2
                                aria-label="Completed"
                                className="h-4 w-4 text-emerald-400"
                              />
                            ) : !unlocked ? (
                              <Lock
                                aria-label="Locked"
                                className="h-4 w-4 text-zinc-500"
                              />
                            ) : (
                              <Play
                                aria-label="Unlocked"
                                className={`h-4 w-4 ${
                                  isActive ? 'text-emerald-400' : 'text-zinc-400 group-hover:text-zinc-200'
                                }`}
                              />
                            )}
                          </span>

                          <span className="min-w-0 flex-1">
                            <span
                              className={`block text-[13px] font-medium leading-snug ${
                                isActive ? 'text-white' : 'text-zinc-200'
                              }`}
                            >
                              {trick.title}
                            </span>
                            {(isDone || (!isLifetimeOrAdmin && trick.is_free)) && (
                              <span className="mt-1 flex items-center gap-2 text-[11px]">
                                {isDone && (
                                  <span className="font-medium text-emerald-400/90">Done</span>
                                )}
                                {!isLifetimeOrAdmin && trick.is_free && (
                                  <span className="font-semibold text-emerald-400">Free</span>
                                )}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Independent Scroll Sidebar */}
      <aside
        aria-label="Math modules and tricks list"
        className="hidden lg:block w-80 xl:w-[340px] shrink-0 border-r border-zinc-800 h-[calc(100vh-4rem)] sticky top-16"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Math modules and tricks list"
            className="relative z-10 flex w-[85vw] max-w-sm h-full border-r border-zinc-800 shadow-2xl"
          >
            <div className="w-full h-full">{sidebarContent}</div>
          </aside>
        </div>
      )}
    </>
  );
}
