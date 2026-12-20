import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, Crown, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getInitials } from '../utils/course';

interface UserMenuProps {
  compact?: boolean;
}

export function UserMenu({ compact = false }: UserMenuProps) {
  const { user, loading, isLocalPreview, openAuthModal, signOut, switchPreviewRole } = useApp();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  if (loading) {
    return (
      <div
        aria-hidden="true"
        className="h-9 w-24 rounded-lg border border-zinc-800 bg-[#111217] animate-pulse shrink-0"
      />
    );
  }

  if (!user) {
    return (
      <div className="relative flex items-center gap-1.5 sm:gap-2" ref={menuRef}>
        <button
          type="button"
          onClick={() => openAuthModal('/learn')}
          className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-lg border border-zinc-700 bg-[#111217] ${
            compact ? 'px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm' : 'px-3.5 py-2 text-sm'
          } font-medium text-zinc-100 hover:border-emerald-500/50 hover:bg-zinc-800/80 transition-colors whitespace-nowrap shrink-0`}
        >
          <UserIcon className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{compact ? 'Sign In' : 'Sign In / Up'}</span>
        </button>

        {isLocalPreview && (
          <>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label="Preview account role switcher"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111217] px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium text-zinc-400 hover:text-zinc-100 hover:border-zinc-700 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Role</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {open && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-zinc-800 bg-[#111217] p-2 shadow-2xl z-50"
              >
                <p className="px-2.5 py-1.5 text-xs font-medium text-zinc-400">
                  Local Preview — Choose Role
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    switchPreviewRole('free');
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-800/80 transition-colors"
                >
                  <span>Free User</span>
                  <span className="text-xs text-zinc-400">Gate</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    switchPreviewRole('lifetime');
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm text-amber-300 hover:bg-zinc-800/80 transition-colors"
                >
                  <span>Lifetime Member</span>
                  <span className="text-xs text-amber-400/80">All Tricks</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    switchPreviewRole('admin');
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm text-emerald-300 hover:bg-zinc-800/80 transition-colors"
                >
                  <span>Admin</span>
                  <span className="text-xs text-emerald-400/80">/admin</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  const statusLabel =
    user.role === 'admin'
      ? 'Admin'
      : user.is_lifetime
        ? 'Lifetime Member'
        : 'Free Account';

  const statusColor =
    user.role === 'admin'
      ? 'text-emerald-400'
      : user.is_lifetime
        ? 'text-amber-400'
        : 'text-zinc-400';

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account menu for ${user.full_name}`}
        className="inline-flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#111217] px-2.5 py-1.5 hover:border-zinc-700 hover:bg-zinc-800/70 transition-colors shrink-0"
      >
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={user.full_name}
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-full object-cover border border-zinc-700"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
            {getInitials(user.full_name)}
          </span>
        )}
        <span className="hidden sm:flex flex-col items-start text-left leading-tight max-w-[130px]">
          <span className="text-xs font-semibold text-zinc-100 truncate w-full">
            {user.full_name}
          </span>
          <span className={`text-[11px] font-medium ${statusColor}`}>{statusLabel}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-zinc-800 bg-[#111217] p-2 shadow-2xl z-50"
        >
          <div className="px-3 py-2.5 border-b border-zinc-800/80">
            <p className="text-sm font-semibold text-zinc-100 truncate">{user.full_name}</p>
            <p className="text-xs text-zinc-400 truncate mt-0.5">{user.email}</p>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-medium">
              {user.role === 'admin' ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              ) : user.is_lifetime ? (
                <Crown className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <UserIcon className="w-3.5 h-3.5 text-zinc-400" />
              )}
              <span className={statusColor}>{statusLabel}</span>
            </div>
          </div>

          {user.role === 'admin' && (
            <div className="py-1.5">
              <Link
                to="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex w-full items-center rounded-lg px-3 py-2 text-sm font-medium text-emerald-300 hover:bg-emerald-500/10 transition-colors"
              >
                <span>Admin Dashboard</span>
              </Link>
            </div>
          )}

          {isLocalPreview && (
            <div className="border-t border-zinc-800/80 py-2 px-1">
              <p className="px-2 pb-1.5 text-[11px] font-medium text-zinc-500">
                Switch Role (Local Preview)
              </p>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    switchPreviewRole('free');
                    setOpen(false);
                  }}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    user.role === 'user' && !user.is_lifetime
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
                  }`}
                >
                  Free
                </button>
                <button
                  type="button"
                  onClick={() => {
                    switchPreviewRole('lifetime');
                    setOpen(false);
                  }}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    user.role === 'user' && user.is_lifetime
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
                  }`}
                >
                  Lifetime
                </button>
                <button
                  type="button"
                  onClick={() => {
                    switchPreviewRole('admin');
                    setOpen(false);
                  }}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    user.role === 'admin'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'
                  }`}
                >
                  Admin
                </button>
              </div>
            </div>
          )}

          <div className="border-t border-zinc-800/80 pt-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpen(false);
                await signOut();
                navigate('/');
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800/80 hover:text-white transition-colors"
            >
              <LogOut className="w-4 h-4 text-zinc-400" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
