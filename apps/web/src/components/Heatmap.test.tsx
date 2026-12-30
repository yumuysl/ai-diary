import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getAllDatesOfYear, type HeatmapResponse } from '@ai-diary/shared';
import { Heatmap } from './Heatmap';

function buildHeatmap(year: number, overrides: Record<string, number> = {}): HeatmapResponse {
  const days = getAllDatesOfYear(year).map((date) => ({ date, count: overrides[date] ?? 0 }));
  const activeDays = days.filter((day) => day.count > 0);
  return {
    year,
    totalEntries: activeDays.reduce((sum, day) => sum + day.count, 0),
    activeDays: activeDays.length,
    longestStreak: 0,
    days,
  };
}

describe('Heatmap', () => {
  it('renders one button per day and maps counts to levels', () => {
    const onSelect = vi.fn();
    const data = buildHeatmap(2025, { '2025-01-01': 1, '2025-12-30': 3, '2025-12-31': 5 });
    render(<Heatmap data={data} selectedDate="2025-12-30" onSelectDate={onSelect} />);

    expect(screen.getAllByRole('button')).toHaveLength(365);
    const target = screen.getByRole('button', { name: '2025-12-30，3 篇日记' });
    expect(target.className).toContain('level-3');
    expect(target.className).toContain('selected');
    expect(target).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '2025-12-31，5 篇日记' }).className).toContain('level-4');
    expect(screen.getByRole('button', { name: '2025-01-01，1 篇日记' }).className).toContain('level-1');

    fireEvent.click(target);
    expect(onSelect).toHaveBeenCalledWith('2025-12-30');
  });

  it('renders 366 days for leap years', () => {
    render(<Heatmap data={buildHeatmap(2024)} selectedDate={null} onSelectDate={vi.fn()} />);
    expect(screen.getAllByRole('button')).toHaveLength(366);
  });
});
