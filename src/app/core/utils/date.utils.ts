/**
 * Returns today's date formatted as YYYY-MM-DD for standard date input [min] attribute.
 */
export function getTodayIsoString(): string {
  const date = new Date();
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Shown when someone picks a due date that is already over. */
export const PAST_DUE_DATE_MESSAGE = 'Choose today or a later date';

/**
 * Whether a due date lies in the past and was not already stored that way.
 * An overdue task keeps its old date, so its other fields stay editable.
 * ISO dates sort alphabetically, so no time zone conversion is needed.
 */
export function isPastDueDate(isoDate: string, storedDate: string | null = null): boolean {
  return !!isoDate && isoDate !== storedDate && isoDate < getTodayIsoString();
}

/**
 * Formats a YYYY-MM-DD date string to DD/MM/YYYY.
 */
export function formatDueDate(isoDateString: string): string {
  if (!isoDateString) return '';
  const parts = isoDateString.split('-');
  if (parts.length !== 3) return isoDateString;
  return parts.reverse().join('/');
}
