import { Icon } from '../shared/icon/icon';
import { ToastService } from '../core/services/toast.service';
import {
  Component,
  computed,
  OnInit,
  Input,
  Output,
  EventEmitter,
  inject,
  ChangeDetectorRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TaskService } from '../core/services/task.service';

import { ContactService } from '../core/services/contact.service';
import { Contact } from '../core/models/contact.model';
import { Priority, Category, NewTask, TaskStatus } from '../core/models/task.model';
import { Dialog } from '../shared/dialog/dialog';
import { SelectList, SelectOption } from '../shared/select-list/select-list';
import { t, Text } from '../core/i18n/language';
import { CATEGORY_LABELS } from '../core/utils/task.utils';
import { Button } from '../shared/button/button';
import { Field, FieldControl } from '../shared/field/field';
import { SubtaskList, SubtaskListItem } from '../shared/subtask-list/subtask-list';
import { PrioritySelector } from '../shared/priority-selector/priority-selector';
import { ContactAssignDropdown } from '../shared/contact-assign-dropdown/contact-assign-dropdown';
import { getTodayIsoString, isPastDueDate, PAST_DUE_DATE_MESSAGE } from '../core/utils/date.utils';

const CATEGORIES = Object.keys(CATEGORY_LABELS) as Category[];

/** Component for creating and adding tasks. */
@Component({
  selector: 'app-add-task',
  standalone: true,
  imports: [
    Icon,
    Button,
    Field,
    FieldControl,
    NgTemplateOutlet,
    FormsModule,
    Dialog,
    SelectList,
    SubtaskList,
    PrioritySelector,
    ContactAssignDropdown,
  ],
  templateUrl: './add-task.html',
  styleUrl: './add-task.scss',
})
export class AddTask implements OnInit {
  private feedback = inject(ToastService);
  private taskService = inject(TaskService);
  protected readonly t = t;
  protected saving = false;
  private contactService = inject(ContactService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  /** Set when rendered inside a dialog overlay instead of as a routed page. */
  @Input() isDialog = false;
  /** Status the new task is created with, e.g. when opened from a specific board column. */
  @Input() initialStatus: TaskStatus = 'todo';
  @Output() close = new EventEmitter<void>();

  title = '';
  description = '';
  due_date = '';
  due_time = '';
  priority: Priority = 'medium';
  category: Category | null = null;
  readonly categoryOptions = computed<SelectOption[]>(() =>
    CATEGORIES.map((value) => ({ value, label: t(CATEGORY_LABELS[value]) })),
  );

  contacts: Contact[] = [];
  selectedContactIds: string[] = [];
  isAssignedDropdownOpen = false;

  isCategoryDropdownOpen = false;

  subtasks: { title: string; done: boolean }[] = [];

  showValidationErrors = false;
  today = '';

  touchedFields = {
    title: false,
    due_date: false,
    category: false,
  };

  /** Marks a field as touched so its validation error can be shown on blur. */
  markAsTouched(field: 'title' | 'due_date' | 'category') {
    this.touchedFields[field] = true;
  }

  /** Whether a required field should currently show a validation error. */
  isFieldInvalid(field: 'title' | 'due_date' | 'category'): boolean {
    if (field === 'title') {
      return (this.touchedFields.title || this.showValidationErrors) && !this.title.trim();
    }
    if (field === 'due_date') {
      return (this.touchedFields.due_date || this.showValidationErrors) && !!this.dueDateError;
    }
    if (field === 'category') {
      return (this.touchedFields.category || this.showValidationErrors) && !this.category;
    }
    return false;
  }

  /** Reason the due date cannot be used, or an empty string if it is fine. */
  get dueDateError(): Text | '' {
    if (!this.due_date) return 'This field is required';
    return isPastDueDate(this.due_date) ? PAST_DUE_DATE_MESSAGE : '';
  }

  /** Loads contacts, sets today's date as the due-date minimum, and applies a status query param. */
  ngOnInit() {
    this.loadContacts();
    this.today = getTodayIsoString();

    const statusParam = this.route.snapshot.queryParams['status'] as TaskStatus;
    if (statusParam && ['todo', 'in_progress', 'await_feedback', 'done'].includes(statusParam)) {
      this.initialStatus = statusParam;
    }
  }

  /** Fetches the contacts available for assignment. */
  async loadContacts() {
    try {
      this.contacts = await this.contactService.getContacts();
    } catch (error) {
      this.feedback.showError('Could not load contacts. Please try again.');
    }
  }

  /** Closes any open dropdown on backdrop click, or closes the whole dialog if none was open. */
  onBackdropClick() {
    if (this.isAssignedDropdownOpen || this.isCategoryDropdownOpen) {
      this.isAssignedDropdownOpen = false;
      this.isCategoryDropdownOpen = false;
      return;
    }
    this.close.emit();
  }

  /** Stores the chosen task category. */
  selectCategory([category]: string[]) {
    this.category = category as Category;
    this.touchedFields.category = true;
  }

  /** Maps local subtasks to the shape the shared subtask editor expects. */
  get subtaskItems(): SubtaskListItem[] {
    return this.subtasks.map((s, i) => ({ id: String(i), title: s.title }));
  }

  /** Adds a new subtask draft. */
  onAddSubtask(title: string) {
    this.subtasks.push({ title, done: false });
  }

  /** Updates the title of a subtask draft, identified by its index-based id. */
  onUpdateSubtask(event: { id: string; title: string }) {
    const subtask = this.subtasks[Number(event.id)];
    if (subtask) subtask.title = event.title;
  }

  /** Removes a subtask draft, identified by its index-based id. */
  onRemoveSubtask(id: string) {
    this.subtasks.splice(Number(id), 1);
  }

  /** Resets the task form. */
  clearForm() {
    this.title = '';
    this.description = '';
    this.due_date = '';
    this.due_time = '';
    this.priority = 'medium';
    this.category = null;
    this.selectedContactIds = [];
    this.subtasks = [];
    this.showValidationErrors = false;
    this.touchedFields = {
      title: false,
      due_date: false,
      category: false,
    };
  }

  /** Checks if the required form fields are valid. */
  isFormValid(): boolean {
    return !!this.title.trim() && !this.dueDateError && !!this.category;
  }

  /** Saves the task and all its subtasks. */
  async onSubmit() {
    this.showValidationErrors = true;
    if (this.saving || !this.isFormValid()) return;
    this.saving = true;

    try {
      const newTask = this.buildNewTaskPayload();
      await this.taskService.addTask(
        newTask,
        this.selectedContactIds,
        this.subtasks.map((sub) => sub.title),
      );
      this.showSuccessAndClose();
    } catch (error) {
      this.saving = false;
      this.cdr.markForCheck();
      this.feedback.showError('Could not save this task. Check the fields and try again.');
    }
  }

  /** Builds the NewTask payload from the current form field values. */
  private buildNewTaskPayload(): NewTask {
    return {
      title: this.title.trim(),
      description: this.description.trim() || null,
      due_date: this.due_date || null,
      due_time: (this.due_date && this.due_time) || null,
      priority: this.priority,
      category: this.category,
      status: this.initialStatus,
    };
  }

  /** Confirms the new task, then closes the dialog or goes to the board. */
  private showSuccessAndClose(): void {
    this.feedback.showSuccess('Task added to the board');
    if (this.isDialog) this.close.emit();
    else void this.router.navigate(['/board']);
  }
}
