import { Component, input } from '@angular/core';
import { t } from '../../core/i18n/language';

/** Number of unread entries. Shows nothing for zero. */
@Component({
  selector: 'app-unread-count',
  template: `
    @if (value(); as unread) {
      <span class="count"
        >{{ unread > 99 ? '99+' : unread
        }}<span class="visually-hidden"> {{ t('Unread') }}</span></span
      >
    }
  `,
  styles: `
    :host {
      flex: none;
      margin-left: auto;
    }
  `,
})
export class UnreadCount {
  readonly value = input.required<number>();
  protected readonly t = t;
}
