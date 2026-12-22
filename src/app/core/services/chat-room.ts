import { signal } from '@angular/core';
import { Text } from '../i18n/language';
import { ChatBackend, ChatMessage, ChatPage } from './chat-backend';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const LIFETIME = 90 * 24 * 60 * MINUTE;
const MAX_LENGTH = 2000;
/** The session has ended, or the chat is gone for this person. */
const LOST = [401, 403, 404];

interface Failure {
  status?: number;
  retryAfter?: number;
}

/** Quiet chats ask less often. Every failure doubles the pause, up to one minute. */
export function pollDelay(quietFor: number, failures: number): number {
  const pace = quietFor < 2 * MINUTE ? 5 : quietFor < 10 * MINUTE ? 15 : 60;
  return Math.min(pace * 2 ** failures * SECOND, MINUTE);
}

/**
 * One chat with its history and draft. It stays in memory when another chat is opened, so the draft
 * and a message on its way are never lost. It only asks for news while it is open and visible.
 */
export class ChatRoom {
  readonly rows = signal<ChatMessage[]>([]);
  readonly state = signal<'loading' | 'ready' | 'failed' | 'gone'>('loading');
  readonly draft = signal('');
  readonly canWrite = signal(true);
  readonly isSending = signal(false);
  readonly isLoadingEarlier = signal(false);
  readonly isOffline = signal(false);
  /** Older messages exist from this id backwards. */
  readonly before = signal<number | null>(null);
  readonly error = signal<Text | ''>('');

  private isOpen = false;
  private isPolling = false;
  private revision = 0;
  private epoch = 0;
  private failures = 0;
  private lastActivity = Date.now();
  private readUpTo = 0;
  private timer?: ReturnType<typeof setTimeout>;
  /** Repeating the same text uses the same id, so the server stores it only once. */
  private pending?: { text: string; id: string };

  constructor(
    readonly id: string,
    private readonly backend: ChatBackend,
    private readonly onChange: () => void,
  ) {}

  open() {
    this.isOpen = true;
    // Somebody who left the team may have been invited again.
    if (this.state() === 'gone') this.state.set('loading');
    this.wake();
  }

  close() {
    this.isOpen = false;
    clearTimeout(this.timer);
  }

  /** Back in the tab: catch up at once and ask often again. */
  wake() {
    if (!this.isOpen || document.hidden) return;
    this.lastActivity = Date.now();
    void this.poll();
    void this.markRead();
  }

  async poll() {
    if (this.isPolling || this.state() === 'gone') return;
    this.isPolling = true;
    clearTimeout(this.timer);
    try {
      await this.catchUp();
      this.failures = 0;
    } catch (error) {
      this.failures++;
      if (!this.checkLost(error) && this.state() === 'loading') this.state.set('failed');
    }
    this.isOffline.set(this.failures > 1);
    this.isPolling = false;
    this.schedule();
  }

  private schedule() {
    clearTimeout(this.timer);
    if (!this.isOpen || document.hidden || !this.backend.isShared || this.state() === 'gone')
      return;
    const delay = pollDelay(Date.now() - this.lastActivity, this.failures);
    this.timer = setTimeout(() => {
      // Coming back to the tab asks again, see wake().
      if (!document.hidden) void this.poll();
    }, delay);
  }

  private async catchUp() {
    if (this.state() === 'ready') {
      const page = await this.backend.messages(this.id, `?since=${this.revision}`);
      if (!page.reset && page.epoch === this.epoch) {
        this.accept(page);
        return;
      }
    }
    const page = await this.backend.messages(this.id);
    this.rows.set([]);
    this.before.set(page.previous_before ?? null);
    this.accept(page);
    this.state.set('ready');
  }

  private accept(page: ChatPage) {
    this.revision = page.revision;
    this.epoch = page.epoch;
    this.canWrite.set(page.can_write);
    const rows = page.results ?? [];
    if (rows.length) this.lastActivity = Date.now();
    this.merge(rows, page.deleted);
    // The answer to an own message got lost, but the message itself has arrived.
    if (rows.some((row) => row.request_id && row.request_id === this.pending?.id))
      this.finishSending();
    void this.markRead();
  }

  private merge(added: ChatMessage[], deleted: number[] = []) {
    const rows = new Map(this.rows().map((row) => [row.id, row]));
    for (const row of added) rows.set(row.id, row);
    for (const id of deleted) rows.delete(id);
    const oldest = Date.now() - LIFETIME;
    this.rows.set(
      [...rows.values()]
        .filter((row) => Date.parse(row.created_at) > oldest)
        .sort((a, b) => a.id - b.id),
    );
  }

  async loadEarlier() {
    const before = this.before();
    if (!before || this.isLoadingEarlier()) return;
    this.isLoadingEarlier.set(true);
    this.error.set('');
    try {
      const page = await this.backend.messages(this.id, `?before=${before}`);
      // An older answer could bring back messages that were deleted in the meantime.
      const isCurrent = page.epoch === this.epoch && page.revision >= this.revision;
      if (isCurrent && before === this.before()) {
        this.merge(page.results ?? []);
        this.before.set(page.previous_before ?? null);
      }
    } catch (error) {
      if (!this.checkLost(error)) this.error.set('Could not load messages. Try again.');
    } finally {
      this.isLoadingEarlier.set(false);
    }
  }

  async send() {
    const text = this.draft().trim();
    if (!text || text.length > MAX_LENGTH || this.isSending() || !this.canWrite()) return;
    if (this.pending?.text !== text) this.pending = { text, id: crypto.randomUUID() };
    const { id } = this.pending;
    this.isSending.set(true);
    this.error.set('');
    try {
      const row = await this.backend.send(this.id, text, id);
      if (!row.deleted) this.merge([row]);
      if (this.pending?.id === id) this.finishSending();
      this.lastActivity = Date.now();
      this.schedule();
      this.onChange();
    } catch (error) {
      if (this.pending?.id === id) this.explainFailure(error as Failure);
    } finally {
      this.isSending.set(false);
    }
  }

  private finishSending() {
    if (this.draft().trim() === this.pending?.text) this.draft.set('');
    this.pending = undefined;
    this.error.set('');
  }

  private explainFailure(failure: Failure) {
    if (this.checkLost(failure)) return;
    if (failure.status === 409) this.canWrite.set(false);
    else if (failure.status === 429)
      this.error.set('Too many messages at once. Your text is still here, try again in a minute.');
    else this.error.set('Could not send the message. Your text is still here.');
  }

  async remove(message: ChatMessage) {
    this.error.set('');
    try {
      await this.backend.remove(this.id, message.id);
      this.merge([], [message.id]);
      this.onChange();
    } catch (error) {
      if ((error as Failure).status === 404) void this.poll();
      else this.error.set('Could not delete the message. Please try again.');
    }
  }

  /** Only messages of others need it. Sending moves the own reading position on the server. */
  private async markRead() {
    const newest =
      this.rows()
        .filter((row) => !row.own)
        .at(-1)?.id ?? 0;
    if (!this.isOpen || document.hidden || newest <= this.readUpTo) return;
    const previous = this.readUpTo;
    this.readUpTo = newest;
    try {
      await this.backend.markRead(this.id, newest);
      this.onChange();
    } catch {
      // The next message or visit tries again.
      if (this.readUpTo === newest) this.readUpTo = previous;
    }
  }

  private checkLost(error: unknown): boolean {
    if (!LOST.includes((error as Failure).status ?? 0)) return false;
    this.rows.set([]);
    this.error.set('');
    this.canWrite.set(false);
    this.state.set('gone');
    this.onChange();
    return true;
  }
}
