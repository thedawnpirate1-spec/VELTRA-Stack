import { IconName } from '../../shared/icon/icon';
import { Text } from '../i18n/language';
import { Category, Priority, Task, TaskStatus } from '../models/task.model';
import { getTodayIsoString } from './date.utils';

export const STATUS_LABELS: Record<TaskStatus, Text> = {
  todo: 'To do',
  in_progress: 'In progress',
  await_feedback: 'Await feedback',
  done: 'Done',
};

export const CATEGORY_LABELS: Record<Category, Text> = {
  user_story: 'User Story',
  technical_task: 'Technical Task',
};

export const PRIORITY_LABELS: Record<Priority, Text> = {
  urgent: 'Urgent',
  medium: 'Medium',
  low: 'Low',
};

/** Icon that stands for a priority on cards, in dialogs and in the selector. */
export function getPriorityIcon(priority: Priority): IconName {
  return `priority-${priority}`;
}

/** Whether title or description contain the search term. An empty term matches every task. */
export function matchesSearch(task: Task, term: string): boolean {
  const needle = term.trim().toLowerCase();
  return `${task.title}\n${task.description ?? ''}`.toLowerCase().includes(needle);
}

/** Earliest due date first, tasks without a date last. Returns a new array. */
export function sortByDueDate(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'));
}

/** Due today or earlier. */
export function isDueByToday(task: Task): boolean {
  return !!task.due_date && task.due_date <= getTodayIsoString();
}
