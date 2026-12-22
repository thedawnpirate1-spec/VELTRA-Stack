// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NewTask, Task } from '../models/task.model';
import { TaskService } from './task.service';

const task = (status: string, version: number) =>
  ({ id: 'one', title: 'One', status, version, position: 0 }) as Task;
const answerWith = (body: unknown) => new Response(JSON.stringify(body));
const request = vi.fn<typeof fetch>();

/** Lets the test decide when the server answers the next request. */
function holdNextRequest() {
  let answer = (_response: Response) => {};
  request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  return (body: unknown) => answer(answerWith(body));
}

beforeEach(() => vi.stubGlobal('fetch', request));
afterEach(() => {
  request.mockReset();
  vi.unstubAllGlobals();
});

it('reads again when a task was saved while a forced reload was on its way', async () => {
  const service = new TaskService();
  const answerReload = holdNextRequest();
  const reload = service.getTasks(undefined, true);

  request.mockResolvedValueOnce(answerWith(task('done', 2)));
  await service.updateTask('one', 1, { status: 'done' });
  request.mockResolvedValueOnce(answerWith([task('done', 2)]));
  answerReload([task('todo', 1)]);

  expect((await reload)[0]).toMatchObject({ status: 'done', version: 2 });
});

it('does not keep tasks that arrive after the cache was cleared', async () => {
  const service = new TaskService();
  const answerPreviousAccount = holdNextRequest();
  const previousAccount = service.getTasks();
  service.clearCache();
  answerPreviousAccount([task('todo', 1)]);
  await previousAccount;

  request.mockResolvedValueOnce(answerWith([]));
  expect(await service.getTasks()).toEqual([]);
});

it('keeps a task created before the cache was cleared out of the next account', async () => {
  const service = new TaskService();
  const answerPreviousAccount = holdNextRequest();
  const created = service.addTask({ title: 'One' } as NewTask);
  service.clearCache();
  request.mockResolvedValueOnce(answerWith([]));
  await service.getTasks();

  answerPreviousAccount(task('todo', 1));
  await created;
  expect(await service.getTasks()).toEqual([]);
});

it('gives up instead of showing outdated tasks when they keep changing', async () => {
  const service = new TaskService();
  request.mockImplementation(async (_url, options) => {
    if (options?.method !== 'GET') return answerWith(task('done', 2));
    await service.updateTask('one', 1, {});
    return answerWith([task('done', 2)]);
  });
  await expect(service.getTasks()).rejects.toThrow('kept changing');
  const reads = request.mock.calls.filter(([, options]) => options?.method === 'GET');
  expect(reads).toHaveLength(3);
});
