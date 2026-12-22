import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateTime, formatDay, formatShortDay, t, Text } from '../core/i18n/language';
import { TaskStatus } from '../core/models/task.model';
import { AuthService } from '../core/services/auth-service';
import { BoardTasks } from '../core/services/board-tasks';
import { Mentions } from '../core/services/mentions';
import { readOnly } from '../core/services/workspace';
import { getInitials } from '../core/utils/contact-utils';
import { getTodayIsoString } from '../core/utils/date.utils';
import { STATUS_LABELS } from '../core/utils/task.utils';
import { Button } from '../shared/button/button';
import { Icon } from '../shared/icon/icon';
import { MoonScene } from '../shared/moon-scene/moon-scene';
import { TaskChecklist } from '../shared/task-checklist/task-checklist';

const VISIBLE_TASKS = 6;
const VISIBLE_MENTIONS = 4;
const STATUSES = Object.keys(STATUS_LABELS) as TaskStatus[];

/** Start page: greeting, key figures, next tasks of the board and the latest mentions. */
@Component({
  selector: 'app-summary',
  imports: [Button, Icon, MoonScene, RouterLink, TaskChecklist],
  providers: [BoardTasks],
  templateUrl: './summary.html',
  styleUrl: './summary.scss',
})
export class Summary implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly board = inject(BoardTasks);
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

  readonly nextTasks = computed(() => this.board.tasks().slice(0, VISIBLE_TASKS));
  readonly openTasks = computed(() => this.board.tasks().filter((task) => task.status !== 'done'));
  readonly doneCount = computed(() => this.board.tasks().length - this.openTasks().length);
  readonly urgentCount = computed(
    () => this.openTasks().filter((task) => task.priority === 'urgent').length,
  );
  /** Tasks are sorted by date, so the first one with a date is due next. */
  readonly nextDeadline = computed(() => {
    const day = this.openTasks().find((task) => task.due_date)?.due_date;
    return day ? formatShortDay(day) : '–';
  });

  readonly statusCounts = computed(() =>
    STATUSES.map((status) => ({
      label: STATUS_LABELS[status],
      count: this.board.tasks().filter((task) => task.status === status).length,
    })),
  );

  protected readonly latestMentions = computed(() =>
    this.mentions.latest()?.slice(0, VISIBLE_MENTIONS),
  );

  ngOnInit() {
    void this.board.load();
  }
}

function greetingFor(hour: number): Text {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
