import { useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Clock, Edit3, History, Trash2 } from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import type { EntryDto, IndexStateValue } from '@ai-diary/shared';
import { ConfirmDialog } from '../components/Modal';
import { MarkdownView } from '../components/MarkdownView';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { formatDateWithWeekday, formatDateTime } from '../lib/format';
import { useResolvedTheme } from '../lib/hooks';
import { invalidateDiaryQueries } from '../lib/invalidate';
import { queryKeys } from '../lib/query-keys';
import { toast } from '../stores/toast-store';

const INDEX_LABELS: Record<IndexStateValue, { label: string; className: string }> = {
  indexed: { label: '已向量索引', className: 'badge badge-success' },
  pending: { label: '待向量索引', className: 'badge badge-info' },
  failed: { label: '向量索引失败', className: 'badge badge-danger' },
  skipped: { label: '未建立向量索引', className: 'badge' },
};

export function DiaryDetailPage() {
  void useResolvedTheme();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const entryQuery = useQuery({
    queryKey: queryKeys.entry(id),
    queryFn: () => api.entries.get(id),
    enabled: Boolean(id),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.entries.remove(id),
    onSuccess: async () => {
      await invalidateDiaryQueries(queryClient);
      queryClient.removeQueries({ queryKey: queryKeys.entry(id) });
      toast.success('日记已删除');
      navigate('/diary', { replace: true });
    },
    onError: (error: unknown) => {
      toast.error('删除失败', getApiErrorMessage(error));
    },
  });

  if (entryQuery.isLoading) return <LoadingState label="正在打开日记…" />;
  if (entryQuery.isError || !entryQuery.data) {
    return (
      <ErrorState
        title="无法打开这篇日记"
        message={entryQuery.error ? getApiErrorMessage(entryQuery.error) : '日记不存在或已被删除'}
        onRetry={() => void entryQuery.refetch()}
      />
    );
  }

  const entry: EntryDto = entryQuery.data;
  const displayTitle = entry.title?.trim() || '无题日记';
  const indexInfo = INDEX_LABELS[entry.indexState];
  const style = { '--cat-color': entry.category.color } as CSSProperties;

  return (
    <div>
      <PageHeader
        eyebrow="ARCHIVE//ENTRY"
        title={displayTitle}
        backLink={{ to: '/diary', label: '返回日记时间线' }}
        actions={
          <>
            <Link to={`/diary/${entry.id}/edit`} className="btn btn-primary">
              <Edit3 size={17} aria-hidden="true" />
              编辑
            </Link>
            <button type="button" className="btn btn-danger" onClick={() => setConfirmOpen(true)}>
              <Trash2 size={17} aria-hidden="true" />
              删除
            </button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="panel panel-strong panel-pad min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <span className="category-badge" style={style}>
              <span className="category-dot" aria-hidden="true" />
              {entry.category.name}
            </span>
            <span className="inline-flex items-center gap-1 text-xs muted">
              <CalendarDays size={14} aria-hidden="true" />
              {formatDateWithWeekday(entry.entryDate)}
            </span>
            <span className="text-xs muted">{entry.wordCount} 字</span>
            {entry.tags.map((tag) => (
              <span key={tag} className="tag-chip">
                #{tag}
              </span>
            ))}
          </div>

          {entry.content.trim().length > 0 ? (
            <MarkdownView content={entry.content} />
          ) : (
            <p className="dim m-0">这篇日记只有标题，没有正文。</p>
          )}
        </article>

        <aside className="flex min-w-0 flex-col gap-4">
          <section className="panel panel-pad" aria-label="日记信息">
            <h2 className="section-title mb-3">日记信息</h2>
            <dl className="m-0 flex flex-col gap-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="muted">主要分类</dt>
                <dd className="m-0 font-bold">{entry.category.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="muted">日记日期</dt>
                <dd className="m-0 text-right font-bold">{entry.entryDate}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="muted">向量索引</dt>
                <dd className="m-0">
                  <span className={indexInfo.className}>{indexInfo.label}</span>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="muted inline-flex items-center gap-1">
                  <Clock size={14} aria-hidden="true" />
                  创建时间
                </dt>
                <dd className="m-0 text-right">{formatDateTime(entry.createdAt)}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="muted">最近修改</dt>
                <dd className="m-0 text-right">{formatDateTime(entry.updatedAt)}</dd>
              </div>
            </dl>
          </section>

          <section className="panel panel-pad" aria-label="相关操作">
            <h2 className="section-title mb-3">继续回顾</h2>
            <div className="flex flex-col gap-2">
              <Link
                to={`/on-this-day?date=${entry.entryDate}`}
                className="btn btn-secondary btn-block no-underline"
              >
                <History size={17} aria-hidden="true" />
                查看去年同日
              </Link>
              <Link to="/diary" className="btn btn-ghost btn-block no-underline">
                返回时间线
              </Link>
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="确认删除这篇日记？"
        description="删除后不可恢复，相关向量索引也会被移除。"
        confirmLabel="确认删除"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}
