export const DATE_STRING_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const TIME_STRING_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export type DateRangePreset = 'today' | 'thisWeek' | 'thisMonth' | 'last30';

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export interface DateRange {
  from: string;
  to: string;
}

const WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export function padNumber(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0;
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
}

export function isValidDateString(value: string): boolean {
  const match = DATE_STRING_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  return day <= getDaysInMonth(year, month);
}

export function parseDateString(value: string): DateParts {
  if (!isValidDateString(value)) {
    throw new Error(`Invalid date string: ${value}`);
  }
  const match = DATE_STRING_RE.exec(value)!;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function formatDateString(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${padNumber(month)}-${padNumber(day)}`;
}

/** 将 YYYY-MM-DD 转为 UTC 零点 Date，用于纯日期计算与传给 PostgreSQL DATE 字段。 */
export function dateStringToUtcDate(value: string): Date {
  const { year, month, day } = parseDateString(value);
  return new Date(Date.UTC(year, month - 1, day));
}

/** 将 Prisma/数据库返回的 DATE（UTC 零点）转回 YYYY-MM-DD。 */
export function utcDateToDateString(date: Date): string {
  return formatDateString(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function addDays(value: string, amount: number): string {
  const date = dateStringToUtcDate(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return utcDateToDateString(date);
}

/** 周一 = 0 ... 周日 = 6，用于热力图行布局。 */
export function getWeekdayIndex(value: string): number {
  return (dateStringToUtcDate(value).getUTCDay() + 6) % 7;
}

export function getWeekdayName(value: string): string {
  return WEEKDAY_NAMES[dateStringToUtcDate(value).getUTCDay()] ?? '';
}

export function getShortWeekdayName(value: string): string {
  const names = ['一', '二', '三', '四', '五', '六', '日'];
  return names[getWeekdayIndex(value)] ?? '';
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || timeZone.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/** 获取某一时刻在指定 IANA 时区下的日期 YYYY-MM-DD。 */
export function getDateInTimeZone(instant: Date, timeZone: string): string {
  const safeTimeZone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }
  return formatDateString(Number(values.year), Number(values.month), Number(values.day));
}

export function getTimeInTimeZone(instant: Date, timeZone: string): string {
  const safeTimeZone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instant);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }
  // 某些运行时在午夜返回 "24"，统一归一化为 "00"
  const hour = values.hour === '24' ? '00' : values.hour;
  return `${hour}:${values.minute}`;
}

export function getTodayInTimeZone(timeZone: string, now: Date = new Date()): string {
  return getDateInTimeZone(now, timeZone);
}

export interface LastYearSameDay {
  sourceDate: string;
  targetDate: string;
  fallback: boolean;
}

/**
 * 去年今日：
 * - 普通日期取去年同月同日；
 * - 2 月 29 日且去年非闰年时回退到去年 2 月 28 日并标记 fallback。
 */
export function getLastYearSameDay(dateValue: string): LastYearSameDay {
  const { year, month, day } = parseDateString(dateValue);
  const targetYear = year - 1;
  let targetDay = day;
  let fallback = false;
  if (month === 2 && day === 29 && !isLeapYear(targetYear)) {
    targetDay = 28;
    fallback = true;
  }
  return {
    sourceDate: formatDateString(year, month, day),
    targetDate: formatDateString(targetYear, month, targetDay),
    fallback,
  };
}

export function getAllDatesOfYear(year: number): string[] {
  const dates: string[] = [];
  const cursor = new Date(Date.UTC(year, 0, 1));
  while (cursor.getUTCFullYear() === year) {
    dates.push(utcDateToDateString(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function getCurrentYearInTimeZone(timeZone: string, now: Date = new Date()): number {
  return parseDateString(getDateInTimeZone(now, timeZone)).year;
}

export function getPresetDateRange(preset: DateRangePreset, today: string): DateRange {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'thisWeek': {
      const start = addDays(today, -getWeekdayIndex(today));
      return { from: start, to: addDays(start, 6) };
    }
    case 'thisMonth': {
      const { year, month } = parseDateString(today);
      return {
        from: formatDateString(year, month, 1),
        to: formatDateString(year, month, getDaysInMonth(year, month)),
      };
    }
    case 'last30':
    default:
      return { from: addDays(today, -29), to: today };
  }
}

/** 给定去重后的日期列表，计算最长连续自然日天数。 */
export function getLongestStreak(activeDates: string[]): number {
  const sorted = Array.from(new Set(activeDates)).sort();
  let longest = 0;
  let current = 0;
  let previous: string | null = null;
  for (const date of sorted) {
    if (!isValidDateString(date)) continue;
    if (previous && addDays(previous, 1) === date) {
      current += 1;
    } else {
      current = 1;
    }
    previous = date;
    if (current > longest) longest = current;
  }
  return longest;
}
