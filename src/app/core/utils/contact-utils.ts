import { Contact, NewContact } from '../models/contact.model';

/** Soft tones that suit the night colors: violet, cyan, peach, pink, blue and mint. */
const AVATAR_HUES = [258, 195, 24, 328, 222, 165];

/** Light gradient, so dark initials stay readable on every tone. */
function avatarColor(index: number): string {
  const hue = AVATAR_HUES[index % AVATAR_HUES.length];
  return `linear-gradient(145deg, hsl(${hue}, 85%, 86%), hsl(${hue}, 72%, 74%))`;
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
    return avatarColor(contact.color_index);
  }
  const name =
    typeof contact === 'string' ? contact : (contact.first_name || '') + (contact.last_name || '');
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return avatarColor(Math.abs(hash));
}
