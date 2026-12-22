import { Injectable, signal } from '@angular/core';
import { Text } from '../i18n/language';
import { api } from './api';
import { Project, selectBoard, selectTeam, Team } from './workspace';

export interface Mention {
  team: string;
  board: string | null;
  id: number;
  read: boolean;
  author: string;
  title: string;
  team_name: string;
  created_at: string;
}

interface InboxPage {
  unread: number;
  results: Mention[];
  next_before: number | null;
}

interface Destination {
  team: string;
  board: string | null;
  task: string;
  comment: number;
}

/** Mentions of the signed-in member, shared by the bell, the sidebar and the overview. */
@Injectable({ providedIn: 'root' })
export class Mentions {
  /** Whether the dialog with all mentions is open. */
  readonly opened = signal(false);
  /** Page shown in the dialog, which can be an older one. */
  readonly page = signal<InboxPage | null>(null);
  /** Newest mentions, independent of paging in the dialog. */
  readonly latest = signal<Mention[] | null>(null);
  readonly unread = signal(0);
  readonly error = signal<Text | ''>('');
  readonly saving = signal(false);
  readonly loading = signal(false);
  private before: number | null = null;
  private generation = 0;
  private timer?: number;
  private channel: BroadcastChannel | null = null;

  start() {
    void this.refresh();
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('join-inbox');
      this.channel.onmessage = () => void this.refresh(this.before);
    }
    this.timer = window.setInterval(() => {
      if (!document.hidden) this.refreshIfIdle();
    }, 60000);
  }

  /** Stops updates and forgets everything, so the next account never sees these mentions. */
  stop() {
    this.generation++;
    this.channel?.close();
    this.channel = null;
    window.clearInterval(this.timer);
    this.opened.set(false);
    this.page.set(null);
    this.latest.set(null);
    this.unread.set(0);
    this.error.set('');
    this.saving.set(false);
    this.loading.set(false);
    this.before = null;
  }

  refreshIfIdle() {
    if (!this.loading()) void this.refresh(this.before);
  }

  open() {
    this.page.set(null);
    this.opened.set(true);
    void this.refresh();
  }

  dismiss() {
    this.opened.set(false);
    // Drops a request that is still running, so it can neither navigate away later nor bring back an
    // older page. The overview shows the newest mentions again.
    this.generation++;
    this.saving.set(false);
    this.before = null;
    void this.refresh();
  }

  async refresh(before: number | null = null) {
    if (this.saving()) return;
    const generation = ++this.generation;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await api<InboxPage>('notifications/' + (before ? '?before=' + before : ''));
      if (generation !== this.generation) return;
      this.before = before;
      this.page.set(result);
      this.unread.set(result.unread);
      if (before === null) this.latest.set(result.results);
    } catch {
      if (generation !== this.generation) return;
      this.page.set(null);
      this.error.set('Could not load notifications. Try again.');
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  get olderPage() {
    return this.before !== null;
  }

  private async resolveWorkspace(item: Mention) {
    const teams = await api<Team[]>('teams/');
    const team = teams.find((t) => t.id === item.team);
    if (!team) throw new Error('Membership unavailable');
    const projects = item.board
      ? await api<Project[]>('projects/', 'GET', undefined, { team: team.id })
      : [];
    const project = projects.find(
      (p) => !p.archived && p.boards.some((b) => b.id === item.board && !b.archived),
    );
    const board = project?.boards.find((b) => b.id === item.board);
    if (item.board && !board) throw new Error('Board unavailable');
    return { team, project, board };
  }

  async read(item: Mention, open: boolean) {
    if (this.saving() || this.loading()) return;
    const generation = ++this.generation;
    this.saving.set(true);
    this.error.set('');
    try {
      // Resolve the workspace first. The POST still rechecks recipient and archive state.
      const workspace = open ? await this.resolveWorkspace(item) : null;
      if (generation !== this.generation) return;
      const target = await api<Destination>('notifications/' + item.id + '/read/', 'POST');
      if (generation !== this.generation) return;
      this.channel?.postMessage('refresh');
      if (workspace) {
        if (target.team !== item.team || target.board !== item.board)
          throw new Error('Destination changed');
        selectTeam(workspace.team);
        selectBoard(workspace.project, workspace.board);
        // Reload to drop the previous workspace caches and recheck the session and route guard.
        const url = new URL('board', document.baseURI);
        url.searchParams.set('task', target.task);
        url.searchParams.set('comment', String(target.comment));
        location.assign(url);
        return;
      }
    } catch {
      if (generation !== this.generation) return;
      this.page.set(null);
      this.error.set('Could not access this notification. Refresh to check your access.');
      return;
    } finally {
      if (generation === this.generation) this.saving.set(false);
    }
    await this.refresh(this.before);
  }
}
