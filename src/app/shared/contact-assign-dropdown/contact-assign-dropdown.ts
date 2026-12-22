import { Component, computed, input, model } from '@angular/core';
import { t } from '../../core/i18n/language';
import { Contact } from '../../core/models/contact.model';
import { isOwnContact } from '../../core/utils/contact-utils';
import { Avatar } from '../avatar/avatar';
import { AvatarRow } from '../avatar/avatar-row';
import { SelectList, SelectOption } from '../select-list/select-list';

/**
 * "Assigned to" contact picker: searchable list plus the row of selected-contact badges below
 * it. Shared between add-task and edit-task.
 */
@Component({
  selector: 'app-contact-assign-dropdown',
  imports: [Avatar, AvatarRow, SelectList],
  templateUrl: './contact-assign-dropdown.html',
  styleUrl: './contact-assign-dropdown.scss',
})
export class ContactAssignDropdown {
  readonly contacts = input<Contact[]>([]);
  readonly selectedIds = model<string[]>([]);
  readonly isOpen = model(false);

  protected readonly options = computed(() => this.contacts().map(toOption));

  protected readonly contactsById = computed(
    () => new Map(this.contacts().map((contact) => [contact.id, contact])),
  );

  /** The contacts currently selected, in badge-row order. */
  protected readonly selectedContacts = computed(() =>
    this.contacts().filter(({ id }) => this.selectedIds().includes(id)),
  );
}

function toOption(contact: Contact): SelectOption {
  const name = `${contact.first_name} ${contact.last_name}`.trim();
  return {
    value: contact.id,
    label: isOwnContact(contact) ? `${name} (${t('You')})` : name,
    keywords: contact.email,
  };
}
