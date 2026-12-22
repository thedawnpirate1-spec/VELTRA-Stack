// @vitest-environment jsdom
import '@angular/compiler';
import { Injector } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { describeNews, News, NewsEntry } from './news';
import { ToastService } from './toast.service';
import { Updates } from './updates';

vi.mock('./api', () => ({ api: vi.fn() }));
const request = vi.mocked(api);
const entry = (id: number) => ({ id, kind: 'commented' }) as NewsEntry;
const page = (ids: number[], next_before: number | null) => ({
  results: ids.map(entry),
  next_before,
  last_event: ids[0] ?? 0,
  last_notification: 7,
});

describe('News', () => {
  let news: News;
  const announce = vi.fn();
  const showError = vi.fn();
  const ids = () => news.entries().map(({ id }) => id);

  beforeEach(() => {
    vi.clearAllMocks();
    request.mockReset();
    news = Injector.create({
      providers: [
        News,
        { provide: Updates, useValue: { announce, counts: () => ({ news: 2, mentions: 1 }) } },
        { provide: ToastService, useValue: { showError } },
      ],
    }).get(News);
    news.start(true);
  });

  it('loads all visible pages again, so entries of a left team disappear', async () => {
    request.mockResolvedValueOnce(page([4, 3], 3));
    await news.show('all');
    request.mockResolvedValueOnce(page([2, 1], null));
    await news.loadOlder();
    expect(request).toHaveBeenLastCalledWith('news/?before=3');
    expect(ids()).toEqual([4, 3, 2, 1]);
    expect(news.next()).toBeNull();

    request.mockResolvedValueOnce(page([5, 4], 4));
    request.mockResolvedValueOnce(page([1], null));
    await news.refresh();
    expect(request).toHaveBeenLastCalledWith('news/?before=4');
    expect(ids()).toEqual([5, 4, 1]);
    expect(news.next()).toBeNull();
  });

  it('stops loading more pages when the filter changes in between', async () => {
    request.mockResolvedValueOnce(page([4, 3], 3));
    await news.show('all');
    request.mockResolvedValueOnce(page([2, 1], null));
    await news.loadOlder();
    let answer!: (value: unknown) => void;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const refreshing = news.refresh();
    request.mockResolvedValueOnce({ results: [], next_before: null });
    await news.show('mentions');
    request.mockClear();
    answer(page([4, 3], 3));
    await refreshing;
    expect(request).not.toHaveBeenCalled();
    expect(news.entries()).toEqual([]);
  });

  it('confirms only entries that were loaded', async () => {
    request.mockResolvedValueOnce(page([4, 3], 3));
    await news.show('all');
    request.mockResolvedValueOnce(undefined);
    await news.markAllRead();
    expect(request).toHaveBeenLastCalledWith('news/seen/', 'POST', {
      last_event: 4,
      last_notification: 7,
    });
    expect(announce).toHaveBeenCalledOnce();
  });

  it('starts again at the first page when the list is opened', async () => {
    request.mockResolvedValueOnce(page([4, 3], 3));
    await news.show('all');
    request.mockResolvedValueOnce(page([2, 1], null));
    await news.loadOlder();
    request.mockResolvedValueOnce(page([4, 3], 3));
    await news.show('all');
    expect(ids()).toEqual([4, 3]);
    expect(news.next()).toBe(3);
  });

  it('also confirms a mention that arrived in the filtered list', async () => {
    request.mockResolvedValueOnce(page([4], null));
    await news.show('all');
    request.mockResolvedValueOnce({ results: [{ id: 11 }], next_before: null });
    await news.show('mentions');
    request.mockResolvedValueOnce(undefined);
    await news.markAllRead();
    expect(request).toHaveBeenLastCalledWith('news/seen/', 'POST', {
      last_event: 4,
      last_notification: 11,
    });
  });

  it('drops the answer of the filter that was left', async () => {
    let answer!: (value: unknown) => void;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = news.show('all');
    request.mockResolvedValueOnce({
      results: [{ id: 9, read: false, author: 'Mia' }],
      next_before: null,
    });
    await news.show('mentions');
    answer(page([4], null));
    await first;
    expect(news.entries()).toMatchObject([
      { id: 9, kind: 'mentioned', actor: 'Mia', unread: true, notification: 9 },
    ]);
  });

  it('does not mark a mention as read when its board is gone', async () => {
    request.mockResolvedValue([]);
    await news.open({ ...entry(1), kind: 'mentioned', notification: 3, team: 't', board: 'b' });
    expect(showError).toHaveBeenCalledOnce();
    expect(request.mock.calls.flat()).not.toContain('notifications/3/read/');
  });

  it('shows guests sample news without asking the server', async () => {
    news.start(false);
    await news.show('all');
    expect(news.state()).toBe('ready');
    expect(news.unread()).toBe(3);
    await news.show('mentions');
    expect(news.entries()).toHaveLength(1);
    await news.markAllRead();
    expect(news.unread()).toBe(0);
    expect(request).not.toHaveBeenCalled();
  });

  it('names the column of a moved task', () => {
    const moved = { ...entry(1), kind: 'task_moved' } as NewsEntry;
    expect(describeNews({ ...moved, status: 'done' })).toBe('finished a task');
    expect(describeNews({ ...moved, status: 'in_progress' })).toContain('In progress');
  });
});
