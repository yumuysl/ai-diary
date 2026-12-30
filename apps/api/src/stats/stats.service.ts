import { Injectable } from '@nestjs/common';
import {
  dateStringToUtcDate,
  getAllDatesOfYear,
  getCurrentYearInTimeZone,
  getLongestStreak,
  utcDateToDateString,
  type CategoryStatsResponse,
  type HeatmapResponse,
} from '@ai-diary/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  private async resolveYear(year?: number): Promise<number> {
    if (year !== undefined) return year;
    const { timezone } = await this.settingsService.getGeneralSettings();
    return getCurrentYearInTimeZone(timezone);
  }

  async heatmap(yearInput?: number): Promise<HeatmapResponse> {
    const year = await this.resolveYear(yearInput);
    const from = `${year}-01-01`;
    const to = `${year}-12-31`;

    const grouped = await this.prisma.entry.groupBy({
      by: ['entryDate'],
      where: {
        entryDate: {
          gte: dateStringToUtcDate(from),
          lte: dateStringToUtcDate(to),
        },
      },
      _count: { _all: true },
    });

    const counts = new Map<string, number>();
    for (const row of grouped) {
      const key = utcDateToDateString(row.entryDate);
      counts.set(key, row._count._all);
    }

    const allDates = getAllDatesOfYear(year);
    const days = allDates.map((date) => ({ date, count: counts.get(date) ?? 0 }));
    const activeDates = days.filter((day) => day.count > 0).map((day) => day.date);
    const totalEntries = days.reduce((sum, day) => sum + day.count, 0);

    return {
      year,
      totalEntries,
      activeDays: activeDates.length,
      longestStreak: getLongestStreak(activeDates),
      days,
    };
  }

  async categoryStats(from: string, to: string): Promise<CategoryStatsResponse> {
    const grouped = await this.prisma.entry.groupBy({
      by: ['categoryId'],
      where: {
        entryDate: {
          gte: dateStringToUtcDate(from),
          lte: dateStringToUtcDate(to),
        },
      },
      _count: { _all: true },
    });

    const total = grouped.reduce((sum, row) => sum + row._count._all, 0);
    if (total === 0) {
      return { from, to, total: 0, items: [] };
    }

    const categories = await this.prisma.category.findMany({
      where: { id: { in: grouped.map((row) => row.categoryId) } },
    });
    const byId = new Map(categories.map((category) => [category.id, category]));

    const items = grouped
      .map((row) => {
        const category = byId.get(row.categoryId);
        return {
          categoryId: row.categoryId,
          name: category?.name ?? '未知分类',
          color: category?.color ?? '#8A94A6',
          count: row._count._all,
          percentage: Number(((row._count._all / total) * 100).toFixed(1)),
        };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));

    return { from, to, total, items };
  }
}
