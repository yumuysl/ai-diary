import { getWeekdayName, isValidDateString, parseDateString } from '@ai-diary/shared';

export function formatDateLabel(date: string): string {
  if (!isValidDateString(date)) return date;
  const { year, month, day } = parseDateString(date);
  return `${year}年${month}月${day}日`;
}

export function formatDateShort(date: string): string {
  if (!isValidDateString(date)) return date;
  const { month, day } = parseDateString(date);
  return `${month}月${day}日`;
}

export function formatDateWithWeekday(date: string): string {
  return `${formatDateLabel(date)} · ${getWeekdayName(date)}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return iso;
  }
}

export function formatTimeHHmm(instant: Date = new Date()): string {
  const hours = String(instant.getHours()).padStart(2, '0');
  const minutes = String(instant.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai';
  } catch {
    return 'Asia/Shanghai';
  }
}

export const COMMON_TIMEZONES = [
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Taipei',
  'Asia/Tokyo',
  'Asia/Singapore',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
];

export function getAvailableTimezones(): string[] {
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    const zones = intl.supportedValuesOf?.('timeZone');
    if (zones && zones.length > 0) return zones;
  } catch {
    // 忽略不支持的情况
  }
  return COMMON_TIMEZONES;
}

export function truncateText(text: string, maxLength: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxLength) return text;
  return `${chars.slice(0, maxLength).join('')}…`;
}
