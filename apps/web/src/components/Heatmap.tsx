import { getHeatmapLevel, getWeekdayIndex, type HeatmapDay, type HeatmapResponse } from '@ai-diary/shared';
import { cn } from '../lib/cn';

interface HeatmapProps {
  data: HeatmapResponse;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
}

const WEEKDAY_LABELS = ['一', '', '三', '', '五', '', '日'];

export function Heatmap({ data, selectedDate, onSelectDate }: HeatmapProps) {
  const cells: (HeatmapDay | null)[] = [];
  const leadingBlanks = getWeekdayIndex(`${String(data.year).padStart(4, '0')}-01-01`);
  for (let index = 0; index < leadingBlanks; index += 1) cells.push(null);
  for (const day of data.days) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (HeatmapDay | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  const getMonthLabel = (week: (HeatmapDay | null)[]): string => {
    for (const cell of week) {
      if (cell && cell.date.endsWith('-01')) {
        return `${Number(cell.date.slice(5, 7))}月`;
      }
    }
    return '';
  };

  return (
    <div>
      <div className="heatmap-scroll" role="group" aria-label={`${data.year} 年每日打卡热力图`}>
        <div className="heatmap-grid">
          <div className="heatmap-weekday-labels" aria-hidden="true">
            <span />
            {WEEKDAY_LABELS.map((label, index) => (
              <span key={index}>{label}</span>
            ))}
          </div>

          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="heatmap-week">
              <span className="heatmap-month-label">{getMonthLabel(week)}</span>
              {week.map((day, dayIndex) => {
                if (!day) {
                  return (
                    <span
                      key={`blank-${weekIndex}-${dayIndex}`}
                      className="heatmap-cell placeholder"
                      aria-hidden="true"
                    />
                  );
                }
                const level = getHeatmapLevel(day.count);
                const isSelected = selectedDate === day.date;
                return (
                  <button
                    key={day.date}
                    type="button"
                    className={cn('heatmap-cell', `level-${level}`, isSelected && 'selected')}
                    title={`${day.date} · ${day.count} 篇日记`}
                    aria-label={`${day.date}，${day.count} 篇日记`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectDate(day.date)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="field-hint m-0">点击任意一天，可查看当天主要在忙哪些类型的事情。</p>
        <div className="heatmap-legend" aria-label="热力图颜色等级">
          <span>少</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className={`heatmap-cell level-${level}`} aria-hidden="true" />
          ))}
          <span>多</span>
        </div>
      </div>
    </div>
  );
}
