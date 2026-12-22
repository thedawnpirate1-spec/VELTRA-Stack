import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDay, formatShortDay, t, Text } from '../core/i18n/language';
import { TaskStatus } from '../core/models/task.model';
import { AuthService } from '../core/services/auth-service';
import { Conversation } from '../core/services/chat-backend';
import { Chats } from '../core/services/chats';
import { News } from '../core/services/news';
import { Updates } from '../core/services/updates';
import { readOnly } from '../core/services/workspace';
import { WorkspaceTasks } from '../core/services/workspace-tasks';
import { getTodayIsoString } from '../core/utils/date.utils';
import { STATUS_LABELS } from '../core/utils/task.utils';
import { Avatar } from '../shared/avatar/avatar';
import { Button } from '../shared/button/button';
import { Icon } from '../shared/icon/icon';
import { MoonScene } from '../shared/moon-scene/moon-scene';
import { NewsList } from '../shared/news-list/news-list';
import { TaskChecklist } from '../shared/task-checklist/task-checklist';
import { UnreadCount } from '../shared/unread-count/unread-count';

const VISIBLE_OPEN = 6;
const VISIBLE_DONE = 2;
const VISIBLE_NEWS = 3;
const VISIBLE_CHATS = 4;
const STATUSES = Object.keys(STATUS_LABELS) as TaskStatus[];

/** Start page: greeting, key figures, next tasks of all projects, news and chats. */
@Component({
  selector: 'app-summary',
  imports: [Avatar, Button, Icon, MoonScene, NewsList, RouterLink, TaskChecklist, UnreadCount],
  providers: [WorkspaceTasks],
  templateUrl: './summary.html',
  styleUrl: './summary.scss',
})
export class Summary implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly list = inject(WorkspaceTasks);
  protected readonly news = inject(News);
  protected readonly chats = inject(Chats);
  private readonly updates = inject(Updates);
  protected readonly t = t;
  protected readonly readOnly = readOnly;

  protected readonly date = computed(() =>
    formatDay(getTodayIsoString(), { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  protected readonly greeting = computed(() => {
    const greeting = t(greetingFor(new Date().getHours()));
    return this.auth.member() ? `${greeting}, ${this.auth.userName()}` : greeting;
  });

  protected readonly showAll = signal(false);
  protected readonly visibleTasks = computed(() => {
    const tasks = this.list.tasks();
    if (this.showAll()) return tasks;
    const open = this.list.openAtStart();
    return [
      ...tasks.slice(0, Math.min(open, VISIBLE_OPEN)),
      ...tasks.slice(open, open + VISIBLE_DONE),
    ];
  });

  /** Counts cover all tasks of the workspace, not only those in the list. */
  protected readonly progress = computed(() => {
    const counts = this.list.figures()?.counts;
    if (!counts) return null;
    const total = STATUSES.reduce((sum, status) => sum + counts[status], 0);
    return { total, done: counts.done, open: total - counts.done };
  });
  protected readonly statuses = STATUSES;
  protected readonly statusLabels = STATUS_LABELS;

  protected nextDeadline(day: string | null): string {
    if (!day) return '–';
    return day === getTodayIsoString() ? t('Today') : formatShortDay(day);
  }

  protected readonly latestNews = computed(() => this.news.entries().slice(0, VISIBLE_NEWS));
  protected readonly latestChats = computed(() =>
    this.chats.conversations().slice(0, VISIBLE_CHATS),
  );

  constructor() {
    effect(() => {
      this.updates.changes();
      untracked(() => void this.news.show('all'));
    });
  }

  /** Last message with its author where that is not clear from the name of the chat. */
  protected previewOf({ kind, last }: Conversation): string {
    if (!last) return t('No messages yet.');
    if (last.own) return t('You: {text}', { text: last.text });
    const name = last.author.split(' ')[0];
    return kind === 'team' ? t('{name}: {text}', { name, text: last.text }) : last.text;
  }

  ngOnInit() {
    void this.list.load('overview/');
  }
}

function greetingFor(hour: number): Text {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
