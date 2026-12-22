import { Component, computed, input } from '@angular/core';
import { Contact, NewContact } from '../../core/models/contact.model';
import { getContactColor, getContactInitials, getInitials } from '../../core/utils/contact-utils';

/** Colored circle with the initials of a contact, or of a person known only by `name`. Set `--avatar-size` to change its size. */
@Component({
  selector: 'app-avatar',
  template: '{{ initials() }}',
  host: { '[style.background-color]': 'color()' },
  styles: `
    :host {
      flex: none;
      display: inline-grid;
      place-items: center;
      width: var(--avatar-size, 36px);
      height: var(--avatar-size, 36px);
      border-radius: 50%;
      font-size: calc(var(--avatar-size, 36px) * 0.38);
      font-weight: 650;
      color: var(--color-avatar-text);
    }
  `,
})
export class Avatar {
  readonly contact = input<Contact | NewContact | null>(null);
  readonly name = input('');
  protected readonly color = computed(() => getContactColor(this.contact() ?? this.name()));
  protected readonly initials = computed(() =>
    this.name() ? getInitials(this.name()) : getContactInitials(this.contact()),
  );
}
