import { expect, it } from 'vitest';
import { Task } from '../models/task.model';
import { sortByDueDate } from './task.utils';

it('sorts by day and time, with untimed tasks at the end of their day', () => {
  const task = (id: string, due_date: string | null, due_time: string | null = null) =>
    ({ id, due_date, due_time }) as Task;
  const sorted = sortByDueDate([
    task('no date', null),
    task('any time', '2030-01-01'),
    task('next day', '2030-01-02', '08:00'),
    task('noon', '2030-01-01', '12:00'),
    task('morning', '2030-01-01', '09:30'),
  ]);
  expect(sorted.map(({ id }) => id)).toEqual([
    'morning',
    'noon',
    'any time',
    'next day',
    'no date',
  ]);
});
