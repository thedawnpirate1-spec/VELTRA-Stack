import { Component, inject, input } from '@angular/core';
import { formatDue, t } from '../../core/i18n/language';
import { readOnly } from '../../core/services/workspace';
import { WorkspaceTask, WorkspaceTasks } from '../../core/services/workspace-tasks';
import { getTodayIsoString } from '../../core/utils/date.utils';
import { ProjectTag } from '../project-tag/project-tag';

/** Task rows that can be ticked off. The page around it provides `WorkspaceTasks`. */
@Component({
  selector: 'app-task-checklist',
  imports: [ProjectTag],
  templateUrl: './task-checklist.html',
  styleUrl: './task-checklist.scss',
})
export class TaskChecklist {
  readonly tasks = input.required<WorkspaceTask[]>();

  protected readonly list = inject(WorkspaceTasks);
  protected readonly readOnly = readOnly;
  protected readonly t = t;
  protected readonly formatDue = formatDue;

  protected isOverdue(task: WorkspaceTask): boolean {
    return task.status !== 'done' && !!task.due_date && task.due_date < getTodayIsoString();
  }

  /** Keeps the box as it is, but focusable, until the previous change has arrived. */
  protected ignoreWhileSaving(task: WorkspaceTask, click: Event): void {
    if (this.list.saving().has(task.id)) click.preventDefault();
  }

  protected async toggle(task: WorkspaceTask, checkbox: HTMLInputElement) {
    await this.list.setDone(task, checkbox.checked);
    // The browser ticks the box right away. If saving failed, show the stored state again.
    const stored = this.list.tasks().find((item) => item.id === task.id);
    checkbox.checked = stored?.status === 'done';
  }
}
