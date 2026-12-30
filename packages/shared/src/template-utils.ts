import { formatDateString, getWeekdayName, padNumber, parseDateString } from './date-utils.js';

export interface TemplateRenderContext {
  date: string;
  time?: string;
}

export const TEMPLATE_PLACEHOLDERS = ['date', 'year', 'month', 'day', 'weekday', 'time'] as const;

function resolveTime(time?: string): string {
  if (time && /^\d{2}:\d{2}$/.test(time)) return time;
  const now = new Date();
  return `${padNumber(now.getHours())}:${padNumber(now.getMinutes())}`;
}

/**
 * 渲染模板占位符：
 * {{date}} {{year}} {{month}} {{day}} {{weekday}} {{time}}
 * 未知占位符原样保留，不抛错。
 */
export function renderTemplate(template: string, context: TemplateRenderContext): string {
  const { year, month, day } = parseDateString(context.date);
  const values: Record<string, string> = {
    date: formatDateString(year, month, day),
    year: String(year),
    month: padNumber(month),
    day: padNumber(day),
    weekday: getWeekdayName(context.date),
    time: resolveTime(context.time),
  };

  return template.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (match, key: string) => values[key] ?? match);
}
