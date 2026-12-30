import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, History, PenLine, RotateCcw } from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import { EntryCard } from '../components/EntryCard';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { formatDateLabel, formatDateWithWeekday } from '../lib/format';
import { queryKeys } from '../lib/query-keys';

export function OnThisDayPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const dateParam = searchParams.get('date') ?? undefined;

  const query = useQuery({
    queryKey: queryKeys.onThisDay(dateParam),
    queryFn: () => api.entries.onThisDay(dateParam),
  });

  const data = query.data;
  const inputValue = dateParam ?? data?.sourceDate ?? '';

  const handleDateChange = (value: string) => {
    if (!value) {
      setSearchParams({});
      return;
    }
    setSearchParams({ date: value });
  };

  return (
    <div>
      <PageHeader
        eyebrow="ARCHIVE//ON-THIS-DAY"
        title="去年今日"
        description="选一个日期，看看去年的同一天，你写下了什么。"
        actions={
          <>
            {dateParam && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSearchParams({})}
              >
                <RotateCcw size={17} aria-hidden="true" />
                回到今天
              </button>
            )}
            <Link to="/diary/new" className="btn btn-primary">
              <PenLine size={18} aria-hidden="true" />
              写今天的日记
            </Link>
          </>
        }
      />

      <section className="panel panel-pad mb-5" aria-label="日期选择">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <label className="field w-full sm:max-w-xs">
            <span className="field-label">选择要回溯的日期</span>
            <input
              type="date"
              className="input"
              value={inputValue}
              onChange={(event) => handleDateChange(event.target.value)}
              aria-label="选择日期查看去年今日"
            />
          </label>

          {data && (
            <div className="flex flex-wrap items-center gap-2" aria-label="日期对照">
              <span className="mono text-xs dim">SOURCE</span>
              <span className="badge badge-info">{formatDateLabel(data.sourceDate)}</span>
              <ArrowRight size={16} style={{ color: 'var(--text-dim)' }} aria-hidden="true" />
              <span className="mono text-xs dim">TARGET</span>
              <span className="badge badge-accent">{formatDateWithWeekday(data.targetDate)}</span>
            </div>
          )}
        </div>
        {data?.fallback && (
          <div className="notice notice-warning mt-4" role="status">
            <History size={18} aria-hidden="true" />
            <div>
              <div className="notice-title">闰年回退提示</div>
              所选的 2 月 29 日在去年不存在，已回退查看去年 2 月 28 日的日记。
            </div>
          </div>
        )}
      </section>

      {query.isLoading ? (
        <LoadingState label="正在翻找去年的记录…" />
      ) : query.isError ? (
        <ErrorState
          title="去年今日加载失败"
          message={getApiErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : !data || data.entries.length === 0 ? (
        <EmptyState
          icon={<History size={22} />}
          title="去年的这一天没有留下记录"
          description={
            data
              ? `${formatDateLabel(data.targetDate)} 是空白的。也许今天可以写下一笔，留给明年的自己。`
              : undefined
          }
          action={
            <>
              <Link to="/diary/new" className="btn btn-primary btn-sm">
                <PenLine size={16} aria-hidden="true" />
                写今天的日记
              </Link>
              <Link
                to={`/diary?from=${data?.targetDate ?? ''}&to=${data?.targetDate ?? ''}`}
                className="btn btn-secondary btn-sm"
              >
                查看时间线
              </Link>
            </>
          }
        />
      ) : (
        <section aria-label="去年今日的日记">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title">
              {formatDateWithWeekday(data.targetDate)} · {data.entries.length} 篇
            </h2>
            <Link
              to={`/diary?from=${data.targetDate}&to=${data.targetDate}`}
              className="btn btn-ghost btn-sm no-underline"
            >
              在时间线中查看
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            {data.entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
