import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPastDueDate } from './date.utils';

describe('isPastDueDate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 1, 0, 30));
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    ['yesterday', '2026-12-31', null, true],
    ['today', '2027-01-01', null, false],
    ['tomorrow', '2027-01-02', null, false],
    ['no date', '', null, false],
    ['an unchanged overdue date', '2026-11-20', '2026-11-20', false],
    ['an overdue date moved to another past day', '2026-12-30', '2026-11-20', true],
  ])('checks %s', (_case, value, stored, expected) => {
    expect(isPastDueDate(value, stored)).toBe(expected);
  });
});
