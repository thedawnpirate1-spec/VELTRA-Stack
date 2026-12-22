import { Icon } from '../shared/icon/icon';
import { ToastService } from '../core/services/toast.service';
import {
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  OnInit,
  OnDestroy,
  inject,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { Task as TaskModel } from '../core/models/task.model';
import { Subtask } from '../core/models/subtask.model';
import { Contact } from '../core/models/contact.model';
import { SubtaskService } from '../core/services/subtask.service';
import { TaskService } from '../core/services/task.service';
import { formatShortDay, t } from '../core/i18n/language';
import { getPriorityIcon, PRIORITY_LABELS } from '../core/utils/task.utils';
import { AvatarRow } from '../shared/avatar/avatar-row';
import { CategoryTag } from '../shared/category-tag/category-tag';

/** Board card for a single task: shows its category, progress, and assigned contacts. */
@Component({
  selector: 'app-task',
  imports: [AvatarRow, CategoryTag, Icon],
  templateUrl: './task.html',
  styleUrl: './task.scss',
})
export class Task implements OnChanges, OnInit, OnDestroy {
  private feedback = inject(ToastService);
  private subtaskService = inject(SubtaskService);
  private taskService = inject(TaskService);
  private changeDetectorRef = inject(ChangeDetectorRef);
  private subtaskSub?: Subscription;

  protected readonly t = t;
  protected readonly formatShortDay = formatShortDay;
  protected readonly getPriorityIcon = getPriorityIcon;
  protected readonly priorityLabels = PRIORITY_LABELS;

  @Input({ required: true }) task!: TaskModel;

  subtasks: Subtask[] = [];
  assignedContacts: Contact[] = [];

  /** Subscribes to subtask changes so this card's progress stays in sync with edits elsewhere. */
  ngOnInit() {
    this.subtaskSub = this.subtaskService.subtasksChanged.subscribe((taskId) => {
      if (this.task && taskId === this.task.id) {
        this.loadSubtasks();
      }
    });
  }

  ngOnDestroy() {
    this.subtaskSub?.unsubscribe();
  }

  /** Reloads subtasks and assigned contacts whenever the bound task input changes. */
  ngOnChanges() {
    this.loadSubtasks();
    this.loadAssignedContacts();
  }

  /** Fetches this task's subtasks and refreshes the view. */
  private async loadSubtasks() {
    if (!this.task) return;
    try {
      this.subtasks = await this.subtaskService.getSubtasks(this.task.id);
      this.changeDetectorRef.detectChanges();
    } catch (e) {
      this.feedback.showError('Could not load subtasks. Please try again.');
    }
  }

  /** Fetches this task's assigned contacts and refreshes the view. */
  private async loadAssignedContacts() {
    if (!this.task) return;
    try {
      this.assignedContacts = await this.taskService.getAssignedContacts(this.task.id);
      this.changeDetectorRef.detectChanges();
    } catch (e) {
      this.feedback.showError('Could not load assigned contacts. Please try again.');
    }
  }

  /**
   * Returns the number of completed subtasks.
   */
  get completedSubtaskCount(): number {
    return this.subtasks.filter((subtask) => subtask.done).length;
  }
}
