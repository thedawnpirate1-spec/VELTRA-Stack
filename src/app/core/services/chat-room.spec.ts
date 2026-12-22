// @vitest-environment jsdom
import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatBackend, ChatMessage, ChatPage } from './chat-backend';
import { ChatRoom, pollDelay } from './chat-room';
import { DemoChats } from './demo-chats';

const message = (id: number, more: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  author: 'Mia',
  own: false,
  text: 'Text ' + id,
  created_at: new Date().toISOString(),
  ...more,
});
const page = (results: ChatMessage[], more: Partial<ChatPage> = {}): ChatPage => ({
  revision: 1,
  epoch: 0,
  can_write: true,
  results,
  previous_before: null,
  ...more,
});
const failure = (status: number) => Object.assign(new Error(), { status });

describe('ChatRoom', () => {
  const backend = {
    isShared: true,
    list: vi.fn(),
    messages: vi.fn<ChatBackend['messages']>(),
    send: vi.fn<ChatBackend['send']>(),
    remove: vi.fn<ChatBackend['remove']>(),
    markRead: vi.fn<ChatBackend['markRead']>(),
    openDirect: vi.fn(),
  };
  const onChange = vi.fn();
  let room: ChatRoom;
  const ids = () => room.rows().map(({ id }) => id);
  const settle = () => vi.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    backend.messages.mockResolvedValue(page([message(1)]));
    room = new ChatRoom('a', backend, onChange);
  });

  afterEach(() => {
    room.close();
    vi.useRealTimers();
  });

  it('loads the newest messages, then only asks for changes', async () => {
    room.open();
    await settle();
    expect(room.state()).toBe('ready');
    expect(backend.markRead).toHaveBeenCalledWith('a', 1);

    backend.messages.mockResolvedValue(page([message(2)], { revision: 3, deleted: [1] }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(backend.messages).toHaveBeenLastCalledWith('a', '?since=1');
    expect(ids()).toEqual([2]);
  });

  it('starts over when an account took its messages along', async () => {
    room.open();
    await settle();
    backend.messages
      .mockResolvedValueOnce(page([], { epoch: 1 }))
      .mockResolvedValueOnce(page([message(5)], { epoch: 1 }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(ids()).toEqual([5]);
  });

  it('stops asking when it is closed', async () => {
    room.open();
    await settle();
    room.close();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(backend.messages).toHaveBeenCalledTimes(1);
  });

  it('sends a failed message again with the same id', async () => {
    room.open();
    await settle();
    room.draft.set(' Hi ');
    backend.send.mockRejectedValueOnce(failure(503));
    await room.send();
    expect(room.draft()).toBe(' Hi ');
    expect(room.error()).toContain('Your text is still here');

    backend.send.mockResolvedValueOnce(message(2, { own: true }));
    await room.send();
    const [first, second] = backend.send.mock.calls;
    expect(first).toEqual(['a', 'Hi', expect.any(String)]);
    expect(second[2]).toBe(first[2]);
    expect(room.draft()).toBe('');
    expect(room.error()).toBe('');
    expect(ids()).toEqual([1, 2]);
  });

  it('counts a message as sent when it arrives although its answer got lost', async () => {
    room.open();
    await settle();
    room.draft.set('Hi');
    backend.send.mockRejectedValueOnce(failure(503));
    await room.send();
    const request_id = backend.send.mock.calls[0][2];
    backend.messages.mockResolvedValue(page([message(2, { own: true, request_id })]));
    await vi.advanceTimersByTimeAsync(5000);
    expect(room.draft()).toBe('');
    expect(room.error()).toBe('');
  });

  it('keeps a text that was written while the last one was on its way', async () => {
    let answer!: (row: ChatMessage) => void;
    backend.send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    room.draft.set('First');
    const sending = room.send();
    room.draft.set('Second');
    answer(message(2, { own: true }));
    await sending;
    expect(room.draft()).toBe('Second');
  });

  it('keeps the draft when the chat is gone or the partner has left', async () => {
    room.draft.set('Hi');
    backend.send.mockRejectedValueOnce(failure(409));
    await room.send();
    expect(room.canWrite()).toBe(false);
    expect(room.state()).not.toBe('gone');

    room.open();
    backend.messages.mockRejectedValue(failure(404));
    await room.poll();
    await settle();
    await vi.advanceTimersByTimeAsync(5000);
    expect(room.state()).toBe('gone');
    expect(room.rows()).toEqual([]);
    expect(room.draft()).toBe('Hi');
  });

  it('ignores earlier messages from before a deletion', async () => {
    backend.messages.mockResolvedValueOnce(page([message(9)], { revision: 4, previous_before: 9 }));
    room.open();
    await settle();
    backend.messages.mockResolvedValueOnce(page([message(3)], { revision: 2 }));
    await room.loadEarlier();
    expect(ids()).toEqual([9]);
    backend.messages.mockResolvedValueOnce(page([message(3)], { revision: 4 }));
    await room.loadEarlier();
    expect(backend.messages).toHaveBeenLastCalledWith('a', '?before=9');
    expect(ids()).toEqual([3, 9]);
  });

  it('drops messages after 90 days even while the chat stays open', async () => {
    const old = new Date(Date.now() - 90 * 86_400_000 + 3000).toISOString();
    backend.messages.mockResolvedValueOnce(page([message(1, { created_at: old }), message(2)]));
    room.open();
    await settle();
    expect(ids()).toEqual([1, 2]);
    backend.messages.mockResolvedValue(page([]));
    await vi.advanceTimersByTimeAsync(5000);
    expect(ids()).toEqual([2]);
  });

  it('asks less often in quiet chats and after failures', () => {
    expect(pollDelay(0, 0)).toBe(5000);
    expect(pollDelay(3 * 60_000, 0)).toBe(15_000);
    expect(pollDelay(11 * 60_000, 0)).toBe(60_000);
    expect(pollDelay(0, 2)).toBe(20_000);
    expect(pollDelay(0, 9)).toBe(60_000);
  });
});

describe('DemoChats', () => {
  it('keeps messages of a guest only in memory', async () => {
    const demo = new DemoChats();
    const [team, mia] = (await demo.list()).conversations;
    expect(team).toMatchObject({ kind: 'team', unread: 2 });
    await demo.send(mia.id, 'Hi Mia');
    await demo.markRead(mia.id);
    const [, changed] = (await demo.list()).conversations;
    expect(changed).toMatchObject({ unread: 0, last: { text: 'Hi Mia', own: true } });
    const fresh = await new DemoChats().messages(mia.id);
    expect(fresh.results.map(({ text }) => text)).not.toContain('Hi Mia');
  });
});
