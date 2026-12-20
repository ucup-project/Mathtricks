import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CreditCard,
  FolderKanban,
  MessageSquare,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { UserMenu } from '../components/UserMenu';
import { AdminTricksTab } from '../components/admin/AdminTricksTab';
import { AdminCategoriesTab } from '../components/admin/AdminCategoriesTab';
import { AdminTransactionsTab } from '../components/admin/AdminTransactionsTab';
import { AdminFeedbackTab } from '../components/admin/AdminFeedbackTab';
import { useApp } from '../context/AppContext';
import { computeAdminKpis, formatUsd } from '../utils/course';

type AdminTab = 'tricks' | 'categories' | 'transactions' | 'feedback';

export function AdminPage() {
  const {
    user,
    loading,
    isLocalPreview,
    categories,
    tricks,
    members,
    transactions,
    feedbacks,
    switchPreviewRole,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('tricks');

  const kpis = useMemo(
    () => computeAdminKpis(categories, tricks, members, transactions),
    [categories, tricks, members, transactions]
  );

  const newFeedbackCount = useMemo(
    () => feedbacks.filter((item) => item.status === 'new').length,
    [feedbacks]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col" aria-busy="true">
        <header className="h-16 border-b border-zinc-800 px-4 sm:px-6 flex items-center justify-between">
          <BrandLogo compactMobile />
          <div className="h-9 w-28 rounded-lg bg-zinc-900 border border-zinc-800 animate-pulse" />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-8 space-y-6 animate-pulse">
          <div className="h-8 w-72 rounded-lg bg-zinc-900" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="h-28 rounded-2xl bg-zinc-900 border border-zinc-800" />
            <div className="h-28 rounded-2xl bg-zinc-900 border border-zinc-800" />
            <div className="h-28 rounded-2xl bg-zinc-900 border border-zinc-800" />
            <div className="h-28 rounded-2xl bg-zinc-900 border border-zinc-800" />
          </div>
          <div className="h-72 rounded-2xl bg-zinc-900 border border-zinc-800" />
        </main>
      </div>
    );
  }

  // Access Gate: strictly role === 'admin'
  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
        <header className="h-16 border-b border-zinc-800 px-4 sm:px-6 flex items-center justify-between">
          <BrandLogo />
          <UserMenu compact />
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111217] p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-zinc-100">Admin Access Required</h1>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
              The Admin Dashboard can only be accessed by accounts with{' '}
              <span className="font-mono text-zinc-200">role = &apos;admin&apos;</span>.
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                to={user ? '/learn' : '/'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{user ? 'Back to Learning Workspace' : 'Back to Home'}</span>
              </Link>

              {isLocalPreview && (
                <button
                  type="button"
                  onClick={() => switchPreviewRole('admin')}
                  className="w-full rounded-xl border border-zinc-700 bg-[#09090B] px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
                >
                  Sign in as Admin (Local Preview Mode)
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Topbar */}
      <header className="sticky top-0 z-40 h-16 border-b border-zinc-800 bg-[#09090B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BrandLogo compactMobile />
            <span className="text-zinc-700 shrink-0">/</span>
            <span className="text-xs sm:text-sm font-semibold text-zinc-200 truncate">
              Admin Dashboard
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              to="/learn"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111217] px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Learning Workspace</span>
            </Link>
            <UserMenu compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
            MathTricks Overview &amp; Management
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Track member metrics, manage trick videos, module categories, USD Dodo Payments transactions, and user feedback.
          </p>
        </div>

        {/* Real-Time KPI Cards */}
        <section
          aria-label="Summary statistics"
          className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="rounded-2xl border border-zinc-800 bg-[#111217] p-5">
            <div className="flex items-center justify-between text-zinc-400">
              <span className="text-xs font-medium">Total Math Tricks</span>
              <BookOpen className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-3 text-3xl font-bold text-zinc-100 font-mono tabular-nums">
              {kpis.totalTricks}
            </p>
            <p className="mt-1.5 text-xs text-zinc-400">
              Fully unlocked with Pay-What-You-Want support
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#111217] p-5">
            <div className="flex items-center justify-between text-zinc-400">
              <span className="text-xs font-medium">Module Categories</span>
              <FolderKanban className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-3 text-3xl font-bold text-zinc-100 font-mono tabular-nums">
              {kpis.totalCategories}
            </p>
            <p className="mt-1.5 text-xs text-zinc-400">Active in the Learning Workspace</p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#111217] p-5">
            <div className="flex items-center justify-between text-zinc-400">
              <span className="text-xs font-medium">Registered Members</span>
              <Users className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-3 text-3xl font-bold text-zinc-100 font-mono tabular-nums">
              {kpis.totalMembers}
            </p>
            <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
              <span className="text-amber-400 font-medium">
                {kpis.lifetimeMembers} Lifetime Members
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-[#111217] p-5">
            <div className="flex items-center justify-between text-zinc-400">
              <span className="text-xs font-medium">Total Revenue (USD)</span>
              <Wallet className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-bold text-emerald-400 font-mono tabular-nums">
              {formatUsd(kpis.totalRevenue)}
            </p>
            <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
              From {kpis.paidTransactionsCount} paid transactions
            </p>
          </div>
        </section>

        {/* Tab Navigation */}
        <div
          role="tablist"
          aria-label="Admin management sections"
          className="mt-8 flex items-center gap-2 overflow-x-auto border-b border-zinc-800 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tricks'}
            onClick={() => setActiveTab('tricks')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'tricks'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 border border-transparent'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Math Tricks</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'categories'}
            onClick={() => setActiveTab('categories')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'categories'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 border border-transparent'
            }`}
          >
            <FolderKanban className="h-4 w-4" />
            <span>Categories</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'transactions'}
            onClick={() => setActiveTab('transactions')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'transactions'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 border border-transparent'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Transactions &amp; Members</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feedback'}
            onClick={() => setActiveTab('feedback')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'feedback'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 border border-transparent'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>
              Feedback &amp; Support{newFeedbackCount > 0 ? ` (${newFeedbackCount})` : ''}
            </span>
          </button>
        </div>

        <div className="mt-6">
          {activeTab === 'tricks' && <AdminTricksTab />}
          {activeTab === 'categories' && <AdminCategoriesTab />}
          {activeTab === 'transactions' && <AdminTransactionsTab />}
          {activeTab === 'feedback' && <AdminFeedbackTab />}
        </div>
      </main>
    </div>
  );
}
