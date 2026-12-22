import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateTime, formatDay, formatShortDay, t, Text } from '../core/i18n/language';
import { TaskStatus } from '../core/models/task.model';
import { AuthService } from '../core/services/auth-service';
import { Mentions } from '../core/services/mentions';
import { readOnly } from '../core/services/workspace';
import { WorkspaceTasks } from '../core/services/workspace-tasks';
import { getInitials } from '../core/utils/contact-utils';
import { getTodayIsoString } from '../core/utils/date.utils';
import { STATUS_LABELS } from '../core/utils/task.utils';
import { Button } from '../shared/button/button';
import { Icon } from '../shared/icon/icon';
import { MoonScene } from '../shared/moon-scene/moon-scene';
import { TaskChecklist } from '../shared/task-checklist/task-checklist';

const VISIBLE_OPEN = 6;
const VISIBLE_DONE = 2;
const VISIBLE_MENTIONS = 4;
const STATUSES = Object.keys(STATUS_LABELS) as TaskStatus[];

/** Start page: greeting, key figures, next tasks of all projects and the latest mentions. */
@Component({
  selector: 'app-summary',
  imports: [Button, Icon, MoonScene, RouterLink, TaskChecklist],
  providers: [WorkspaceTasks],
  templateUrl: './summary.html',
  styleUrl: './summary.scss',
})
export class Summary implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly list = inject(WorkspaceTasks);
  protected readonly mentions = inject(Mentions);
  protected readonly t = t;
  protected readonly formatDateTime = formatDateTime;
  protected readonly getInitials = getInitials;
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

  protected readonly latestMentions = computed(() =>
    this.mentions.latest()?.slice(0, VISIBLE_MENTIONS),
  );

  ngOnInit() {
    void this.list.load('overview/');
  }
}

function greetingFor(hour: number): Text {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
