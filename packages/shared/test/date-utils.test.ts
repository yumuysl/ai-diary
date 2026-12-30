import { describe, expect, it } from 'vitest';
import {
  addDays,
  getCurrentYearInTimeZone,
  getDateInTimeZone,
  getDaysInMonth,
  getLastYearSameDay,
  getLongestStreak,
  getPresetDateRange,
  getWeekdayIndex,
  getWeekdayName,
  isLeapYear,
  isValidDateString,
  isValidTimeZone,
} from '../src/date-utils';

describe('date-utils', () => {
  it('validates calendar dates including leap years', () => {
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2025-02-29')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('2026-04-31')).toBe(false);
    expect(isValidDateString('2026-2-3')).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2025, 2)).toBe(28);
  });

  it('computes the previous-year same day with leap-day fallback', () => {
    expect(getLastYearSameDay('2026-12-30')).toEqual({
      sourceDate: '2026-12-30',
      targetDate: '2025-12-30',
      fallback: false,
    });
    expect(getLastYearSameDay('2024-02-29')).toEqual({
      sourceDate: '2024-02-29',
      targetDate: '2023-02-28',
      fallback: true,
    });
    expect(getLastYearSameDay('2025-03-01')).toEqual({
      sourceDate: '2025-03-01',
      targetDate: '2024-03-01',
      fallback: false,
    });
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('computes Monday-first weekday indexes and Chinese names', () => {
    expect(getWeekdayIndex('2026-12-28')).toBe(0);
    expect(getWeekdayIndex('2026-12-30')).toBe(2);
    expect(getWeekdayIndex('2027-01-03')).toBe(6);
    expect(getWeekdayName('2026-12-30')).toBe('星期三');
  });

  it('handles IANA timezones around midnight', () => {
    expect(isValidTimeZone('Asia/Shanghai')).toBe(true);
    expect(isValidTimeZone('Not/A_Zone')).toBe(false);
    const instant = new Date('2026-12-30T16:30:00.000Z');
    expect(getDateInTimeZone(instant, 'Asia/Shanghai')).toBe('2026-12-31');
    expect(getDateInTimeZone(instant, 'UTC')).toBe('2026-12-30');
    expect(getCurrentYearInTimeZone('Asia/Shanghai', instant)).toBe(2026);
    expect(getDateInTimeZone(new Date('2026-12-31T23:30:00.000Z'), 'Asia/Shanghai')).toBe('2027-01-01');
  });

  it('builds preset date ranges', () => {
    expect(getPresetDateRange('today', '2026-12-30')).toEqual({ from: '2026-12-30', to: '2026-12-30' });
    expect(getPresetDateRange('thisWeek', '2026-12-30')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(getPresetDateRange('thisMonth', '2026-12-30')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(getPresetDateRange('last30', '2026-12-30')).toEqual({ from: '2026-12-01', to: '2026-12-30' });
  });

  it('calculates the longest streak from scattered dates', () => {
    expect(getLongestStreak([])).toBe(0);
    expect(getLongestStreak(['2026-01-01', '2026-01-02', '2026-01-04', '2026-01-05', '2026-01-06'])).toBe(3);
    expect(getLongestStreak(['2026-01-01', '2026-01-01', '2026-01-03'])).toBe(1);
    expect(getLongestStreak(['2025-12-31', '2026-01-01'])).toBe(2);
  });
});
