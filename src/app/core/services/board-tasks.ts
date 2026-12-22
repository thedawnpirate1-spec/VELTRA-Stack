import { inject, Injectable, signal } from '@angular/core';
import { Task } from '../models/task.model';
import { sortByDueDate } from '../utils/task.utils';
import { TaskService } from './task.service';
import { ToastService } from './toast.service';

/** Errors after which the list on screen can no longer be trusted. */
const OUTDATED = [403, 404, 409];

/**
 * Tasks of the selected board for pages that show them as a list. Open tasks come first, sorted by
 * date. Provide it per component, so every page starts with its own loading state.
 */
@Injectable()
export class BoardTasks {
  private readonly taskService = inject(TaskService);
  private readonly toast = inject(ToastService);

  readonly tasks = signal<Task[]>([]);
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  /** Ids of tasks whose change is still on its way to the server. */
  readonly saving = signal<ReadonlySet<string>>(new Set());

  async load(forceRefresh = false) {
    this.state.set('loading');
    try {
      this.show(await this.taskService.getTasks((fresh) => this.show(fresh), forceRefresh));
      this.state.set('ready');
    } catch {
      this.state.set('failed');
    }
  }

  /** Completes or reopens a task. It keeps its place in the list, so a slip is easy to undo. */
  async setDone(task: Task, done: boolean) {
    if (this.saving().has(task.id)) return;
    this.saving.update((ids) => new Set(ids).add(task.id));
    try {
      const saved = await this.taskService.updateTask(task.id, task.version, {
        status: done ? 'done' : 'todo',
      });
      this.tasks.update((tasks) => tasks.map((item) => (item.id === saved.id ? saved : item)));
    } catch (error) {
      await this.recover((error as { status?: number }).status);
    } finally {
      this.saving.update((ids) => new Set([...ids].filter((id) => id !== task.id)));
    }
  }

  private async recover(status = 0) {
    if (!OUTDATED.includes(status)) {
      this.toast.showError('Could not save the change. Please try again.');
      return;
    }
    this.toast.showError('This task changed in the meantime. The list is up to date again.');
    await this.load(true);
  }

  private show(tasks: Task[]) {
    const sorted = sortByDueDate(tasks);
    const open = sorted.filter((task) => task.status !== 'done');
    this.tasks.set([...open, ...sorted.filter((task) => task.status === 'done')]);
  }
}
