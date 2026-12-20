import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Lock,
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
        { id: 'completed', label: 'Completed' },
      ]
    : [
        { id: 'all', label: 'All' },
        { id: 'free', label: 'Free' },
        { id: 'completed', label: 'Completed' },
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
    <div className="flex h-full flex-col bg-[#111217]/75 backdrop-blur-sm">
      {/* Search & filter */}
      <div className="shrink-0 space-y-3 border-b border-zinc-800 p-4">
        <div className="flex items-center justify-between lg:hidden">
          <span className="text-[15px] font-semibold text-zinc-100">Curriculum</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close modules list"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lessons"
            aria-label="Search lessons"
            className="w-full rounded-lg border border-zinc-800 bg-[#09090B] py-2 pl-9 pr-3 text-[15px] text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter lessons"
          className="flex items-center gap-5 border-b border-zinc-800"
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
                className={`-mb-px whitespace-nowrap border-b-2 pb-2 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-emerald-500 text-zinc-100'
                    : 'border-transparent text-zinc-400 hover:text-zinc-300'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Modules */}
      <div className="flex-1 overflow-y-auto pb-20">
        {filteredTricks.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-[15px] font-medium text-zinc-300">No matching lessons</p>
            <p className="mt-1 text-[13px] text-zinc-400">
              {filterMode === 'completed'
                ? 'You have not completed any lessons yet.'
                : filterMode === 'free'
                  ? 'There are no free preview lessons available right now.'
                  : 'Try another search term or switch to the All filter.'}
            </p>
            {(query || filterMode !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilterMode('all');
                }}
                className="mt-3 rounded-lg border border-zinc-700 px-3 py-1.5 text-[13px] font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          orderedCategories.map((category) => {
            const catTricks = filteredTricks
              .filter((t) => t.category_id === category.id)
              .sort((a, b) => a.sort_order - b.sort_order);

            if (catTricks.length === 0) return null;

            const allCatTricks = tricks.filter((t) => t.category_id === category.id);
            const doneInCat = allCatTricks.filter((t) => completedTrickIds.has(t.id)).length;
            const isOpen = query.trim().length > 0 || Boolean(expandedCatIds[category.id]);

            return (
              <div key={category.id} className="border-b border-zinc-800">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleCategory(category.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-zinc-800/40"
                >
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-zinc-100">
                      {category.name}
                    </span>
                    <span className="mt-0.5 block font-mono text-xs tabular-nums text-zinc-400">
                      {doneInCat} / {allCatTricks.length} complete
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-zinc-300' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <ul className="pb-2">
                    {catTricks.map((trick) => {
                      const isActive = trick.id === activeTrickId;
                      const isDone = completedTrickIds.has(trick.id);
                      const unlocked = canAccessTrick(trick, user);

                      return (
                        <li key={trick.id}>
                          <button
                            type="button"
                            onClick={() => handleSelect(trick.id)}
                            aria-current={isActive ? 'page' : undefined}
                            className={`group flex w-full items-start gap-3 border-l-2 py-2.5 pl-[14px] pr-4 text-left transition-colors ${
                              isActive
                                ? 'border-emerald-500 bg-zinc-800/50'
                                : 'border-transparent hover:bg-zinc-800/30'
                            }`}
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                              {isDone ? (
                                <Check aria-label="Completed" className="h-4 w-4 text-emerald-400" />
                              ) : !unlocked ? (
                                <Lock aria-label="Locked" className="h-3.5 w-3.5 text-zinc-600" />
                              ) : (
                                <span
                                  aria-label="Not completed"
                                  className={`h-2 w-2 rounded-full border ${
                                    isActive ? 'border-emerald-400' : 'border-zinc-600'
                                  }`}
                                />
                              )}
                            </span>

                            <span className="min-w-0 flex-1">
                              <span
                                className={`block text-sm leading-snug ${
                                  isActive
                                    ? 'font-medium text-zinc-100'
                                    : unlocked
                                      ? 'text-zinc-300 group-hover:text-zinc-100'
                                      : 'text-zinc-400'
                                }`}
                              >
                                {trick.title}
                              </span>
                              {!isLifetimeOrAdmin && trick.is_free && (
                                <span className="mt-1 block text-xs font-medium text-emerald-400">
                                  Free preview
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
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
      {/* Desktop sidebar */}
      <aside
        aria-label="Modules and lessons"
        className="sticky top-16 hidden h-[calc(100vh-4rem)] w-80 shrink-0 border-r border-zinc-800 lg:block xl:w-[340px]"
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Modules and lessons"
            className="relative z-10 flex h-full w-[85vw] max-w-sm border-r border-zinc-800 shadow-2xl"
          >
            <div className="h-full w-full">{sidebarContent}</div>
          </aside>
        </div>
      )}
    </>
  );
}
