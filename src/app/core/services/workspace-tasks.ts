import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Task, TaskStatus } from '../models/task.model';
import { api } from './api';
import { TaskService } from './task.service';
import { ToastService } from './toast.service';
import {
  activeBoard,
  openBoard,
  openProjects,
  Project,
  updateBoard,
  watchCatalogOwner,
} from './workspace';

/** Errors after which the list on screen can no longer be trusted. */
const OUTDATED = [403, 404, 409];

/** A task together with its place. All three are `null` on the main board of the workspace. */
export interface WorkspaceTask extends Task {
  board: string | null;
  project_name: string | null;
  board_name: string | null;
}

export interface Figures {
  counts: Record<TaskStatus, number>;
  urgent: number;
  next_deadline: string | null;
}

interface Answer {
  tasks: WorkspaceTask[];
  /** Only the overview has figures. */
  figures?: Figures;
  /** Number of matching tasks, which can be higher than the number of delivered ones. */
  total?: number;
}

/**
 * Tasks from all open boards of the workspace. `TaskService` only knows the selected board, so this
 * list stays separate from it. Provide it per component, so every page starts fresh.
 */
@Injectable()
export class WorkspaceTasks {
  private readonly router = inject(Router);
  private readonly taskService = inject(TaskService);
  private readonly toast = inject(ToastService);
  private path = '';

  readonly tasks = signal<WorkspaceTask[]>([]);
  readonly figures = signal<Figures | null>(null);
  readonly total = signal(0);
  /** Number of open tasks at the start of the list when it was loaded. Finished ones follow. */
  readonly openAtStart = signal(0);
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  /** Ids of tasks whose change is still on its way to the server. */
  readonly saving = signal<ReadonlySet<string>>(new Set());

  async load(path = this.path) {
    this.path = path;
    this.state.set('loading');
    try {
      const { tasks, figures, total } = await api<Answer>(path);
      this.tasks.set(tasks);
      this.openAtStart.set(tasks.filter((task) => task.status !== 'done').length);
      this.figures.set(figures ?? null);
      this.total.set(total ?? tasks.length);
      this.state.set('ready');
    } catch {
      this.state.set('failed');
    }
  }

  /** Completes or reopens a task. It keeps its place in the list, so a slip is easy to undo. */
  async setDone(task: WorkspaceTask, done: boolean) {
    if (this.saving().has(task.id)) return;
    this.saving.update((ids) => new Set(ids).add(task.id));
    try {
      const change = { status: done ? 'done' : 'todo', version: task.version };
      const saved = await api<Task>(`tasks/${task.id}/`, 'PATCH', change, { board: task.board });
      this.tasks.update((tasks) =>
        tasks.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)),
      );
      if (task.board === activeBoard()) this.taskService.clearCache();
      void this.refreshFigures();
    } catch (error) {
      await this.recover((error as { status?: number }).status);
    } finally {
      this.saving.update((ids) => new Set([...ids].filter((id) => id !== task.id)));
    }
  }

  /** Opens the task on its own board, which a teammate may have created just now. */
  async open(task: WorkspaceTask) {
    if (task.board === activeBoard()) {
      void this.router.navigate(['/board'], { queryParams: { task: task.id } });
      return;
    }
    if (!task.board) {
      openBoard(undefined, undefined, task.id);
      return;
    }
    if (!findPlace(task.board)) await this.reloadCatalog();
    const place = findPlace(task.board);
    if (place) openBoard(place.project, place.board, task.id);
    else this.toast.showError('This task is no longer available.');
  }

  private async reloadCatalog() {
    const isSameOwner = watchCatalogOwner();
    try {
      const projects = await api<Project[]>('projects/');
      if (isSameOwner()) updateBoard(projects);
    } catch {
      // The caller tells that the task cannot be opened.
    }
  }

  private async refreshFigures() {
    if (!this.figures()) return;
    try {
      this.figures.set((await api<Answer>(this.path)).figures ?? null);
    } catch {
      // The change itself is saved. The figures catch up with the next visit.
    }
  }

  private async recover(status = 0) {
    if (!OUTDATED.includes(status)) {
      this.toast.showError('Could not save the change. Please try again.');
      return;
    }
    this.toast.showError('This task changed in the meantime. The list is up to date again.');
    await this.load();
  }
}

function findPlace(boardId: string) {
  for (const { project, boards } of openProjects()) {
    const board = boards.find(({ id }) => id === boardId);
    if (board) return { project, board };
  }
  return null;
}
