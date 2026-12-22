// @vitest-environment jsdom
import '@angular/compiler';
import { Injector } from '@angular/core';
import { Router } from '@angular/router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { TaskService } from './task.service';
import { ToastService } from './toast.service';
import { activeBoard, catalog, clearCatalog, selectBoard } from './workspace';
import { WorkspaceTask, WorkspaceTasks } from './workspace-tasks';

vi.mock('./api', () => ({ api: vi.fn() }));
const request = vi.mocked(api);
const clearCache = vi.fn();
const showError = vi.fn();
const navigate = vi.fn();

const task = (id: string, board: string | null, status = 'todo') =>
  ({ id, board, status, version: 1, project_name: board }) as WorkspaceTask;

const figures = (done: number) => ({
  counts: { todo: 2 - done, in_progress: 0, await_feedback: 0, done },
  urgent: 0,
  next_deadline: null,
});

async function open(...tasks: WorkspaceTask[]) {
  const list = Injector.create({
    providers: [
      WorkspaceTasks,
      { provide: Router, useValue: { navigate } },
      { provide: TaskService, useValue: { clearCache } },
      { provide: ToastService, useValue: { showError } },
    ],
  }).get(WorkspaceTasks);
  request.mockResolvedValueOnce({ tasks, figures: figures(0) });
  await list.load('overview/');
  request.mockClear();
  return list;
}

beforeEach(() => {
  activeBoard.set('here');
});

afterEach(() => {
  vi.resetAllMocks();
  clearCatalog();
  selectBoard();
});

it('saves a task on its own board and keeps its place and labels', async () => {
  const list = await open(task('a', 'there'), task('b', 'here'));
  request.mockResolvedValueOnce({ id: 'a', status: 'done', version: 2 });
  request.mockResolvedValueOnce({ tasks: [], figures: figures(1) });
  await list.setDone(list.tasks()[0], true);
  expect(request).toHaveBeenNthCalledWith(
    1,
    'tasks/a/',
    'PATCH',
    { status: 'done', version: 1 },
    { board: 'there' },
  );
  expect(list.tasks()[0]).toMatchObject({ status: 'done', version: 2, project_name: 'there' });
  expect(clearCache).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(list.figures()?.counts.done).toBe(1));
});

it('drops the cached board only when the task belongs to it, including the main board', async () => {
  activeBoard.set(null);
  const list = await open(task('a', null));
  request.mockResolvedValue({ id: 'a', status: 'done', version: 2, tasks: [] });
  await list.setDone(list.tasks()[0], true);
  expect(request.mock.calls[0][3]).toEqual({ board: null });
  expect(clearCache).toHaveBeenCalledTimes(1);
});

it('loads the list again after a conflict, but not after a lost connection', async () => {
  const list = await open(task('a', 'here'));
  request.mockRejectedValueOnce(new Error('offline'));
  await list.setDone(list.tasks()[0], true);
  expect(request).toHaveBeenCalledTimes(1);
  request.mockRejectedValueOnce(Object.assign(new Error(), { status: 409 }));
  request.mockResolvedValueOnce({ tasks: [task('a', 'here', 'done')] });
  await list.setDone(list.tasks()[0], true);
  expect(list.tasks()[0].status).toBe('done');
  expect(showError).toHaveBeenCalledTimes(2);
  expect(list.saving().size).toBe(0);
});

const project = (id: string, archived = false) => ({
  id: 'p',
  name: 'P',
  archived: false,
  due_date: null,
  boards: [{ id, name: 'B', archived }],
});

it('opens a task of the selected board without a page reload', async () => {
  const list = await open(task('a', 'here'));
  request.mockResolvedValueOnce([project('here')]);
  await list.open(list.tasks()[0]);
  expect(navigate).toHaveBeenCalledWith(['/board'], { queryParams: { task: 'a' } });
});

it('stays on the page when the board of a task was archived in the meantime', async () => {
  catalog.set([project('here')]);
  const list = await open(task('a', 'here'), task('b', 'gone'));
  request.mockResolvedValue([project('here', true)]);
  await list.open(list.tasks()[0]);
  await list.open(list.tasks()[1]);
  expect(navigate).not.toHaveBeenCalled();
  expect(showError).toHaveBeenCalledTimes(2);
  expect(showError).toHaveBeenCalledWith('This task is no longer available.');
});
