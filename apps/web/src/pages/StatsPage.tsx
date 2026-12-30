import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FolderCog, RotateCcw } from 'lucide-react';
import {
  addDays,
  getPresetDateRange,
  parseDateString,
  type DateRangePreset,
} from '@ai-diary/shared';
import { getApiErrorMessage } from '@ai-diary/api-client';
import { CategoryPieChart } from '../components/CategoryPieChart';
import { Heatmap } from '../components/Heatmap';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { formatDateLabel } from '../lib/format';
import { useToday } from '../lib/hooks';
import { queryKeys } from '../lib/query-keys';

type RangeMode = DateRangePreset | 'custom';

const PRESET_OPTIONS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: '当日' },
  { value: 'thisWeek', label: '本周' },
  { value: 'thisMonth', label: '本月' },
  { value: 'last30', label: '近 30 天' },
];

export function StatsPage() {
  const today = useToday();
  const [year, setYear] = useState<number>(() => parseDateString(today).year);
  const [preset, setPreset] = useState<RangeMode>('thisMonth');
  const [customFrom, setCustomFrom] = useState(() => addDays(today, -29));
  const [customTo, setCustomTo] = useState(today);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const range = useMemo(() => {
    if (selectedDay) return { from: selectedDay, to: selectedDay };
    if (preset === 'custom') return { from: customFrom, to: customTo };
    return getPresetDateRange(preset, today);
  }, [selectedDay, preset, customFrom, customTo, today]);

  const isRangeValid = Boolean(range.from && range.to && range.from <= range.to);

  const heatmapQuery = useQuery({
    queryKey: queryKeys.heatmap(year),
    queryFn: () => api.stats.heatmap(year),
  });

  const categoryStatsQuery = useQuery({
    queryKey: queryKeys.categoryStats(range.from, range.to),
    queryFn: () => api.stats.categoryStats(range.from, range.to),
    enabled: isRangeValid,
  });

  const selectPreset = (next: DateRangePreset) => {
    setSelectedDay(null);
    setPreset(next);
  };

  const handleSelectDay = (date: string) => {
    setSelectedDay(date);
    setPreset('today');
  };

  const rangeLabel = selectedDay
    ? `${formatDateLabel(selectedDay)}（当日）`
    : preset === 'custom'
      ? `${formatDateLabel(customFrom)} 至 ${formatDateLabel(customTo)}`
      : `${PRESET_OPTIONS.find((item) => item.value === preset)?.label ?? '自定义'} · ${formatDateLabel(range.from)} 至 ${formatDateLabel(range.to)}`;

  return (
    <div>
      <PageHeader
        eyebrow="STATS//SIGNAL"
        title="日记统计"
        description="用热力图看见坚持，用分类饼图看清每一天在忙什么。"
        actions={
          <Link to="/settings#categories" className="btn btn-secondary">
            <FolderCog size={17} aria-hidden="true" />
            管理分类
          </Link>
        }
      />

      <section className="panel panel-pad mb-5" aria-labelledby="heatmap-heading">
        <div className="panel-header">
          <div>
            <h2 id="heatmap-heading" className="section-title">
              {year} 年打卡热力图
            </h2>
            <p className="field-hint m-0 mt-1">按日记日期统计，每写一篇即点亮当天。</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="icon-btn"
              aria-label="查看上一年"
              onClick={() => setYear((value) => Math.max(1970, value - 1))}
              disabled={year <= 1970}
            >
              <ChevronLeft />
            </button>
            <span className="mono min-w-[4.5rem] text-center text-lg font-extrabold">{year}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label="查看下一年"
              onClick={() => setYear((value) => Math.min(2100, value + 1))}
              disabled={year >= 2100}
            >
              <ChevronRight />
            </button>
          </div>
        </div>

        {heatmapQuery.isLoading ? (
          <LoadingState label="正在生成热力图…" />
        ) : heatmapQuery.isError ? (
          <ErrorState
            title="热力图加载失败"
            message={getApiErrorMessage(heatmapQuery.error)}
            onRetry={() => void heatmapQuery.refetch()}
          />
        ) : heatmapQuery.data ? (
          <>
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <div className="stat-tile">
                <span className="stat-label">年度总篇数</span>
                <span className="stat-value">{heatmapQuery.data.totalEntries}</span>
                <span className="stat-hint">{year} 年写下的日记</span>
              </div>
              <div className="stat-tile">
                <span className="stat-label">打卡天数</span>
                <span className="stat-value">{heatmapQuery.data.activeDays}</span>
                <span className="stat-hint">至少写过一篇的天数</span>
              </div>
              <div className="stat-tile">
                <span className="stat-label">最长连续</span>
                <span className="stat-value">{heatmapQuery.data.longestStreak}</span>
                <span className="stat-hint">连续自然日打卡</span>
              </div>
            </div>
            <Heatmap
              data={heatmapQuery.data}
              selectedDate={selectedDay}
              onSelectDate={handleSelectDay}
            />
          </>
        ) : null}
      </section>

      <section className="panel panel-pad" aria-labelledby="category-stats-heading">
        <div className="panel-header">
          <div>
            <h2 id="category-stats-heading" className="section-title">
              每天在忙什么
            </h2>
            <p className="field-hint m-0 mt-1">按日记的主要分类聚合：{rangeLabel}</p>
          </div>
          {selectedDay && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSelectedDay(null);
                setPreset('thisMonth');
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              取消当日筛选
            </button>
          )}
        </div>

        <div className="mb-4 flex flex-col gap-3">
          <div className="segmented" role="group" aria-label="统计时间范围">
            {PRESET_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cn('segment-btn', !selectedDay && preset === option.value && 'active')}
                aria-pressed={!selectedDay && preset === option.value}
                onClick={() => selectPreset(option.value)}
              >
                {option.label}
              </button>
            ))}
            <button
              type="button"
              className={cn('segment-btn', !selectedDay && preset === 'custom' && 'active')}
              aria-pressed={!selectedDay && preset === 'custom'}
              onClick={() => {
                setSelectedDay(null);
                setPreset('custom');
              }}
            >
              自定义
            </button>
          </div>

          {preset === 'custom' && !selectedDay && (
            <div className="grid gap-3 sm:grid-cols-2 sm:max-w-xl">
              <label className="field">
                <span className="field-label">开始日期</span>
                <input
                  type="date"
                  className="input"
                  value={customFrom}
                  max={customTo || undefined}
                  onChange={(event) => setCustomFrom(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">结束日期</span>
                <input
                  type="date"
                  className="input"
                  value={customTo}
                  min={customFrom || undefined}
                  onChange={(event) => setCustomTo(event.target.value)}
                />
              </label>
            </div>
          )}

          {!isRangeValid && (
            <p className="notice notice-warning m-0" role="alert">
              开始日期不能晚于结束日期，请调整自定义日期范围。
            </p>
          )}
        </div>

        {categoryStatsQuery.isLoading ? (
          <LoadingState label="正在统计分类占比…" />
        ) : categoryStatsQuery.isError ? (
          <ErrorState
            title="分类统计加载失败"
            message={getApiErrorMessage(categoryStatsQuery.error)}
            onRetry={() => void categoryStatsQuery.refetch()}
          />
        ) : !categoryStatsQuery.data || categoryStatsQuery.data.total === 0 ? (
          <EmptyState
            title="这个时间范围内还没有日记"
            description="换一个时间范围，或者写一篇日记后再来看看分类占比。"
            action={
              <Link to="/diary/new" className="btn btn-primary btn-sm">
                写一篇日记
              </Link>
            }
          />
        ) : (
          <CategoryPieChart stats={categoryStatsQuery.data} />
        )}
      </section>
    </div>
  );
}
