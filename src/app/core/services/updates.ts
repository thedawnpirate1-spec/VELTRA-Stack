import { Injectable, signal } from '@angular/core';
import { api } from './api';

const INTERVAL = 60_000;

interface Counts {
  /** Unread news of all teams, including the mentions. */
  news: number;
  mentions: number;
  /** Unread messages by chat. Chats without unread messages are missing. */
  chats: Record<string, number>;
}

const NOTHING: Counts = { news: 0, mentions: 0, chats: {} };

/**
 * Asks once per minute whether there is anything new. The hosting starts a process per request, so
 * this one small answer decides whether the lists have to be loaded again.
 */
@Injectable({ providedIn: 'root' })
export class Updates {
  readonly counts = signal<Counts>(NOTHING);
  /** Rises when news or chats may have changed. Lists on screen load again then. */
  readonly changes = signal(0);

  private session = 0;
  private known?: string;
  private timer?: number;
  private channel?: BroadcastChannel;
  private isAsking = false;
  private askAgain = false;

  start() {
    this.stop();
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('join-inbox');
      this.channel.onmessage = () => {
        this.bump();
        void this.refresh();
      };
    }
    this.timer = window.setInterval(() => {
      if (!document.hidden) void this.refresh();
    }, INTERVAL);
    void this.refresh();
  }

  /** Forgets everything, so the next account never sees the numbers of this one. */
  stop() {
    this.session++;
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.channel?.close();
    this.channel = undefined;
    this.known = undefined;
    this.isAsking = this.askAgain = false;
    this.counts.set(NOTHING);
  }

  /** Never asks twice at the same time. A request in between is made up for afterwards. */
  async refresh() {
    if (!this.timer) return;
    if (this.isAsking) {
      this.askAgain = true;
      return;
    }
    const session = this.session;
    this.isAsking = true;
    try {
      const counts = await api<Counts>('updates/');
      if (session === this.session) this.accept(counts);
    } catch {
      // The numbers stay as they are. The next round tries again.
    }
    if (session !== this.session) return;
    this.isAsking = false;
    if (this.askAgain) {
      this.askAgain = false;
      await this.refresh();
    }
  }

  /** Tells this tab and all others that something was read, written or left. */
  announce() {
    this.channel?.postMessage('changed');
    this.bump();
    void this.refresh();
  }

  private accept(counts: Counts) {
    const answer = JSON.stringify(counts);
    const hasChanged = this.known !== undefined && this.known !== answer;
    this.known = answer;
    this.counts.set(counts);
    if (hasChanged) this.bump();
  }

  private bump() {
    this.changes.update((count) => count + 1);
  }
}
