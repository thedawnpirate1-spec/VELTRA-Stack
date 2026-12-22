import { inject, Injectable, signal } from '@angular/core';
import { Task } from '../models/task.model';
import { sortByDueDate } from '../utils/task.utils';
import { TaskService } from './task.service';

/** Tasks of the selected board as a list: open tasks first, sorted by date. Provide it per component. */
@Injectable()
export class BoardTasks {
  private readonly taskService = inject(TaskService);

  readonly tasks = signal<Task[]>([]);
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');

  async load(forceRefresh = false) {
    this.state.set('loading');
    try {
      this.show(await this.taskService.getTasks((fresh) => this.show(fresh), forceRefresh));
      this.state.set('ready');
    } catch {
      this.state.set('failed');
    }
  }

  private show(tasks: Task[]) {
    const sorted = sortByDueDate(tasks);
    const open = sorted.filter((task) => task.status !== 'done');
    this.tasks.set([...open, ...sorted.filter((task) => task.status === 'done')]);
  }
}
