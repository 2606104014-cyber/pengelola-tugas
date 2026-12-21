import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Folder,
  Inbox,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import type { NavFilter } from '../types';

interface SidebarProps {
  activeNav: NavFilter;
  onSelectNav: (nav: NavFilter) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  categories: string[];
  categoryCounts: Record<string, number>;
  counts: Record<NavFilter, number>;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  isSigningIn: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavFilter; label: string; icon: typeof Inbox; accent?: string }[] = [
  { id: 'all', label: 'Semua Tugas', icon: Inbox },
  { id: 'today', label: 'Hari Ini', icon: Clock, accent: 'text-amber-600' },
  { id: 'upcoming', label: 'Mendatang', icon: CalendarClock },
  { id: 'overdue', label: 'Terlambat', icon: AlertCircle, accent: 'text-red-600' },
  { id: 'completed', label: 'Selesai', icon: CheckCircle2, accent: 'text-emerald-600' },
];

export function Sidebar({
  activeNav,
  onSelectNav,
  selectedCategory,
  onSelectCategory,
  categories,
  categoryCounts,
  counts,
  user,
  authReady,
  onSignIn,
  onSignOut,
  isSigningIn,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNavClick = (id: NavFilter) => {
    onSelectNav(id);
    onSelectCategory('all');
    onCloseMobile();
  };

  const handleCategoryClick = (cat: string) => {
    onSelectNav('all');
    onSelectCategory(selectedCategory === cat ? 'all' : cat);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 w-64">
      <div className="flex items-center justify-between px-6 h-16 border-b border-slate-100">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('all');
          }}
          className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          TugasKu
        </a>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Filter tugas">
        <div className="space-y-0.5">
          {NAV_ITEMS.map(({ id, label, icon: Icon, accent }) => {
            const isActive = activeNav === id && selectedCategory === 'all';
            const count = counts[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? 'bg-blue-50 text-blue-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-blue-700' : accent && count > 0 ? accent : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </span>
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    isActive
                      ? 'text-blue-700'
                      : id === 'overdue' && count > 0
                        ? 'text-red-600 font-medium'
                        : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {categories.length > 0 && (
          <div className="pt-4 border-t border-slate-100">
            <p className="px-3 mb-2 text-xs font-semibold text-slate-400">Kategori</p>
            <div className="space-y-0.5">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryClick(cat)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-slate-100 text-slate-900 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Folder
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-slate-700' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{cat}</span>
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-400 shrink-0">
                      {categoryCounts[cat] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      <div className="p-4 border-t border-slate-100">
        {!authReady ? (
          <div className="h-14 rounded-lg bg-slate-100 animate-pulse" />
        ) : user ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Foto profil'}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full object-cover shrink-0 border border-slate-200"
                />
              ) : (
                <div className="h-9 w-9 rounded-full bg-blue-100 text-blue-800 font-semibold text-sm flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {user.displayName || 'Pengguna'}
                </p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs text-slate-500 leading-relaxed">
              Tersimpan di browser ini. Masuk dengan Google agar tugas sinkron di semua perangkat.
            </p>
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignIn}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <LogIn className="h-3.5 w-3.5 text-blue-700" />
              {isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:fixed lg:inset-y-0 lg:left-0 lg:z-20">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
