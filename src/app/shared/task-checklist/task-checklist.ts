import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatShortDay, t } from '../../core/i18n/language';
import { Task } from '../../core/models/task.model';
import { BoardTasks } from '../../core/services/board-tasks';
import { readOnly } from '../../core/services/workspace';
import { getTodayIsoString } from '../../core/utils/date.utils';
import { CategoryTag } from '../category-tag/category-tag';

/** Task rows that can be ticked off. The page around it provides `BoardTasks`. */
@Component({
  selector: 'app-task-checklist',
  imports: [CategoryTag, RouterLink],
  templateUrl: './task-checklist.html',
  styleUrl: './task-checklist.scss',
})
export class TaskChecklist {
  readonly tasks = input.required<Task[]>();

  protected readonly board = inject(BoardTasks);
  protected readonly readOnly = readOnly;
  protected readonly t = t;
  protected readonly formatShortDay = formatShortDay;

  protected isOverdue(task: Task): boolean {
    return task.status !== 'done' && !!task.due_date && task.due_date < getTodayIsoString();
  }

  /** Keeps the box as it is, but focusable, until the previous change has arrived. */
  protected ignoreWhileSaving(task: Task, click: Event): void {
    if (this.board.saving().has(task.id)) click.preventDefault();
  }

  protected async toggle(task: Task, checkbox: HTMLInputElement) {
    await this.board.setDone(task, checkbox.checked);
    // The browser ticks the box right away. If saving failed, show the stored state again.
    const stored = this.board.tasks().find((item) => item.id === task.id);
    checkbox.checked = stored?.status === 'done';
  }
}
