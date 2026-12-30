import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { PenLine, RotateCcw, Search } from 'lucide-react';
import type { EntryDto } from '@ai-diary/shared';
import { getApiErrorMessage } from '@ai-diary/api-client';
import { EntryCard } from '../components/EntryCard';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { formatDateWithWeekday } from '../lib/format';
import { queryKeys } from '../lib/query-keys';

const PAGE_SIZE = 10;

function groupByDate(items: EntryDto[]): [string, EntryDto[]][] {
  const map = new Map<string, EntryDto[]>();
  for (const item of items) {
    const list = map.get(item.entryDate) ?? [];
    list.push(item);
    map.set(item.entryDate, list);
  }
  return Array.from(map.entries());
}

export function DiaryListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const categoryId = searchParams.get('categoryId') ?? '';
  const q = searchParams.get('q') ?? '';
  const pageRaw = Number(searchParams.get('page') ?? '1');
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const [keywordInput, setKeywordInput] = useState(q);

  useEffect(() => {
    setKeywordInput(q);
  }, [q]);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => api.categories.list(),
  });

  const listParams = useMemo(
    () => ({
      from: from || undefined,
      to: to || undefined,
      categoryId: categoryId || undefined,
      q: q || undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    [from, to, categoryId, q, page],
  );

  const entriesQuery = useQuery({
    queryKey: queryKeys.entryList(listParams),
    queryFn: () => api.entries.list(listParams),
    placeholderData: keepPreviousData,
  });

  const updateParam = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage) next.delete('page');
    setSearchParams(next);
  };

  const hasFilters = Boolean(from || to || categoryId || q);

  const grouped = useMemo(() => groupByDate(entriesQuery.data?.items ?? []), [entriesQuery.data?.items]);

  return (
    <div>
      <PageHeader
        eyebrow="ARCHIVE//TIMELINE"
        title="日记时间线"
        description="按日期翻阅所有记录，或按分类与关键词快速定位。"
        actions={
          <Link to="/diary/new" className="btn btn-primary">
            <PenLine size={18} aria-hidden="true" />
            写日记
          </Link>
        }
      />

      <section className="panel panel-pad mb-5" aria-label="筛选条件">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12"
          onSubmit={(event) => {
            event.preventDefault();
            updateParam('q', keywordInput.trim());
          }}
        >
          <label className="field lg:col-span-2">
            <span className="field-label">开始日期</span>
            <input
              type="date"
              className="input"
              value={from}
              max={to || undefined}
              onChange={(event) => updateParam('from', event.target.value)}
            />
          </label>
          <label className="field lg:col-span-2">
            <span className="field-label">结束日期</span>
            <input
              type="date"
              className="input"
              value={to}
              min={from || undefined}
              onChange={(event) => updateParam('to', event.target.value)}
            />
          </label>
          <label className="field sm:col-span-2 lg:col-span-2">
            <span className="field-label">分类</span>
            <select
              className="select"
              value={categoryId}
              onChange={(event) => updateParam('categoryId', event.target.value)}
            >
              <option value="">全部分类</option>
              {(categoriesQuery.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field sm:col-span-2 lg:col-span-4">
            <span className="field-label">关键词</span>
            <input
              type="search"
              className="input"
              placeholder="搜索标题、正文或标签"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              maxLength={100}
            />
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2">
            <button type="submit" className="btn btn-primary flex-1">
              <Search size={17} aria-hidden="true" />
              筛选
            </button>
            {hasFilters && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setSearchParams({})}
                aria-label="清空筛选条件"
                title="清空筛选条件"
              >
                <RotateCcw size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        </form>
      </section>

      {entriesQuery.isLoading ? (
        <LoadingState label="正在加载日记…" />
      ) : entriesQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(entriesQuery.error)}
          onRetry={() => void entriesQuery.refetch()}
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={<PenLine size={22} />}
          title={hasFilters ? '没有符合条件的日记' : '还没有日记'}
          description={
            hasFilters
              ? '试试调整日期范围、分类或关键词，或者清空筛选条件。'
              : '从今天开始，写下第一篇日记吧。'
          }
          action={
            <>
              {hasFilters && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSearchParams({})}>
                  <RotateCcw size={15} aria-hidden="true" />
                  清空筛选
                </button>
              )}
              <Link to="/diary/new" className="btn btn-primary btn-sm">
                <PenLine size={16} aria-hidden="true" />
                写日记
              </Link>
            </>
          }
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm muted">
            <span>
              共 <strong style={{ color: 'var(--text)' }}>{entriesQuery.data?.total ?? 0}</strong> 篇日记
              {q && <> · 关键词「{q}」</>}
            </span>
            <span className="mono text-xs dim">
              PAGE {entriesQuery.data?.page ?? page} / {entriesQuery.data?.totalPages ?? 1}
            </span>
          </div>

          <div className="flex flex-col gap-6">
            {grouped.map(([date, entries]) => (
              <section key={date} aria-label={formatDateWithWeekday(date)}>
                <h2 className="date-group-label">{formatDateWithWeekday(date)}</h2>
                <div className="flex flex-col gap-3">
                  {entries.map((entry) => (
                    <EntryCard key={entry.id} entry={entry} />
                  ))}
                </div>
              </section>
            ))}
          </div>

          {(entriesQuery.data?.totalPages ?? 1) > 1 && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="分页">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1), false)}
              >
                上一页
              </button>
              <span className="mono text-sm muted">
                {page} / {entriesQuery.data?.totalPages ?? 1}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page >= (entriesQuery.data?.totalPages ?? 1)}
                onClick={() => updateParam('page', String(page + 1), false)}
              >
                下一页
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
