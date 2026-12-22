// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest';
import { GERMAN } from './german';
import { getIsoDay } from '../utils/date.utils';
import { formatDay, formatDue, formatShortDay, serverMessage, setLanguage, t } from './language';

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

beforeEach(() => setLanguage('en'));

it('keeps the placeholders of every text in the German translation', () => {
  for (const [english, german] of Object.entries(GERMAN)) {
    expect(placeholders(german), english).toEqual(placeholders(english));
  }
});

it('fills placeholders and switches the language', () => {
  expect(t('{done} of {total} done', { done: 1, total: 3 })).toBe('1 of 3 done');
  setLanguage('de');
  expect(t('{done} of {total} done', { done: 1, total: 3 })).toBe('1 von 3 erledigt');
  expect(document.documentElement.lang).toBe('de');
});

it('leaves names that look like a placeholder alone', () => {
  expect(t('{name} mentioned you', { name: '{count}' })).toBe('{count} mentioned you');
});

it('only shows server messages it knows', () => {
  const fallback = 'Connection failed. Please try again.';
  expect(serverMessage(new Error('This password is too common.'), fallback)).toBe(
    'This password is too common.',
  );
  expect(serverMessage(new Error('Internal detail'), fallback)).toBe(fallback);
  expect(serverMessage(new Error('constructor'), fallback)).toBe(fallback);
});

it('formats a calendar day without shifting it', () => {
  expect(formatDay('2031-02-14')).toBe('14/02/2031');
  setLanguage('de');
  expect(formatDay('2031-02-14')).toBe('14.02.2031');
});

it('names the year of a short day unless it is the current one', () => {
  setLanguage('de');
  expect(formatShortDay(`${new Date().getFullYear()}-02-14`)).toBe('14. Feb.');
  expect(formatShortDay('2031-02-14')).toBe('14. Feb. 2031');
});

it('shows the time of a due date, and names today and tomorrow', () => {
  setLanguage('de');
  expect(formatDue(getIsoDay(0), '09:30')).toBe('09:30');
  expect(formatDue(getIsoDay(0), null)).toBe('Heute');
  expect(formatDue(getIsoDay(1), '09:30')).toBe('Morgen, 09:30');
  expect(formatDue('2031-02-14', null)).toBe('14. Feb. 2031');
});
