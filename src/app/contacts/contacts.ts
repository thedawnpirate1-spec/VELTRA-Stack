import { Icon } from '../shared/icon/icon';
import { readOnly } from '../core/services/workspace';
import { ToastService } from '../core/services/toast.service';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { t } from '../core/i18n/language';
import { Button } from '../shared/button/button';
import { ContactService } from '../core/services/contact.service';
import { Contact, NewContact } from '../core/models/contact.model';
import { isOwnContact as checkIsOwnContact } from '../core/utils/contact-utils';
import { ContactDialog } from '../contact-dialog/contact-dialog';
import { Avatar } from '../shared/avatar/avatar';

/** Component for managing and displaying contacts. */
@Component({
  selector: 'app-contacts',
  standalone: true,
  imports: [Button, Icon, ContactDialog, Avatar],
  templateUrl: './contacts.html',
  styleUrl: './contacts.scss',
})
export class Contacts implements OnInit {
  protected readonly t = t;
  readonly readOnly = readOnly;
  private feedback = inject(ToastService);
  private contactService = inject(ContactService);
  private cdr = inject(ChangeDetectorRef);

  contacts: Contact[] = [];
  groupedContacts: { [key: string]: Contact[] } = {};
  letters: string[] = [];

  isDialogOpen = false;
  dialogMode: 'add' | 'edit' = 'add';
  dialogContact: Contact | null = null;

  selectedContact: Contact | null = null;

  /** Whether a contact is the demo "logged in" contact, shown with a "(You)" label. */
  isOwnContact(contact: Contact | null): boolean {
    return checkIsOwnContact(contact);
  }

  ngOnInit() {
    this.loadContacts();
  }

  /** Loads all contacts and re-groups the list whenever a background revalidation refreshes them. */
  async loadContacts() {
    try {
      const contacts = await this.contactService.getContacts((freshContacts) => {
        this.contacts = freshContacts;
        this.groupContacts();
        this.refreshSelectedContact();
        this.cdr.detectChanges();
      });
      this.contacts = contacts;
      this.groupContacts();
      this.refreshSelectedContact();
      this.cdr.detectChanges();
    } catch (e) {
      this.feedback.showError('Could not load contacts. Please try again.');
    }
  }

  /** Re-points the selected contact at its fresh copy after a reload, in case it changed. */
  private refreshSelectedContact() {
    if (!this.selectedContact) return;
    const fresh = this.contacts.find((c) => c.id === this.selectedContact!.id);
    this.selectedContact = fresh || null;
  }

  /** Groups contacts alphabetically. */
  groupContacts() {
    const groups: { [key: string]: Contact[] } = {};
    this.contacts.forEach((contact) => {
      const firstLetter = contact.first_name ? contact.first_name.charAt(0).toUpperCase() : '#';
      if (!groups[firstLetter]) {
        groups[firstLetter] = [];
      }
      groups[firstLetter].push(contact);
    });

    this.letters = Object.keys(groups).sort();
    this.letters.forEach((letter) => {
      groups[letter].sort((a, b) => {
        const nameA = (a.first_name + ' ' + a.last_name).toLowerCase();
        const nameB = (b.first_name + ' ' + b.last_name).toLowerCase();
        return nameA.localeCompare(nameB);
      });
    });

    this.groupedContacts = groups;
  }

  /** Selects a contact to display details. */
  selectContact(contact: Contact) {
    this.selectedContact = contact;
  }

  /** Goes back from the details to the list on narrow screens. */
  closeDetails() {
    this.selectedContact = null;
  }

  /** Opens dialog modal in 'add' mode. */
  openAddModal() {
    this.dialogMode = 'add';
    this.dialogContact = null;
    this.isDialogOpen = true;
    this.cdr.detectChanges();
  }

  /** Opens dialog modal in 'edit' mode. */
  openEditModal(contact: Contact) {
    this.dialogMode = 'edit';
    this.dialogContact = contact;
    this.isDialogOpen = true;
    this.cdr.detectChanges();
  }

  /** Closes the active dialog modal. */
  closeDialog() {
    this.isDialogOpen = false;
    this.cdr.detectChanges();
  }

  /** Handles the dialog's save event for both add and edit modes. */
  async onDialogSaved(contactData: NewContact) {
    try {
      if (this.dialogMode === 'add') {
        await this.addContactFromDialog(contactData);
      } else if (this.dialogContact) {
        await this.updateContactFromDialog(this.dialogContact.id, contactData);
      }

      this.isDialogOpen = false;
      await this.loadContacts();
      this.cdr.detectChanges();
    } catch (e) {
      this.feedback.showError('Could not save contact. Please try again.');
    }
  }

  /** Creates a contact and confirms it. */
  private async addContactFromDialog(contactData: NewContact): Promise<void> {
    await this.contactService.addContact(contactData);
    this.feedback.showSuccess('Contact created');
  }

  /** Updates a contact and refreshes the selected-contact detail view. */
  private async updateContactFromDialog(id: string, contactData: NewContact): Promise<void> {
    this.selectedContact = await this.contactService.updateContact(id, contactData);
  }

  /** Deletes the selected contact. */
  async deleteSelectedContact() {
    if (!this.selectedContact) return;
    await this.removeContact(this.selectedContact.id);
  }

  /** Handles contact deletion from the dialog. */
  async onDialogDeleted() {
    if (!this.dialogContact) return;
    this.isDialogOpen = false;
    this.cdr.detectChanges();
    await this.removeContact(this.dialogContact.id);
  }

  /** Deletes contact and updates state. */
  private async removeContact(id: string) {
    try {
      await this.contactService.deleteContact(id);
      this.selectedContact = null;
      await this.loadContacts();
      this.cdr.detectChanges();
    } catch (e) {
      this.feedback.showError('Could not delete contact. Please try again.');
    }
  }
}
