// @vitest-environment jsdom
import '@angular/compiler';
import { Injector } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { Updates } from './updates';

vi.mock('./api', () => ({ api: vi.fn() }));
const request = vi.mocked(api);
const counts = (news: number) => ({ news, mentions: 0, chats: {} });

describe('Updates', () => {
  let updates: Updates;

  beforeEach(() => {
    vi.useFakeTimers();
    request.mockReset().mockResolvedValue(counts(1));
    updates = Injector.create({ providers: [Updates] }).get(Updates);
  });

  afterEach(() => {
    updates.stop();
    vi.useRealTimers();
  });

  it('only reports a change when the answer differs from the last one', async () => {
    updates.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(updates.counts().news).toBe(1);
    expect(updates.changes()).toBe(0);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(request).toHaveBeenCalledTimes(2);
    expect(updates.changes()).toBe(0);

    request.mockResolvedValue(counts(2));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(updates.changes()).toBe(1);
  });

  it('never asks twice at once but makes up for a request in between', async () => {
    let answer!: (value: unknown) => void;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    updates.start();
    void updates.refresh();
    void updates.refresh();
    expect(request).toHaveBeenCalledTimes(1);
    answer(counts(1));
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('ignores an answer that arrives after the logout', async () => {
    let answer!: (value: unknown) => void;
    request.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    updates.start();
    updates.stop();
    answer(counts(5));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(updates.counts().news).toBe(0);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('keeps the numbers when the connection fails', async () => {
    updates.start();
    await vi.advanceTimersByTimeAsync(0);
    request.mockRejectedValue(new Error('offline'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(updates.counts().news).toBe(1);
  });
});
