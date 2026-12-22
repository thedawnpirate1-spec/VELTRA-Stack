import { Icon } from '../shared/icon/icon';
import { readOnly } from '../core/services/workspace';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
  moveItemInArray,
  transferArrayItem,
} from '@angular/cdk/drag-drop';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '../core/services/toast.service';
import { TaskService } from '../core/services/task.service';
import { Task, TaskStatus } from '../core/models/task.model';
import { Task as TaskCard } from '../task/task';
import { t } from '../core/i18n/language';
import { matchesSearch, STATUS_LABELS } from '../core/utils/task.utils';
import { AddTask } from '../add-task/add-task';
import { EditTask } from '../edit-task/edit-task';

/** Kanban board: groups tasks into columns by status and handles drag-and-drop reordering. */
@Component({
  selector: 'app-board',
  imports: [Icon, CdkDrag, CdkDropList, CdkDropListGroup, FormsModule, TaskCard, EditTask, AddTask],
  templateUrl: './board.html',
  styleUrl: './board.scss',
})
export class Board implements OnInit {
  readonly readOnly = readOnly;
  private taskService = inject(TaskService);
  private toast = inject(ToastService);
  savingOrder = false;
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private changeDetectorRef = inject(ChangeDetectorRef);

  searchTerm = '';
  showAddTaskDialog = false;
  addTaskStatus: TaskStatus = 'todo';
  commentId: number | null = null;
  selectedTaskId: string | null = null;
  /** Task the user asked for last. Slower answers for earlier requests are ignored. */
  private requestedTaskId: string | null = null;
  isDragging = false;

  protected readonly t = t;
  protected readonly matchesSearch = matchesSearch;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statuses = Object.keys(STATUS_LABELS) as TaskStatus[];
  columns = this.groupByStatus([]);

  ngOnInit() {
    if (!this.route.snapshot.queryParamMap.get('task')) void this.loadTasks();
    // The search can ask for a task while the board is already open.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const task = params.get('task');
      if (!task) return;
      const comment = Number(params.get('comment'));
      this.commentId = Number.isSafeInteger(comment) && comment > 0 ? comment : null;
      this.requestedTaskId = task;
      void this.loadTasks(task);
    });
  }

  /** Loads all tasks and re-groups the columns whenever a background revalidation refreshes them. */
  async loadTasks(destination: string | null = null) {
    try {
      const tasks = await this.taskService.getTasks((freshTasks) => {
        this.columns = this.groupByStatus(freshTasks);
        this.changeDetectorRef.detectChanges();
      }, !!destination);
      this.columns = this.groupByStatus(tasks);
      if (destination && destination === this.requestedTaskId) {
        void this.router.navigate([], {
          relativeTo: this.route,
          replaceUrl: true,
          queryParams: {},
        });
        const task = tasks.find((item) => item.id === destination);
        if (task) this.selectedTaskId = task.id;
        else this.toast.showError('This task is no longer available.');
      }
      this.changeDetectorRef.detectChanges();
    } catch (e) {
      this.toast.showError('Could not load tasks. Please reload the board.');
    }
  }

  /** Splits the given tasks into one array per column. */
  private groupByStatus(tasks: Task[]): Record<TaskStatus, Task[]> {
    const inColumn = (status: TaskStatus) => tasks.filter((task) => task.status === status);
    return {
      todo: inColumn('todo'),
      in_progress: inColumn('in_progress'),
      await_feedback: inColumn('await_feedback'),
      done: inColumn('done'),
    };
  }

  /** Handles a task being dropped on a column: updates local arrays, then persists the new order. */
  async onTaskDropped(event: CdkDragDrop<Task[]>, newStatus: TaskStatus) {
    if (this.savingOrder || this.isNoOpReorder(event)) return;
    const previous = Object.values(this.columns)
      .flat()
      .map((task) => ({ ...task }));
    this.savingOrder = true;

    this.applyDropToArrays(event, newStatus);
    const updates = this.buildPositionUpdates(event, newStatus);
    try {
      await this.taskService.updateTaskPositions(updates);
    } catch (error) {
      this.taskService.clearCache();
      this.columns = this.groupByStatus(previous);
      this.toast.showError(
        (error as { status?: number }).status === 409
          ? 'The board changed. Reloading the latest order.'
          : 'Could not confirm the new task order.',
      );
      await this.loadTasks();
    } finally {
      this.savingOrder = false;
      this.changeDetectorRef.markForCheck();
    }
  }

  /** Whether the drop is a same-column drag that didn't actually change position. */
  private isNoOpReorder(event: CdkDragDrop<Task[]>): boolean {
    return (
      event.previousContainer === event.container && event.previousIndex === event.currentIndex
    );
  }

  /** Reorders within, or transfers between, the column arrays to match the drop. */
  private applyDropToArrays(event: CdkDragDrop<Task[]>, newStatus: TaskStatus) {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
      return;
    }
    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
    event.container.data[event.currentIndex].status = newStatus;
  }

  /** Builds the position/status updates for the destination column, and the source column if changed. */
  private buildPositionUpdates(event: CdkDragDrop<Task[]>, newStatus: TaskStatus) {
    const updates = event.container.data.map((task, index) => ({
      id: task.id,
      version: task.version,
      status: newStatus,
      position: index,
    }));

    if (event.previousContainer !== event.container && event.previousContainer.data.length > 0) {
      updates.push(...this.buildSourceColumnUpdates(event.previousContainer.data));
    }

    return updates;
  }

  /** Builds position updates for tasks left behind in the source column after a transfer. */
  private buildSourceColumnUpdates(tasks: Task[]) {
    const prevStatus = tasks[0].status;
    return tasks.map((task, index) => ({
      id: task.id,
      version: task.version,
      status: prevStatus,
      position: index,
    }));
  }

  /** The click that ends a drag comes right after this event and must not open the task. */
  onDragEnded() {
    setTimeout(() => (this.isDragging = false));
  }

  /**
   * Opens the task dialog, unless the click came from a finished drag.
   */
  openTaskDialog(task: Task) {
    if (this.isDragging) return;
    this.commentId = null;
    this.requestedTaskId = null;
    this.selectedTaskId = task.id;
    this.changeDetectorRef.detectChanges();
  }

  /** Closes the task detail dialog. */
  closeTaskDialog() {
    this.commentId = null;
    this.selectedTaskId = null;
    this.changeDetectorRef.detectChanges();
  }

  /** Whether any task in the list matches the current search term. */
  hasVisibleTasks(tasks: Task[]): boolean {
    return tasks.some((task) => matchesSearch(task, this.searchTerm));
  }

  /** Whether the viewport is narrow enough to use the mobile layout. */
  get isMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= 812;
  }

  /** Opens "add task" for the given column: a dedicated page on mobile, a dialog on desktop. */
  openAddTaskDialog(status: TaskStatus = 'todo') {
    if (this.isMobile) {
      this.router.navigate(['/add-task'], { queryParams: { status } });
    } else {
      this.addTaskStatus = status;
      this.showAddTaskDialog = true;
    }
  }

  /** Closes the add-task dialog and reloads the board to show the new task. */
  closeAddTaskDialog() {
    this.showAddTaskDialog = false;
    this.loadTasks();
  }
}
