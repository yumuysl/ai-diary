import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  History,
  LayoutTemplate,
  PenLine,
  Sparkles,
} from 'lucide-react';
import {
  getMarkdownExcerpt,
  parseDateString,
  type OnThisDayResponse,
} from '@ai-diary/shared';
import { EntryCard } from '../components/EntryCard';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { formatDateLabel, formatDateShort, formatDateWithWeekday } from '../lib/format';
import { useTimeZone, useToday } from '../lib/hooks';
import { queryKeys } from '../lib/query-keys';
import { getApiErrorMessage } from '@ai-diary/api-client';

function OnThisDayPreview({
  data,
  loading,
  error,
  onRetry,
}: {
  data: OnThisDayResponse | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  if (loading) return <LoadingState compact label="正在翻找去年的今天…" />;
  if (error || !data) {
    return <ErrorState title="回顾加载失败" message={getApiErrorMessage(error)} onRetry={onRetry} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}>
        <span className="badge badge-info">{formatDateLabel(data.sourceDate)}</span>
        <ArrowRight size={14} aria-hidden="true" />
        <span className="badge badge-accent">{formatDateLabel(data.targetDate)}</span>
      </div>
      {data.fallback && (
        <p className="m-0 text-xs" style={{ color: 'var(--warning)' }}>
          去年没有 2 月 29 日，已回退查看 2 月 28 日。
        </p>
      )}
      {data.entries.length === 0 ? (
        <div className="panel-subtle p-3 text-sm muted">
          去年的今天没有留下记录。今天写下的内容，明年会在这里等你。
        </div>
      ) : (
        <>
          <div className="panel-subtle p-3">
            <div className="mono text-xs accent-text">
              {data.targetDate} // {data.entries.length} 篇记录
            </div>
            <div className="mt-1.5 font-bold" style={{ color: 'var(--text)' }}>
              {data.entries[0].title?.trim() || getMarkdownExcerpt(data.entries[0].content, 24) || '无题日记'}
            </div>
            <p className="entry-card-excerpt mt-1">
              {getMarkdownExcerpt(data.entries[0].content, 96) || '（无正文）'}
            </p>
            <Link
              to={`/diary/${data.entries[0].id}`}
              className="mt-2 inline-flex items-center gap-1 text-sm font-bold no-underline"
            >
              阅读这篇日记 <ArrowRight size={14} />
            </Link>
          </div>
          <Link
            to={`/on-this-day?date=${data.sourceDate}`}
            className="btn btn-secondary btn-sm w-fit"
          >
            <History size={16} aria-hidden="true" />
            查看去年今日全部
          </Link>
        </>
      )}
      {data.entries.length === 0 && (
        <Link to={`/on-this-day?date=${data.sourceDate}`} className="btn btn-secondary btn-sm w-fit">
          <History size={16} aria-hidden="true" />
          打开去年今日
        </Link>
      )}
    </div>
  );
}

export function HomePage() {
  const today = useToday();
  const timezone = useTimeZone();
  const { year } = parseDateString(today);

  const todayEntriesQuery = useQuery({
    queryKey: queryKeys.entryList({ from: today, to: today, page: 1, pageSize: 20 }),
    queryFn: () => api.entries.list({ from: today, to: today, page: 1, pageSize: 20 }),
  });

  const onThisDayQuery = useQuery({
    queryKey: queryKeys.onThisDay(today),
    queryFn: () => api.entries.onThisDay(today),
  });

  const heatmapQuery = useQuery({
    queryKey: queryKeys.heatmap(year),
    queryFn: () => api.stats.heatmap(year),
  });

  const todayEntries = todayEntriesQuery.data?.items ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="SYS//TODAY"
        title="今日档案"
        description={
          <>
            {formatDateWithWeekday(today)} · 时区 {timezone} · 把今天留在纸面上。
          </>
        }
        actions={
          <>
            <Link to="/diary/new" className="btn btn-primary">
              <PenLine size={18} aria-hidden="true" />
              写今日日记
            </Link>
            <Link to={`/on-this-day?date=${today}`} className="btn btn-secondary">
              <History size={18} aria-hidden="true" />
              去年今日
            </Link>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="panel panel-pad min-w-0" aria-labelledby="today-entries-heading">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <BookOpen size={20} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <h2 id="today-entries-heading" className="section-title">
                今天的日记
              </h2>
              {todayEntriesQuery.data && (
                <span className="badge">{todayEntriesQuery.data.total} 篇</span>
              )}
            </div>
            <Link to="/diary" className="btn btn-ghost btn-sm no-underline">
              全部日记 <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {todayEntriesQuery.isLoading ? (
            <LoadingState label="正在加载今天的日记…" />
          ) : todayEntriesQuery.isError ? (
            <ErrorState
              message={getApiErrorMessage(todayEntriesQuery.error)}
              onRetry={() => void todayEntriesQuery.refetch()}
            />
          ) : todayEntries.length === 0 ? (
            <EmptyState
              icon={<PenLine size={22} />}
              title="今天还没有写下记录"
              description="哪怕只有一句话，也值得被保存。写完会自动出现在这里。"
              action={
                <>
                  <Link to="/diary/new" className="btn btn-primary btn-sm">
                    <PenLine size={16} aria-hidden="true" />
                    写今日日记
                  </Link>
                  <Link to="/templates" className="btn btn-secondary btn-sm">
                    <LayoutTemplate size={16} aria-hidden="true" />
                    从模板开始
                  </Link>
                </>
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {todayEntries.map((entry) => (
                <EntryCard key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="panel panel-pad" aria-labelledby="last-year-heading">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <History size={20} style={{ color: 'var(--accent-2)' }} aria-hidden="true" />
                <h2 id="last-year-heading" className="section-title">
                  去年今日
                </h2>
              </div>
              <Link
                to={`/on-this-day?date=${today}`}
                className="text-sm font-bold no-underline"
                aria-label="查看去年今日"
              >
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <OnThisDayPreview
              data={onThisDayQuery.data}
              loading={onThisDayQuery.isLoading}
              error={onThisDayQuery.error}
              onRetry={() => void onThisDayQuery.refetch()}
            />
          </section>

          <section className="panel panel-pad" aria-labelledby="year-overview-heading">
            <div className="panel-header">
              <h2 id="year-overview-heading" className="section-title">
                {year} 年打卡概览
              </h2>
              <Link to="/stats" className="btn btn-ghost btn-sm no-underline">
                统计 <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            {heatmapQuery.isLoading ? (
              <LoadingState compact label="正在统计打卡…" />
            ) : heatmapQuery.isError ? (
              <ErrorState
                title="统计加载失败"
                message={getApiErrorMessage(heatmapQuery.error)}
                onRetry={() => void heatmapQuery.refetch()}
              />
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <div className="stat-tile">
                  <span className="stat-label">今年篇数</span>
                  <span className="stat-value">{heatmapQuery.data?.totalEntries ?? 0}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">打卡天数</span>
                  <span className="stat-value">{heatmapQuery.data?.activeDays ?? 0}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-label">最长连续</span>
                  <span className="stat-value">{heatmapQuery.data?.longestStreak ?? 0}</span>
                </div>
              </div>
            )}
          </section>

          <section className="grid gap-2.5" aria-label="快捷入口">
            <Link to="/ai" className="quick-link">
              <Sparkles size={20} aria-hidden="true" />
              <span>
                AI 问日记
                <small>用 Milvus 检索记忆，和过去的自己聊聊</small>
              </span>
            </Link>
            <Link to="/templates" className="quick-link">
              <LayoutTemplate size={20} aria-hidden="true" />
              <span>
                日记模板
                <small>每日复盘、感恩日记、工作日志，或创建自己的模板</small>
              </span>
            </Link>
            <div className="lg:hidden">
              <Link to={`/on-this-day?date=${today}`} className="quick-link">
                <History size={20} aria-hidden="true" />
                <span>
                  去年今日
                  <small>
                    {formatDateShort(today)} · 回看 {onThisDayQuery.data?.targetDate ?? '去年今日'}
                  </small>
                </span>
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
