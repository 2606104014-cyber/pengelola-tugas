import { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { PRIORITY_LABELS, type Task } from '../types';
import { getDeadlineInfo } from '../utils/deadline';

interface TaskRowProps {
  task: Task;
  now: Date;
  onToggleComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  busy?: boolean;
}

export function TaskRow({
  task,
  now,
  onToggleComplete,
  onEdit,
  onDelete,
  busy = false,
}: TaskRowProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const info = getDeadlineInfo(task, now);

  const statusToneClass =
    info.kind === 'completed'
      ? 'text-emerald-700'
      : info.kind === 'overdue'
        ? 'text-red-700'
        : info.kind === 'today' || info.kind === 'tomorrow'
          ? 'text-amber-700'
          : 'text-slate-600';

  const StatusIcon =
    info.kind === 'completed'
      ? CheckCircle2
      : info.kind === 'overdue'
        ? AlertCircle
        : info.kind === 'today' || info.kind === 'tomorrow'
          ? Clock
          : CalendarClock;

  const priorityClass =
    task.priority === 'high'
      ? 'text-red-700 font-medium'
      : task.priority === 'medium'
        ? 'text-amber-700 font-medium'
        : 'text-slate-500';

  return (
    <article
      className={`group flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4 transition-colors hover:bg-slate-50/80 ${
        task.completed ? 'bg-slate-50/40' : 'bg-white'
      }`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <button
          type="button"
          disabled={busy}
          onClick={() => onToggleComplete(task)}
          aria-label={
            task.completed
              ? `Batalkan tanda selesai untuk ${task.title}`
              : `Tandai ${task.title} sudah selesai`
          }
          aria-pressed={task.completed}
          className="mt-0.5 flex h-10 w-10 -m-2 items-center justify-center rounded-lg shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60"
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
              task.completed
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white border-slate-300 group-hover:border-blue-600'
            }`}
          >
            {task.completed && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3
              className={`text-[15px] leading-snug font-semibold break-words ${
                task.completed ? 'text-slate-400 line-through' : 'text-slate-900'
              }`}
            >
              {task.title}
            </h3>
          </div>

          {task.notes && (
            <p
              className={`mt-1 text-xs leading-relaxed line-clamp-2 ${
                task.completed ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {task.notes}
            </p>
          )}

          <div className="mt-1.5 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span>{task.category}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className={task.completed ? 'text-slate-400' : priorityClass}>
              Prioritas {PRIORITY_LABELS[task.priority]}
            </span>
            {task.completed && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-emerald-700 font-medium">{info.relativeLabel}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4 pl-7 sm:pl-0 shrink-0">
        <div className="text-left sm:text-right min-w-[144px]">
          <p className="font-mono text-xs tabular-nums font-medium text-slate-900">
            {info.formattedDate} · {info.formattedTime}
          </p>
          <p className={`mt-0.5 inline-flex items-center gap-1 text-xs font-medium ${statusToneClass}`}>
            <StatusIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="tabular-nums">
              {info.kind === 'completed' ? 'Selesai' : `${info.statusLabel} · ${info.relativeLabel}`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete(task);
                }}
                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors whitespace-nowrap"
              >
                Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap"
              >
                Batal
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onEdit(task)}
                aria-label={`Ubah tugas ${task.title}`}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Hapus tugas ${task.title}`}
                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
