import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDay, t } from '../core/i18n/language';
import { BoardTasks } from '../core/services/board-tasks';
import { getTodayIsoString } from '../core/utils/date.utils';
import { isDueByToday } from '../core/utils/task.utils';
import { Button } from '../shared/button/button';
import { TaskChecklist } from '../shared/task-checklist/task-checklist';

/** Tasks of the selected board that are due today or overdue. */
@Component({
  selector: 'app-today',
  imports: [Button, RouterLink, TaskChecklist],
  providers: [BoardTasks],
  templateUrl: './today.html',
  styleUrl: './today.scss',
})
export class Today implements OnInit {
  protected readonly board = inject(BoardTasks);
  protected readonly t = t;
  /** Tasks finished on this page stay visible until it is opened again. */
  private readonly openAtStart = new Set<string>();

  protected readonly date = computed(() =>
    formatDay(getTodayIsoString(), { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  protected readonly tasks = computed(() =>
    this.board.tasks().filter((task) => {
      if (!isDueByToday(task)) return false;
      if (task.status !== 'done') this.openAtStart.add(task.id);
      return this.openAtStart.has(task.id);
    }),
  );

  ngOnInit() {
    void this.board.load();
  }
}
