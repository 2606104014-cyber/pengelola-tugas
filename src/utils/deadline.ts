import { FIELD_LIMITS, ISO_DATETIME_REGEX, type Priority, type Task, type TaskInput } from '../types';

const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export type DeadlineKind = 'completed' | 'overdue' | 'today' | 'tomorrow' | 'soon' | 'upcoming';

export interface DeadlineInfo {
  kind: DeadlineKind;
  statusLabel: string;
  relativeLabel: string;
  formattedDate: string;
  formattedTime: string;
  msRemaining: number;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateTimeInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function splitLocalDateTime(value: string): { date: string; time: string } {
  if (!value) {
    const fallback = new Date();
    fallback.setHours(23, 59, 0, 0);
    const local = toLocalDateTimeInput(fallback);
    return { date: local.slice(0, 10), time: local.slice(11, 16) };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { date: value.slice(0, 10), time: value.slice(11, 16) || '23:59' };
  }
  const local = toLocalDateTimeInput(parsed);
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

export function combineLocalDateTime(dateStr: string, timeStr: string): string {
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '23:59';
  return `${dateStr}T${safeTime}`;
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function formatShortDate(date: Date): string {
  return `${date.getDate()} ${MONTHS_SHORT_ID[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDayDate(date: Date): string {
  return `${DAYS_ID[date.getDay()]}, ${date.getDate()} ${MONTHS_SHORT_ID[date.getMonth()]}`;
}

export function formatTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatDurationCompact(ms: number): string {
  const totalMinutes = Math.max(1, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) {
    return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`;
  }
  if (hours >= 1) {
    return minutes > 0 ? `${hours} jam ${minutes} mnt` : `${hours} jam`;
  }
  return `${minutes} menit`;
}

export function getDeadlineInfo(task: Task, now: Date): DeadlineInfo {
  const due = new Date(task.deadlineAt);
  const validDue = !Number.isNaN(due.getTime());
  const formattedDate = validDue ? formatDayDate(due) : task.deadlineAt;
  const formattedTime = validDue ? formatTime(due) : '';

  if (task.completed) {
    const doneDate = task.completedAt ? new Date(task.completedAt) : null;
    const validDone = doneDate && !Number.isNaN(doneDate.getTime());
    return {
      kind: 'completed',
      statusLabel: 'Selesai',
      relativeLabel: validDone ? `Tandai selesai ${formatShortDate(doneDate)}` : 'Sudah selesai',
      formattedDate,
      formattedTime,
      msRemaining: validDue ? due.getTime() - now.getTime() : 0,
    };
  }

  if (!validDue) {
    return {
      kind: 'upcoming',
      statusLabel: 'Terjadwal',
      relativeLabel: '-',
      formattedDate,
      formattedTime,
      msRemaining: Number.MAX_SAFE_INTEGER,
    };
  }

  const msRemaining = due.getTime() - now.getTime();
  const todayStart = startOfLocalDay(now);
  const tomorrowStart = new Date(todayStart.getTime() + 86400000);
  const dueStart = startOfLocalDay(due);
  const daysDiff = Math.round((dueStart.getTime() - todayStart.getTime()) / 86400000);

  if (msRemaining < 0) {
    return {
      kind: 'overdue',
      statusLabel: 'Terlambat',
      relativeLabel: `Lewat ${formatDurationCompact(Math.abs(msRemaining))}`,
      formattedDate,
      formattedTime,
      msRemaining,
    };
  }

  if (isSameLocalDay(due, now)) {
    return {
      kind: 'today',
      statusLabel: 'Hari ini',
      relativeLabel: `Sisa ${formatDurationCompact(msRemaining)}`,
      formattedDate,
      formattedTime,
      msRemaining,
    };
  }

  if (isSameLocalDay(due, tomorrowStart)) {
    return {
      kind: 'tomorrow',
      statusLabel: 'Besok',
      relativeLabel: `Sisa ${formatDurationCompact(msRemaining)}`,
      formattedDate,
      formattedTime,
      msRemaining,
    };
  }

  if (daysDiff <= 3) {
    return {
      kind: 'soon',
      statusLabel: 'Segera',
      relativeLabel: `Sisa ${daysDiff} hari`,
      formattedDate,
      formattedTime,
      msRemaining,
    };
  }

  return {
    kind: 'upcoming',
    statusLabel: 'Terjadwal',
    relativeLabel: `Sisa ${daysDiff} hari`,
    formattedDate,
    formattedTime,
    msRemaining,
  };
}

export function generateTaskId(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `t-${Date.now().toString(36)}-${randomPart}`;
}

export function validateTaskInput(input: TaskInput): string | null {
  const title = input.title.trim();
  const category = input.category.trim();
  const notes = input.notes.trim();
  const deadlineAt = input.deadlineAt.trim();

  if (title.length < FIELD_LIMITS.TITLE_MIN || title.length > FIELD_LIMITS.TITLE_MAX) {
    return `Judul tugas harus antara 1 hingga ${FIELD_LIMITS.TITLE_MAX} karakter.`;
  }
  if (category.length < FIELD_LIMITS.CATEGORY_MIN || category.length > FIELD_LIMITS.CATEGORY_MAX) {
    return `Kategori harus antara 1 hingga ${FIELD_LIMITS.CATEGORY_MAX} karakter.`;
  }
  if (notes.length > FIELD_LIMITS.NOTES_MAX) {
    return `Catatan maksimal ${FIELD_LIMITS.NOTES_MAX} karakter.`;
  }
  if (
    deadlineAt.length < FIELD_LIMITS.DEADLINE_MIN ||
    deadlineAt.length > FIELD_LIMITS.DEADLINE_MAX ||
    !ISO_DATETIME_REGEX.test(deadlineAt)
  ) {
    return 'Format tanggal dan jam deadline tidak valid.';
  }
  const parsed = new Date(deadlineAt);
  if (Number.isNaN(parsed.getTime())) {
    return 'Tanggal deadline tidak valid.';
  }
  const allowedPriorities: Priority[] = ['high', 'medium', 'low'];
  if (!allowedPriorities.includes(input.priority)) {
    return 'Prioritas tidak valid.';
  }
  return null;
}

export function createSampleTasks(ownerId: string): Task[] {
  const now = new Date();
  const mkDate = (dayOffset: number, hour: number, minute: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, minute, 0, 0);
    return toLocalDateTimeInput(d);
  };
  const nowMs = now.getTime();
  const completedDate = new Date(nowMs - 86400000);

  return [
    {
      id: generateTaskId(),
      ownerId,
      title: 'Kumpulkan Revisi ERD Basis Data',
      category: 'Basis Data',
      notes: 'Unggah file PDF diagram relasi tabel ke portal LMS sebelum dosen mengunci sesi.',
      deadlineAt: mkDate(-1, 23, 59),
      priority: 'high',
      completed: false,
      completedAt: '',
      createdAtMs: nowMs - 86400000 * 4,
      updatedAtMs: nowMs - 86400000 * 2,
    },
    {
      id: generateTaskId(),
      ownerId,
      title: 'Presentasi & Demo Aplikasi Pemrograman Web',
      category: 'Pemrograman Web',
      notes: 'Pastikan tautan aplikasi dapat diakses publik dan fitur deadline berjalan lancar.',
      deadlineAt: mkDate(0, 23, 59),
      priority: 'high',
      completed: false,
      completedAt: '',
      createdAtMs: nowMs - 86400000 * 3,
      updatedAtMs: nowMs - 86400000,
    },
    {
      id: generateTaskId(),
      ownerId,
      title: 'Ringkasan Bab 4 Jaringan Komputer',
      category: 'Kuliah',
      notes: 'Fokus pada konsep subnetting IPv4 dan perbandingan protokol TCP vs UDP.',
      deadlineAt: mkDate(2, 18, 0),
      priority: 'medium',
      completed: false,
      completedAt: '',
      createdAtMs: nowMs - 86400000 * 2,
      updatedAtMs: nowMs - 3600000 * 5,
    },
    {
      id: generateTaskId(),
      ownerId,
      title: 'Laporan Praktikum Instalasi Server Lokal',
      category: 'Praktikum',
      notes: 'Sudah dikonfirmasi asisten laboratorium dan diberi paraf.',
      deadlineAt: mkDate(-2, 16, 0),
      priority: 'low',
      completed: true,
      completedAt: completedDate.toISOString(),
      createdAtMs: nowMs - 86400000 * 6,
      updatedAtMs: nowMs - 86400000,
    },
  ];
}

export function groupTasksBySchedule(
  tasks: Task[],
  now: Date,
): { key: string; title: string; subtitle: string; items: Task[] }[] {
  const buckets: Record<string, { title: string; subtitle: string; items: Task[] }> = {
    overdue: {
      title: 'Terlambat',
      subtitle: 'Perlu segera dikumpulkan',
      items: [],
    },
    today: {
      title: 'Hari Ini',
      subtitle: formatDayDate(now),
      items: [],
    },
    tomorrow: {
      title: 'Besok',
      subtitle: formatDayDate(new Date(startOfLocalDay(now).getTime() + 86400000)),
      items: [],
    },
    soon: {
      title: '2–3 Hari Mendatang',
      subtitle: 'Persiapkan lebih awal',
      items: [],
    },
    upcoming: {
      title: 'Mendatang',
      subtitle: 'Deadline lebih dari 3 hari',
      items: [],
    },
    completed: {
      title: 'Selesai',
      subtitle: 'Tugas yang sudah ditandai tuntas',
      items: [],
    },
  };

  for (const task of tasks) {
    const info = getDeadlineInfo(task, now);
    buckets[info.kind].items.push(task);
  }

  const order = ['overdue', 'today', 'tomorrow', 'soon', 'upcoming', 'completed'];
  return order
    .map((key) => ({ key, ...buckets[key] }))
    .filter((group) => group.items.length > 0);
}
