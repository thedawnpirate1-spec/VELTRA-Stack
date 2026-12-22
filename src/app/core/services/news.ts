import { computed, inject, Injectable, signal } from '@angular/core';
import { t } from '../i18n/language';
import { Task, TaskStatus } from '../models/task.model';
import { STATUS_LABELS } from '../utils/task.utils';
import { api } from './api';
import { createDemoNews } from './demo-news';
import { ToastService } from './toast.service';
import { Updates } from './updates';
import {
  Board,
  openBoard,
  openProjects,
  Project,
  selectBoard,
  selectTeam,
  Team,
} from './workspace';

type NewsKind = 'task_created' | 'task_moved' | 'commented' | 'project_created' | 'mentioned';
export type NewsFilter = 'all' | 'mentions';

export interface NewsEntry {
  id: number;
  kind: NewsKind;
  actor: string;
  /** Name of the task or project. */
  title: string;
  status: TaskStatus | '';
  created_at: string;
  unread: boolean;
  team: string;
  team_name: string;
  project_name: string | null;
  project: string | null;
  board: string | null;
  task: string | null;
  comment: number | null;
  /** Only mentions have one. It is marked as read on its own. */
  notification: number | null;
}

interface NewsPage {
  results: NewsEntry[];
  next_before: number | null;
  last_event: number;
  last_notification: number;
}

interface MentionPage {
  results: {
    id: number;
    read: boolean;
    author: string;
    title: string;
    created_at: string;
    team: string;
    team_name: string;
    board: string | null;
  }[];
  next_before: number | null;
}

type Target = Pick<NewsEntry, 'team' | 'board' | 'task' | 'comment'>;

/** News of all teams of the member, or sample news for guests. */
@Injectable({ providedIn: 'root' })
export class News {
  private readonly updates = inject(Updates);
  private readonly toast = inject(ToastService);
  private readonly loaded = signal<NewsEntry[]>([]);
  private readonly demo = signal<NewsEntry[] | null>(null);
  private request = 0;
  private newest: Pick<NewsPage, 'last_event' | 'last_notification'> | null = null;

  readonly filter = signal<NewsFilter>('all');
  readonly next = signal<number | null>(null);
  readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly busy = signal(false);

  readonly entries = computed(() => {
    const demo = this.demo();
    if (!demo) return this.loaded();
    return demo.filter((entry) => this.filter() === 'all' || entry.kind === 'mentioned');
  });
  readonly unread = computed(() => {
    const demo = this.demo();
    return demo ? demo.filter((entry) => entry.unread).length : this.updates.counts().news;
  });
  readonly unreadMentions = computed(() => {
    const demo = this.demo();
    return demo
      ? demo.filter((entry) => entry.unread && entry.kind === 'mentioned').length
      : this.updates.counts().mentions;
  });

  start(isMember: boolean) {
    this.stop();
    if (!isMember) this.demo.set(createDemoNews());
  }

  /** Forgets everything and drops answers that are still on their way. */
  stop() {
    this.request++;
    this.newest = null;
    this.demo.set(null);
    this.loaded.set([]);
    this.next.set(null);
    this.filter.set('all');
    this.state.set('loading');
    this.busy.set(false);
  }

  /** Starts at the newest entries, so nothing from a team that was left stays in the list. */
  async show(filter: NewsFilter) {
    if (filter !== this.filter()) {
      this.filter.set(filter);
      this.loaded.set([]);
      this.next.set(null);
      this.state.set('loading');
    }
    await this.load((page) => {
      this.loaded.set(page.results);
      this.next.set(page.next_before);
    });
  }

  /** Adds new entries while somebody is reading. Older ones that are on screen stay there. */
  async refresh() {
    await this.load((page) => {
      const last = page.results.at(-1);
      const older =
        page.next_before && last ? this.loaded().filter((entry) => entry.id < last.id) : [];
      this.loaded.set([...page.results, ...older]);
      if (!older.length) this.next.set(page.next_before);
    });
  }

  async loadOlder() {
    const before = this.next();
    if (!before) return;
    await this.load((page) => {
      this.loaded.update((entries) => [
        ...entries.filter((entry) => entry.id >= before),
        ...page.results,
      ]);
      this.next.set(page.next_before);
    }, `?before=${before}`);
  }

  private async load(show: (page: Pick<NewsPage, 'results' | 'next_before'>) => void, query = '') {
    if (this.demo()) {
      this.state.set('ready');
      return;
    }
    const request = ++this.request;
    try {
      const page = await (this.filter() === 'all'
        ? this.fetchNews(query)
        : this.fetchMentions(query));
      if (request !== this.request) return;
      show(page);
      this.state.set('ready');
    } catch {
      if (request === this.request) this.state.set('failed');
    }
  }

  private async fetchNews(query: string) {
    const session = this.request;
    const page = await api<NewsPage>('news/' + query);
    if (session === this.request) this.newest = page;
    return page;
  }

  private async fetchMentions(query: string) {
    const session = this.request;
    const page = await loadMentions(query);
    const newest = page.results[0]?.id ?? 0;
    // A mention that is on screen has to be covered by "Mark all as read" as well.
    if (session === this.request && this.newest && newest > this.newest.last_notification)
      this.newest = { ...this.newest, last_notification: newest };
    return page;
  }

  /** Later entries stay unread, because only the ones known here are confirmed. */
  async markAllRead() {
    if (this.demo()) {
      this.demo.update((demo) => demo!.map((entry) => ({ ...entry, unread: false })));
      return;
    }
    if (!this.newest || this.busy()) return;
    this.busy.set(true);
    try {
      const { last_event, last_notification } = this.newest;
      await api('news/seen/', 'POST', { last_event, last_notification });
      this.updates.announce();
    } catch {
      this.toast.showError('Could not save the change. Please try again.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Opens the task or project. Another board needs a reload, which drops the data of this one. */
  async open(entry: NewsEntry) {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      if (this.demo()) await this.openDemo(entry);
      else await this.openMember(entry);
    } catch {
      this.toast.showError('This entry is no longer available.');
      await this.show(this.filter());
    } finally {
      this.busy.set(false);
    }
  }

  private async openMember(entry: NewsEntry) {
    // Find the place first, so a mention only counts as read when it can be opened.
    const { team, project, board } = await findPlace(entry);
    const target = entry.notification
      ? await api<Target>(`notifications/${entry.notification}/read/`, 'POST')
      : entry;
    if (target.team !== entry.team || target.board !== entry.board)
      throw new Error('Destination changed');
    this.updates.announce();
    selectTeam(team);
    selectBoard(project, board);
    const url = new URL(target.task || board ? 'board' : 'summary', document.baseURI);
    if (target.task) url.searchParams.set('task', target.task);
    if (target.comment) url.searchParams.set('comment', String(target.comment));
    location.assign(url);
  }

  private async openDemo(entry: NewsEntry) {
    const place = openProjects().find(({ project }) => project.name === entry.project_name);
    const board = place?.boards[0];
    if (!place || !board) throw new Error('Sample project unavailable');
    const tasks = await api<Task[]>('tasks/', 'GET', undefined, { board: board.id });
    openBoard(place.project, board, tasks.find((task) => task.title === entry.title)?.id);
  }
}

async function loadMentions(query: string): Promise<Pick<NewsPage, 'results' | 'next_before'>> {
  const page = await api<MentionPage>('notifications/' + query);
  return {
    next_before: page.next_before,
    results: page.results.map(({ author, read, ...mention }) => ({
      ...mention,
      kind: 'mentioned',
      actor: author,
      unread: !read,
      notification: mention.id,
      status: '',
      project_name: null,
      project: null,
      task: null,
      comment: null,
    })),
  };
}

async function findPlace(
  entry: NewsEntry,
): Promise<{ team: Team; project?: Project; board?: Board }> {
  const team = (await api<Team[]>('teams/')).find(({ id }) => id === entry.team);
  if (!team) throw new Error('Team unavailable');
  if (!entry.board && !entry.project) return { team };
  const projects = await api<Project[]>('projects/', 'GET', undefined, { team: team.id });
  for (const project of projects.filter(({ archived }) => !archived)) {
    const boards = project.boards.filter(({ archived }) => !archived);
    if (project.id === entry.project) return { team, project, board: boards[0] };
    const board = boards.find(({ id }) => id === entry.board);
    if (board) return { team, project, board };
  }
  throw new Error('Board unavailable');
}

/** What the person did, to be read after the name: "Mia Keller commented". */
export function describeNews({ kind, status }: NewsEntry): string {
  switch (kind) {
    case 'mentioned':
      return t('mentioned you in a comment');
    case 'commented':
      return t('commented');
    case 'task_created':
      return t('created a task');
    case 'project_created':
      return t('created a project');
    case 'task_moved':
      return status && status !== 'done'
        ? t('moved a task to {status}', { status: t(STATUS_LABELS[status]) })
        : t('finished a task');
  }
}
