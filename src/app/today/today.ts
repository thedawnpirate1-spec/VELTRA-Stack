import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDay, t } from '../core/i18n/language';
import { WorkspaceTasks } from '../core/services/workspace-tasks';
import { getTodayIsoString } from '../core/utils/date.utils';
import { Button } from '../shared/button/button';
import { TaskChecklist } from '../shared/task-checklist/task-checklist';

/** Tasks of all projects that are due today or overdue. Finished ones stay until the next visit. */
@Component({
  selector: 'app-today',
  imports: [Button, RouterLink, TaskChecklist],
  providers: [WorkspaceTasks],
  templateUrl: './today.html',
  styleUrl: './today.scss',
})
export class Today implements OnInit {
  protected readonly list = inject(WorkspaceTasks);
  protected readonly t = t;

  protected readonly date = computed(() =>
    formatDay(getTodayIsoString(), { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  ngOnInit() {
    void this.list.load('overview/today/?day=' + getTodayIsoString());
  }
}
