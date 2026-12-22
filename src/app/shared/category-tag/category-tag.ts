import { Component, input } from '@angular/core';
import { t } from '../../core/i18n/language';
import { Category } from '../../core/models/task.model';
import { CATEGORY_LABELS } from '../../core/utils/task.utils';

/** Small colored label with the category of a task. */
@Component({
  selector: 'app-category-tag',
  template: `
    @if (category(); as value) {
      <span [class]="value">{{ t(labels[value]) }}</span>
    }
  `,
  styles: `
    :host {
      flex: none;
      display: inline-flex;
    }

    span {
      padding: 3px 9px;
      border-radius: 7px;
      font-size: 13px;
      font-weight: 600;
      line-height: 1.4;
      color: var(--tone);
      background: color-mix(in srgb, var(--tone) 14%, transparent);
    }

    .user_story {
      --tone: var(--color-story);
    }

    .technical_task {
      --tone: var(--color-technical);
    }
  `,
})
export class CategoryTag {
  readonly category = input.required<Category | null>();
  protected readonly labels = CATEGORY_LABELS;
  protected readonly t = t;
}
