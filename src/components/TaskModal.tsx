import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  FIELD_LIMITS,
  PRIORITY_LABELS,
  type Priority,
  type Task,
  type TaskInput,
} from '../types';
import {
  combineLocalDateTime,
  splitLocalDateTime,
  toLocalDateTimeInput,
  validateTaskInput,
} from '../utils/deadline';

interface TaskModalProps {
  open: boolean;
  editingTask: Task | null;
  existingCategories: string[];
  onClose: () => void;
  onSave: (input: TaskInput) => Promise<void>;
  saving: boolean;
}

export function TaskModal({
  open,
  editingTask,
  existingCategories,
  onClose,
  onSave,
  saving,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Kuliah');
  const [datePart, setDatePart] = useState('');
  const [timePart, setTimePart] = useState('23:59');
  const [priority, setPriority] = useState<Priority>('medium');
  const [notes, setNotes] = useState('');
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      const split = splitLocalDateTime(editingTask.deadlineAt);
      setTitle(editingTask.title);
      setCategory(editingTask.category);
      setDatePart(split.date);
      setTimePart(split.time);
      setPriority(editingTask.priority);
      setNotes(editingTask.notes);
      setCompleted(editingTask.completed);
    } else {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(23, 59, 0, 0);
      const local = toLocalDateTimeInput(tomorrow);
      setTitle('');
      setCategory('Kuliah');
      setDatePart(local.slice(0, 10));
      setTimePart(local.slice(11, 16));
      setPriority('medium');
      setNotes('');
      setCompleted(false);
    }
    setError(null);
  }, [open, editingTask]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const suggestions = Array.from(new Set([...existingCategories, ...DEFAULT_CATEGORIES]));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const input: TaskInput = {
      title: title.trim(),
      category: category.trim(),
      notes: notes.trim(),
      deadlineAt: combineLocalDateTime(datePart, timePart),
      priority,
      completed,
    };

    const validationError = validateTaskInput(input);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    try {
      await onSave(input);
      onClose();
    } catch {
      setError('Gagal menyimpan tugas. Silakan coba kembali.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 id="task-modal-title" className="text-base font-semibold text-slate-900">
            {editingTask ? 'Ubah Tugas' : 'Tambah Tugas Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-2 -mr-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="task-title" className="text-sm font-medium text-slate-800">
                Judul Tugas
              </label>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {title.length}/{FIELD_LIMITS.TITLE_MAX}
              </span>
            </div>
            <input
              id="task-title"
              type="text"
              required
              autoFocus
              maxLength={FIELD_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Laporan Akhir Pemrograman Web"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-deadline-date" className="block text-sm font-medium text-slate-800 mb-1.5">
                Tanggal Deadline
              </label>
              <input
                id="task-deadline-date"
                type="date"
                required
                value={datePart}
                onChange={(e) => setDatePart(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="task-deadline-time" className="block text-sm font-medium text-slate-800 mb-1.5">
                Jam Pengumpulan
              </label>
              <input
                id="task-deadline-time"
                type="time"
                required
                value={timePart}
                onChange={(e) => setTimePart(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-category" className="block text-sm font-medium text-slate-800 mb-1.5">
                Mata Kuliah / Kategori
              </label>
              <input
                id="task-category"
                type="text"
                required
                list="category-suggestions"
                maxLength={FIELD_LIMITS.CATEGORY_MAX}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Misal: Kuliah"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
              <datalist id="category-suggestions">
                {suggestions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800 mb-1.5">Prioritas</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(['low', 'medium', 'high'] as Priority[]).map((p) => {
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? p === 'high'
                            ? 'bg-white text-red-700 shadow-sm font-semibold'
                            : p === 'medium'
                              ? 'bg-white text-amber-700 shadow-sm font-semibold'
                              : 'bg-white text-slate-900 shadow-sm font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {PRIORITY_LABELS[p]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="task-notes" className="text-sm font-medium text-slate-800">
                Catatan / Link Pengumpulan <span className="text-slate-400 font-normal">(opsional)</span>
              </label>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {notes.length}/{FIELD_LIMITS.NOTES_MAX}
              </span>
            </div>
            <textarea
              id="task-notes"
              rows={3}
              maxLength={FIELD_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Kumpulkan format PDF ke Google Classroom atau portal kampus."
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg resize-none focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {editingTask && (
            <label className="flex items-center gap-2.5 pt-1 text-sm text-slate-700 select-none cursor-pointer">
              <input
                type="checkbox"
                checked={completed}
                onChange={(e) => setCompleted(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Tandai tugas ini sudah selesai</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editingTask ? 'Simpan Perubahan' : 'Simpan Tugas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
