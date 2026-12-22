import { computed, signal } from '@angular/core';
import { getIsoDay, getTodayIsoString } from '../utils/date.utils';
import { GERMAN } from './german';

export type Language = 'en' | 'de';

/** Every text of the interface. The English text is the key, so a missing translation breaks the build. */
export type Text = keyof typeof GERMAN;

/** Lives as long as the tab, like the selected team and board: switching boards reloads the page. */
const STORAGE_KEY = 'joinLanguage';

export const language = signal<Language>(initialLanguage());
export const locale = computed(() => (language() === 'de' ? 'de-DE' : 'en-GB'));
applyToDocument(language());

function initialLanguage(): Language {
  const saved = globalThis.sessionStorage?.getItem(STORAGE_KEY);
  if (saved === 'de' || saved === 'en') return saved;
  return globalThis.navigator?.language?.toLowerCase().startsWith('de') ? 'de' : 'en';
}

function applyToDocument(value: Language) {
  if (globalThis.document) document.documentElement.lang = value;
}

export function setLanguage(value: Language) {
  sessionStorage.setItem(STORAGE_KEY, value);
  language.set(value);
  applyToDocument(value);
}

/** Text in the selected language. `{name}` placeholders are filled from `values`. */
export function t(text: Text, values: Record<string, string | number> = {}): string {
  const template: string = language() === 'de' ? GERMAN[text] : text;
  return template.replace(/\{(\w+)\}/g, (placeholder, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder,
  );
}

/** Message the server sent with an error, or `fallback` when it sent none or an unknown one. */
export function serverMessage(error: unknown, fallback: Text): Text {
  const message = error instanceof Error ? error.message : '';
  return Object.hasOwn(GERMAN, message) ? (message as Text) : fallback;
}

/** Calendar day such as "2031-02-14", independent of the time zone. */
export function formatDay(
  isoDay: string,
  options: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' },
): string {
  const day = new Date(`${isoDay}T00:00:00`);
  return isNaN(day.getTime()) ? isoDay : day.toLocaleDateString(locale(), options);
}

/** Compact day for lists such as "14 Feb". Other years are spelled out, so a far date is not mistaken for a near one. */
export function formatShortDay(isoDay: string): string {
  const isThisYear = isoDay.startsWith(`${new Date().getFullYear()}-`);
  return formatDay(isoDay, {
    day: 'numeric',
    month: 'short',
    year: isThisYear ? undefined : 'numeric',
  });
}

/** Due date for lists: the time or "Today" for today, otherwise the day and the time if there is one. */
export function formatDue(isoDay: string, time: string | null): string {
  const today = getTodayIsoString();
  if (isoDay === today) return time ?? t('Today');
  const day = isoDay === getIsoDay(1) ? t('Tomorrow') : formatShortDay(isoDay);
  return time ? `${day}, ${time}` : day;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' });
}

/** Time of a message: only the clock time for today, otherwise with the day. */
export function formatMoment(iso: string): string {
  const moment = new Date(iso);
  const isToday = moment.toDateString() === new Date().toDateString();
  return isToday
    ? moment.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    : formatDateTime(iso);
}

/** Age for news such as "8 min ago" or "yesterday". Older entries show their date. */
export function formatAge(iso: string): string {
  const moment = new Date(iso);
  const minutes = Math.max(0, Math.floor((Date.now() - moment.getTime()) / 60_000));
  const relative = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' });
  if (minutes < 1) return t('just now');
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const days = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000,
  );
  if (days === 0) return relative.format(-Math.floor(minutes / 60), 'hour');
  if (days === 1) return relative.format(-1, 'day');
  return moment.toLocaleDateString(locale(), { dateStyle: 'medium' });
}
