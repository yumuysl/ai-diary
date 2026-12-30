import { useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import type { CategoryDto } from '@ai-diary/shared';
import { api } from '../../lib/api';
import { invalidateDiaryQueries } from '../../lib/invalidate';
import { queryKeys } from '../../lib/query-keys';
import { toast } from '../../stores/toast-store';
import { ConfirmDialog, Modal } from '../Modal';
import { ErrorState, LoadingState } from '../StateViews';

interface CategoryFormModalProps {
  category: CategoryDto;
  onClose: () => void;
}

function CategoryFormModal({ category, onClose }: CategoryFormModalProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(category.name);
  const [color, setColor] = useState(category.color);
  const [sortOrder, setSortOrder] = useState(String(category.sortOrder));
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error('分类名不能为空');
      const order = Number(sortOrder);
      if (!Number.isInteger(order) || order < 0) throw new Error('排序必须是非负整数');
      return api.categories.update(category.id, {
        ...(category.isSystem ? {} : { name: trimmedName }),
        color,
        sortOrder: order,
      });
    },
    onSuccess: async () => {
      await invalidateDiaryQueries(queryClient);
      toast.success('分类已更新');
      onClose();
    },
    onError: (err: unknown) => {
      const message = getApiErrorMessage(err);
      setError(message);
      toast.error('更新分类失败', message);
    },
  });

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
      title={`编辑分类：${category.name}`}
      description={category.isSystem ? '系统分类“其他”不可改名，但可以调整颜色与排序。' : '修改分类名称、颜色或排序。'}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={mutation.isPending}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
            disabled={mutation.isPending}
          >
            {mutation.isPending && <span className="spinner" aria-hidden="true" />}
            保存修改
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && (
          <div className="notice notice-danger" role="alert">
            <div>{error}</div>
          </div>
        )}
        <label className="field">
          <span className="field-label">分类名称</span>
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={category.isSystem}
            maxLength={20}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            <span className="field-label">分类颜色</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="input"
                value={color}
                onChange={(event) => setColor(event.target.value.toUpperCase())}
                aria-label="选择分类颜色"
              />
              <span className="mono text-sm">{color}</span>
            </div>
          </label>
          <label className="field">
            <span className="field-label">排序（越小越靠前）</span>
            <input
              type="number"
              className="input"
              min={0}
              max={9999}
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}

export function CategoriesPanel() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [color, setColor] = useState('#00E5FF');
  const [editingCategory, setEditingCategory] = useState<CategoryDto | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryDto | null>(null);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => api.categories.list(),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const trimmed = name.trim();
      if (!trimmed) throw new Error('请输入分类名称');
      return api.categories.create({ name: trimmed, color });
    },
    onSuccess: async () => {
      setName('');
      await invalidateDiaryQueries(queryClient);
      toast.success('分类已添加');
    },
    onError: (error: unknown) => {
      toast.error('添加分类失败', getApiErrorMessage(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.categories.remove(id),
    onSuccess: async (result) => {
      await invalidateDiaryQueries(queryClient);
      setDeletingCategory(null);
      toast.success(
        '分类已删除',
        result.movedEntries > 0
          ? `原有 ${result.movedEntries} 篇日记已自动归入“其他”`
          : undefined,
      );
    },
    onError: (error: unknown) => {
      toast.error('删除分类失败', getApiErrorMessage(error));
    },
  });

  const categories = categoriesQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <form
        className="panel-subtle flex flex-col gap-3 p-4 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          createMutation.mutate();
        }}
      >
        <label className="field flex-1">
          <span className="field-label">新增分类名称</span>
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="例如：创作、旅行、财务"
            maxLength={20}
          />
        </label>
        <label className="field sm:w-28">
          <span className="field-label">颜色</span>
          <input
            type="color"
            className="input"
            value={color}
            onChange={(event) => setColor(event.target.value.toUpperCase())}
            aria-label="新分类颜色"
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
          {createMutation.isPending ? <span className="spinner" aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
          添加分类
        </button>
      </form>

      <div className="notice notice-info">
        <div>
          每篇日记绑定一个<strong>主要分类</strong>，饼图按主要分类统计。删除自定义分类时，其下日记会自动迁移到系统分类“其他”；“其他”不可删除、不可改名。
        </div>
      </div>

      {categoriesQuery.isLoading ? (
        <LoadingState compact label="正在加载分类…" />
      ) : categoriesQuery.isError ? (
        <ErrorState
          title="分类加载失败"
          message={getApiErrorMessage(categoriesQuery.error)}
          onRetry={() => void categoriesQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-2">
          {categories.map((category) => {
            const style = { '--cat-color': category.color } as CSSProperties;
            return (
              <div key={category.id} className="category-row">
                <span className="category-dot" style={style} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{category.name}</strong>
                    {category.isSystem && <span className="badge badge-info">系统 · 兜底分类</span>}
                    <span className="text-xs muted">{category.entryCount ?? 0} 篇日记</span>
                  </div>
                  <div className="mono text-xs dim">
                    {category.color} · 排序 {category.sortOrder}
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`编辑分类 ${category.name}`}
                  title="编辑分类"
                  onClick={() => setEditingCategory(category)}
                >
                  <Edit3 />
                </button>
                {!category.isSystem && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`删除分类 ${category.name}`}
                    title="删除分类"
                    onClick={() => setDeletingCategory(category)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editingCategory && (
        <CategoryFormModal category={editingCategory} onClose={() => setEditingCategory(null)} />
      )}

      <ConfirmDialog
        open={Boolean(deletingCategory)}
        title={deletingCategory ? `确认删除分类「${deletingCategory.name}」？` : '确认删除分类？'}
        description={
          deletingCategory
            ? `该分类下的 ${deletingCategory.entryCount ?? 0} 篇日记会自动归入“其他”，日记本身不会被删除。`
            : ''
        }
        confirmLabel="确认删除"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => {
          if (deletingCategory) deleteMutation.mutate(deletingCategory.id);
        }}
      />
    </div>
  );
}
