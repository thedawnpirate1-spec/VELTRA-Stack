import { Component, computed, input } from '@angular/core';
import { Contact } from '../../core/models/contact.model';
import { t } from '../../core/i18n/language';
import { Avatar } from './avatar';

const VISIBLE_CONTACTS = 3;

/** Overlapping avatars of a few contacts. The rest is summed up as "+2". */
@Component({
  selector: 'app-avatar-row',
  imports: [Avatar],
  template: `
    @for (contact of visible(); track contact.id) {
      <app-avatar [contact]="contact" [title]="contact.first_name + ' ' + contact.last_name" />
    }
    @if (hiddenCount(); as count) {
      <span class="more" [title]="t('{count} more', { count })">+{{ count }}</span>
    }
  `,
  styles: `
    :host {
      --avatar-size: 32px;
      display: flex;
    }

    app-avatar,
    .more {
      margin-left: -8px;
      border: 2px solid var(--color-surface);
    }

    :first-child {
      margin-left: 0;
    }

    .more {
      display: grid;
      place-items: center;
      width: var(--avatar-size);
      height: var(--avatar-size);
      border-radius: 50%;
      font-size: 12px;
      font-weight: 650;
      background: var(--color-surface-raised);
    }
  `,
})
export class AvatarRow {
  readonly contacts = input.required<Contact[]>();
  protected readonly t = t;
  protected readonly visible = computed(() => this.contacts().slice(0, VISIBLE_CONTACTS));
  protected readonly hiddenCount = computed(() =>
    Math.max(this.contacts().length - VISIBLE_CONTACTS, 0),
  );
}
