export type Priority = 'high' | 'medium' | 'low';

export type NavFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';

export type SortOption = 'deadline-asc' | 'deadline-desc' | 'priority' | 'newest';

export type ViewMode = 'list' | 'schedule';

export interface Task {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  notes: string;
  deadlineAt: string;
  priority: Priority;
  completed: boolean;
  completedAt: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TaskInput {
  title: string;
  category: string;
  notes: string;
  deadlineAt: string;
  priority: Priority;
  completed: boolean;
}

export const FIELD_LIMITS = {
  TITLE_MIN: 1,
  TITLE_MAX: 120,
  CATEGORY_MIN: 1,
  CATEGORY_MAX: 40,
  NOTES_MAX: 500,
  DEADLINE_MIN: 16,
  DEADLINE_MAX: 32,
} as const;

export const ISO_DATETIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?)?$/;

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'Tinggi',
  medium: 'Sedang',
  low: 'Rendah',
};

export const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export const DEFAULT_CATEGORIES = [
  'Pemrograman Web',
  'Basis Data',
  'Kuliah',
  'Praktikum',
  'Kerja',
  'Pribadi',
];
