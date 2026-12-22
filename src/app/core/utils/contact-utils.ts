import { Contact, NewContact } from '../models/contact.model';

const GOLDEN_ANGLE = 137.508;

/** Light, evenly saturated tone, so dark initials stay readable on every hue. */
function avatarColor(hue: number): string {
  return `hsl(${hue % 360}, 70%, 74%)`;
}

/** Builds a two-letter initials string (e.g. "SM") from a contact's name. */
export function getContactInitials(contact: Contact | NewContact | null): string {
  if (!contact) return '';
  const firstname_initial = contact.first_name ? contact.first_name.charAt(0).toUpperCase() : '';
  const lastname_initial = contact.last_name ? contact.last_name.charAt(0).toUpperCase() : '';
  return firstname_initial + lastname_initial;
}

/** Initials of a full name, e.g. "Test Member" becomes "TM". */
export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

/**
 * Derives a stable avatar color for a contact.
 * Saved contacts use their `color_index` on a golden-angle hue wheel;
 * unsaved contacts (no id yet) and plain names fall back to a hash of the name.
 */
export function getContactColor(contact: Contact | NewContact | string | null): string {
  if (!contact) return avatarColor(0);
  if (typeof contact === 'object' && 'color_index' in contact) {
    return avatarColor(contact.color_index * GOLDEN_ANGLE);
  }
  const name =
    typeof contact === 'string' ? contact : (contact.first_name || '') + (contact.last_name || '');
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return avatarColor(Math.abs(hash));
}
