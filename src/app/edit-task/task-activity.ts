import { Component, computed, inject, input } from '@angular/core';
import { formatDateTime, t } from '../core/i18n/language';
import { ActivityFeed } from '../core/services/activity-feed';
import { AuthService } from '../core/services/auth-service';
import { unavailable } from '../core/services/workspace';

@Component({
  selector: 'app-task-activity',
  templateUrl: './task-activity.html',
  styleUrl: './task-activity.scss',
})
export class TaskActivity {
  protected readonly t = t;
  protected readonly formatDateTime = formatDateTime;
  readonly taskId = input.required<string>();
  private readonly auth = inject(AuthService);
  // A new task or workspace owns a fresh disclosure, including any pending requests.
  readonly feed = computed(() => {
    if (!this.auth.member() || unavailable()) return null;
    return new ActivityFeed(this.taskId());
  });
}
