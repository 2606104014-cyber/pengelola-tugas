import { useEffect, useMemo, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CalendarDays,
  CheckCircle2,
  CloudUpload,
  List,
  Menu,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Sidebar } from './components/Sidebar';
import { TaskModal } from './components/TaskModal';
import { TaskRow } from './components/TaskRow';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  PRIORITY_RANK,
  type NavFilter,
  type SortOption,
  type Task,
  type TaskInput,
  type ViewMode,
} from './types';
import {
  createSampleTasks,
  generateTaskId,
  getDeadlineInfo,
  groupTasksBySchedule,
} from './utils/deadline';

const LOCAL_STORAGE_KEY = 'tugasku_local_tasks_v1';
const LOCAL_SEEDED_KEY = 'tugasku_local_seeded_v1';

const NAV_TITLES: Record<NavFilter, string> = {
  all: 'Semua Tugas',
  today: 'Hari Ini',
  upcoming: 'Mendatang',
  overdue: 'Terlambat',
  completed: 'Selesai',
};

function loadLocalTasks(): Task[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Task[];
      if (Array.isArray(parsed)) return parsed;
    }
    const alreadySeeded = window.localStorage.getItem(LOCAL_SEEDED_KEY);
    if (!alreadySeeded) {
      const samples = createSampleTasks('local');
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(samples));
      window.localStorage.setItem(LOCAL_SEEDED_KEY, '1');
      return samples;
    }
  } catch {
    return [];
  }
  return [];
}

function saveLocalTasks(tasks: Task[]): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(tasks));
    window.localStorage.setItem(LOCAL_SEEDED_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}

function readTimestampMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function TaskManagerApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [cloudTasks, setCloudTasks] = useState<Task[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [localTasks, setLocalTasks] = useState<Task[]>(() => loadLocalTasks());
  const [dismissImportBanner, setDismissImportBanner] = useState(false);
  const [importingLocal, setImportingImportLocal] = useState(false);

  const [activeNav, setActiveNav] = useState<NavFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('deadline-asc');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [confirmClearCompleted, setConfirmClearCompleted] = useState(false);
  const [seedingCloud, setSeedingCloud] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setCloudTasks([]);
      setCloudLoading(false);
      return;
    }

    setCloudLoading(true);
    const colPath = `users/${uid}/tasks`;
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(200),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: Task[] = snapshot.docs.map((snap) => {
          const data = snap.data();
          return {
            id: snap.id,
            ownerId: String(data.ownerId ?? uid),
            title: String(data.title ?? ''),
            category: String(data.category ?? 'Umum'),
            notes: String(data.notes ?? ''),
            deadlineAt: String(data.deadlineAt ?? ''),
            priority:
              data.priority === 'high' || data.priority === 'medium' || data.priority === 'low'
                ? data.priority
                : 'medium',
            completed: Boolean(data.completed),
            completedAt: String(data.completedAt ?? ''),
            createdAtMs: readTimestampMs(data.createdAt),
            updatedAtMs: readTimestampMs(data.updatedAt),
          };
        });
        setCloudTasks(items);
        setCloudLoading(false);
      },
      (error) => {
        setCloudLoading(false);
        handleFirestoreError(error, OperationType.LIST, colPath);
      },
    );

    return unsubscribe;
  }, [authReady, uid]);

  const tasks = uid ? cloudTasks : localTasks;

  const updateLocal = (next: Task[]) => {
    setLocalTasks(next);
    saveLocalTasks(next);
  };

  const counts = useMemo(() => {
    let today = 0;
    let upcoming = 0;
    let overdue = 0;
    let completed = 0;
    let urgent = 0;

    for (const task of tasks) {
      const info = getDeadlineInfo(task, now);
      if (info.kind === 'completed') {
        completed++;
      } else if (info.kind === 'overdue') {
        overdue++;
      } else if (info.kind === 'today') {
        today++;
        urgent++;
      } else if (info.kind === 'tomorrow') {
        upcoming++;
        urgent++;
      } else {
        upcoming++;
        if (info.kind === 'soon') urgent++;
      }
    }

    const active = tasks.length - completed;
    const progressPct = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;

    return {
      nav: {
        all: tasks.length,
        today,
        upcoming,
        overdue,
        completed,
      } satisfies Record<NavFilter, number>,
      active,
      urgent,
      overdue,
      completed,
      progressPct,
    };
  }, [tasks, now]);

  const { categories, categoryCounts } = useMemo(() => {
    const map: Record<string, number> = {};
    for (const task of tasks) {
      const key = task.category.trim() || 'Umum';
      map[key] = (map[key] ?? 0) + 1;
    }
    const list = Object.keys(map).sort((a, b) => a.localeCompare(b, 'id'));
    return { categories: list, categoryCounts: map };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = tasks.filter((task) => {
      const info = getDeadlineInfo(task, now);
      if (activeNav === 'today' && info.kind !== 'today') return false;
      if (
        activeNav === 'upcoming' &&
        info.kind !== 'tomorrow' &&
        info.kind !== 'soon' &&
        info.kind !== 'upcoming'
      ) {
        return false;
      }
      if (activeNav === 'overdue' && info.kind !== 'overdue') return false;
      if (activeNav === 'completed' && !task.completed) return false;

      if (selectedCategory !== 'all' && task.category !== selectedCategory) return false;

      if (q) {
        const haystack = `${task.title} ${task.category} ${task.notes}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      // Keep completed tasks after active tasks in All view when sorting by deadline
      if (activeNav === 'all' && sortOption !== 'newest' && a.completed !== b.completed) {
        return a.completed ? 1 : -1;
      }

      const da = new Date(a.deadlineAt).getTime();
      const dbTime = new Date(b.deadlineAt).getTime();

      switch (sortOption) {
        case 'deadline-asc':
          return da - dbTime;
        case 'deadline-desc':
          return dbTime - da;
        case 'priority': {
          const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          return pr !== 0 ? pr : da - dbTime;
        }
        case 'newest':
          return b.createdAtMs - a.createdAtMs;
      }
    });
  }, [tasks, activeNav, selectedCategory, searchQuery, sortOption, now]);

  const scheduleGroups = useMemo(
    () => groupTasksBySchedule(filteredTasks, now),
    [filteredTasks, now],
  );

  const handleSignIn = async () => {
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setToast('Berhasil masuk dengan Google');
    } catch {
      setToast('Gagal masuk. Silakan coba lagi.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setActiveNav('all');
      setSelectedCategory('all');
      setToast('Anda telah keluar');
    } catch {
      setToast('Gagal keluar dari akun');
    }
  };

  const handleSaveTask = async (input: TaskInput) => {
    setSaving(true);
    try {
      if (editingTask) {
        const nextCompletedAt = input.completed
          ? editingTask.completedAt || new Date().toISOString()
          : '';
        if (uid) {
          const path = `users/${uid}/tasks/${editingTask.id}`;
          try {
            await updateDoc(doc(db, 'users', uid, 'tasks', editingTask.id), {
              title: input.title,
              category: input.category,
              notes: input.notes,
              deadlineAt: input.deadlineAt,
              priority: input.priority,
              completed: input.completed,
              completedAt: nextCompletedAt,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, path);
          }
        } else {
          updateLocal(
            localTasks.map((t) =>
              t.id === editingTask.id
                ? {
                    ...t,
                    ...input,
                    completedAt: nextCompletedAt,
                    updatedAtMs: Date.now(),
                  }
                : t,
            ),
          );
        }
        setToast('Perubahan tugas disimpan');
      } else {
        const id = generateTaskId();
        if (uid) {
          const path = `users/${uid}/tasks/${id}`;
          try {
            await setDoc(doc(db, 'users', uid, 'tasks', id), {
              ownerId: uid,
              title: input.title,
              category: input.category,
              notes: input.notes,
              deadlineAt: input.deadlineAt,
              priority: input.priority,
              completed: false,
              completedAt: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, path);
          }
        } else {
          const nowMs = Date.now();
          const created: Task = {
            id,
            ownerId: 'local',
            title: input.title,
            category: input.category,
            notes: input.notes,
            deadlineAt: input.deadlineAt,
            priority: input.priority,
            completed: false,
            completedAt: '',
            createdAtMs: nowMs,
            updatedAtMs: nowMs,
          };
          updateLocal([created, ...localTasks]);
        }
        setToast('Tugas baru ditambahkan');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (task: Task) => {
    const nextCompleted = !task.completed;
    const nextCompletedAt = nextCompleted ? new Date().toISOString() : '';
    setBusyTaskId(task.id);
    try {
      if (uid) {
        const path = `users/${uid}/tasks/${task.id}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'tasks', task.id), {
            completed: nextCompleted,
            completedAt: nextCompletedAt,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      } else {
        updateLocal(
          localTasks.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  completed: nextCompleted,
                  completedAt: nextCompletedAt,
                  updatedAtMs: Date.now(),
                }
              : t,
          ),
        );
      }
      setToast(nextCompleted ? 'Tugas ditandai selesai' : 'Status tugas dibuka kembali');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      if (uid) {
        const path = `users/${uid}/tasks/${task.id}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'tasks', task.id));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, path);
        }
      } else {
        updateLocal(localTasks.filter((t) => t.id !== task.id));
      }
      setToast('Tugas dihapus');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleClearCompleted = async () => {
    const completedList = tasks.filter((t) => t.completed);
    if (completedList.length === 0) return;

    setConfirmClearCompleted(false);
    if (uid) {
      const batch = writeBatch(db);
      for (const t of completedList) {
        batch.delete(doc(db, 'users', uid, 'tasks', t.id));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `users/${uid}/tasks`);
      }
    } else {
      updateLocal(localTasks.filter((t) => !t.completed));
    }
    setToast(`${completedList.length} tugas selesai dibersihkan`);
  };

  const handleSeedCloudSamples = async () => {
    if (!uid) return;
    setSeedingCloud(true);
    try {
      const samples = createSampleTasks(uid);
      const batch = writeBatch(db);
      for (const sample of samples) {
        batch.set(doc(db, 'users', uid, 'tasks', sample.id), {
          ownerId: uid,
          title: sample.title,
          category: sample.category,
          notes: sample.notes,
          deadlineAt: sample.deadlineAt,
          priority: sample.priority,
          completed: sample.completed,
          completedAt: sample.completedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setToast('Contoh tugas berhasil dimuat');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/tasks`);
    } finally {
      setSeedingCloud(false);
    }
  };

  const handleImportLocalToCloud = async () => {
    if (!uid || localTasks.length === 0) return;
    setImportingImportLocal(true);
    try {
      const batch = writeBatch(db);
      for (const item of localTasks.slice(0, 50)) {
        const id = generateTaskId();
        batch.set(doc(db, 'users', uid, 'tasks', id), {
          ownerId: uid,
          title: item.title.slice(0, 120),
          category: item.category.slice(0, 40) || 'Umum',
          notes: item.notes.slice(0, 500),
          deadlineAt: item.deadlineAt,
          priority: item.priority,
          completed: item.completed,
          completedAt: item.completed ? item.completedAt || new Date().toISOString() : '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      updateLocal([]);
      setDismissImportBanner(true);
      setToast('Tugas lokal berhasil disinkronkan ke akun Google');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/tasks`);
    } finally {
      setImportingImportLocal(false);
    }
  };

  const openNewTask = () => {
    setEditingTask(null);
    setModalOpen(true);
  };

  const openEditTask = (task: Task) => {
    setEditingTask(task);
    setModalOpen(true);
  };

  const currentHeading =
    selectedCategory !== 'all' ? selectedCategory : NAV_TITLES[activeNav];

  const showImportBanner = Boolean(uid && !cloudLoading && localTasks.length > 0 && !dismissImportBanner);

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        categories={categories}
        categoryCounts={categoryCounts}
        counts={counts.nav}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        isSigningIn={isSigningIn}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-10 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap shrink-0">
                TugasKu
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {currentHeading}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={openNewTask}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Tugas</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
          {showImportBanner && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-center gap-2.5 text-sm text-blue-900">
                <CloudUpload className="h-4 w-4 text-blue-700 shrink-0" />
                <span>
                  Ditemukan <strong className="tabular-nums">{localTasks.length}</strong> tugas lokal di browser ini. Sinkronkan ke akun Google Anda?
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={importingLocal}
                  onClick={handleImportLocalToCloud}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {importingLocal ? 'Menyinkronkan...' : 'Sinkronkan'}
                </button>
                <button
                  type="button"
                  onClick={() => setDismissImportBanner(true)}
                  className="px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Abaikan
                </button>
              </div>
            </div>
          )}

          {/* Compact Summary Strip */}
          <section
            aria-label="Ringkasan tugas"
            className="grid grid-cols-2 md:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-hidden"
          >
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-slate-500">Tugas Aktif</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {counts.active}
              </p>
            </div>
            <div className="px-5 py-4 border-l border-slate-200 md:border-l-0">
              <p className="text-xs font-medium text-slate-500">Mendekati Deadline</p>
              <p
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  counts.urgent > 0 ? 'text-amber-600' : 'text-slate-900'
                }`}
              >
                {counts.urgent}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-slate-500">Terlambat</p>
              <p
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  counts.overdue > 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {counts.overdue}
              </p>
            </div>
            <div className="px-5 py-4 border-l border-slate-200 md:border-l-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Selesai</p>
                <span className="font-mono text-xs tabular-nums text-emerald-700 font-medium">
                  {counts.progressPct}%
                </span>
              </div>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                {counts.completed}
              </p>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${counts.progressPct}%` }}
                />
              </div>
            </div>
          </section>

          {/* Search & Controls Toolbar */}
          <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, kategori, atau catatan..."
                aria-label="Cari tugas"
                className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-2">
              <div
                className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
                role="group"
                aria-label="Pilih tampilan"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'list'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  Daftar
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('schedule')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    viewMode === 'schedule'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Jadwal
                </button>
              </div>

              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                aria-label="Urutkan tugas"
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="deadline-asc">Deadline Terdekat</option>
                <option value="deadline-desc">Deadline Terjauh</option>
                <option value="priority">Prioritas Tertinggi</option>
                <option value="newest">Terbaru Dibuat</option>
              </select>

              {activeNav === 'completed' && counts.completed > 0 && (
                confirmClearCompleted ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearCompleted}
                      className="px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Ya, Bersihkan ({counts.completed})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearCompleted(false)}
                      className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg whitespace-nowrap"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearCompleted(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Bersihkan Selesai
                  </button>
                )
              )}
            </div>
          </section>

          {/* Main Task Content */}
          {cloudLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="h-5 w-5 rounded-md bg-slate-100 animate-pulse" />
                    <div className="space-y-2 flex-1 max-w-md">
                      <div className="h-4 w-3/4 rounded bg-slate-100 animate-pulse" />
                      <div className="h-3 w-1/2 rounded bg-slate-100 animate-pulse" />
                    </div>
                  </div>
                  <div className="h-4 w-32 rounded bg-slate-100 animate-pulse" />
                </div>
              ))}
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center">
              <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                {tasks.length === 0
                  ? 'Belum ada tugas tersimpan'
                  : 'Tidak ada tugas yang cocok'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
                {tasks.length === 0
                  ? 'Mulai catat tugas Anda beserta tanggal dan jam deadline pengumpulannya.'
                  : 'Ubah kata kunci pencarian atau pilih filter lain untuk melihat tugas Anda.'}
              </p>
              <div className="mt-6 flex items-center justify-center flex-wrap gap-3">
                {tasks.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={openNewTask}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      Tambah Tugas Pertama
                    </button>
                    {uid && (
                      <button
                        type="button"
                        disabled={seedingCloud}
                        onClick={handleSeedCloudSamples}
                        className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                      >
                        {seedingCloud ? 'Memuat...' : 'Muat Contoh Tugas'}
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveNav('all');
                      setSelectedCategory('all');
                    }}
                    className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Tampilkan Semua Tugas
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <section
              aria-label="Daftar tugas"
              className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden"
            >
              {filteredTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  now={now}
                  onToggleComplete={handleToggleComplete}
                  onEdit={openEditTask}
                  onDelete={handleDeleteTask}
                  busy={busyTaskId === task.id}
                />
              ))}
            </section>
          ) : (
            <section aria-label="Jadwal deadline tugas" className="space-y-6">
              {scheduleGroups.map((group) => (
                <div key={group.key} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 px-1">
                    <div className="flex items-baseline gap-2.5">
                      <h2
                        className={`text-sm font-semibold ${
                          group.key === 'overdue'
                            ? 'text-red-700'
                            : group.key === 'today'
                              ? 'text-amber-700'
                              : group.key === 'completed'
                                ? 'text-emerald-700'
                                : 'text-slate-900'
                        }`}
                      >
                        {group.title}
                      </h2>
                      <span className="text-xs text-slate-400">{group.subtitle}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-400">
                      {group.items.length} tugas
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                    {group.items.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        now={now}
                        onToggleComplete={handleToggleComplete}
                        onEdit={openEditTask}
                        onDelete={handleDeleteTask}
                        busy={busyTaskId === task.id}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )}
        </main>

        <footer className="px-4 sm:px-8 py-5 border-t border-slate-200/70 text-center text-xs text-slate-400">
          TugasKu · Pengelola Tugas &amp; Deadline
        </footer>
      </div>

      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        existingCategories={categories}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTask}
        saving={saving}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TaskManagerApp />
      <Analytics />
    </ErrorBoundary>
  );
}
