import { Component, model } from '@angular/core';
import { t } from '../../core/i18n/language';
import { Priority } from '../../core/models/task.model';
import { getPriorityIcon, PRIORITY_LABELS } from '../../core/utils/task.utils';
import { Icon } from '../icon/icon';

/** Urgent/medium/low picker, shared between creating and editing a task. */
@Component({
  selector: 'app-priority-selector',
  imports: [Icon],
  template: `
    <div role="group" [attr.aria-label]="t('Priority')">
      @for (option of options; track option) {
        <button
          type="button"
          [class]="option"
          [attr.aria-pressed]="priority() === option"
          (click)="priority.set(option)"
        >
          {{ t(labels[option]) }}
          <app-icon [name]="getPriorityIcon(option)" />
        </button>
      }
    </div>
  `,
  styleUrl: './priority-selector.scss',
})
export class PrioritySelector {
  readonly priority = model<Priority>('medium');
  protected readonly t = t;
  protected readonly labels = PRIORITY_LABELS;
  protected readonly options = Object.keys(PRIORITY_LABELS) as Priority[];
  protected readonly getPriorityIcon = getPriorityIcon;
}
