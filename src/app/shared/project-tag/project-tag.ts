import { Component, computed, input } from '@angular/core';
import { t } from '../../core/i18n/language';
import { openProjects } from '../../core/services/workspace';

/** Small label with the project of a task, in the color the project has in the sidebar. */
@Component({
  selector: 'app-project-tag',
  template: `<span [attr.data-tone]="tone()">{{ name() ?? t('General') }}</span>`,
  styles: `
    :host {
      flex: none;
      display: inline-flex;
      min-width: 0;
      max-width: 40%;
    }

    span {
      overflow: hidden;
      padding: 3px 0;
      font-size: 13px;
      font-weight: 560;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--tone, var(--color-accent));
    }
  `,
})
export class ProjectTag {
  /** `null` stands for the main board, which belongs to no project. */
  readonly name = input.required<string | null>();
  readonly board = input.required<string | null>();

  protected readonly t = t;
  protected readonly tone = computed(() => {
    const index = openProjects().findIndex(({ boards }) =>
      boards.some((board) => board.id === this.board()),
    );
    return index < 0 ? null : index % 3;
  });
}
