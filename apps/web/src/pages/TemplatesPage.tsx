import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Edit3, Eye, EyeOff, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import {
  getMarkdownExcerpt,
  renderTemplate,
  type CategoryDto,
  type TemplateDto,
} from '@ai-diary/shared';
import { MarkdownEditor } from '../components/MarkdownEditor';
import { MarkdownView } from '../components/MarkdownView';
import { ConfirmDialog, Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { useToday } from '../lib/hooks';
import { queryKeys } from '../lib/query-keys';
import { toast } from '../stores/toast-store';

type TemplateModalState =
  | { mode: 'create' }
  | { mode: 'edit'; template: TemplateDto }
  | { mode: 'copy'; template: TemplateDto }
  | null;

interface TemplateFormModalProps {
  state: Exclude<TemplateModalState, null>;
  categories: CategoryDto[];
  onClose: () => void;
}

function TemplateFormModal({ state, categories, onClose }: TemplateFormModalProps) {
  const queryClient = useQueryClient();
  const source = state.mode === 'create' ? null : state.template;
  const [name, setName] = useState(
    state.mode === 'copy' && source ? `${source.name} · 副本` : (source?.name ?? ''),
  );
  const [description, setDescription] = useState(source?.description ?? '');
  const [content, setContent] = useState(
    source?.content ??
      `# {{date}} {{weekday}}

> [!NOTE]
> 写下今天值得记住的事。

## 今日记录

`,
  );
  const [defaultCategoryId, setDefaultCategoryId] = useState(source?.defaultCategoryId ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error('请填写模板名称');
      if (!content.trim()) throw new Error('请填写模板内容');
      const payload = {
        name: trimmedName,
        description: description.trim() || null,
        content,
        defaultCategoryId: defaultCategoryId || null,
        ...(source ? { sortOrder: source.sortOrder } : {}),
      };
      if (state.mode === 'edit' && source) {
        return api.templates.update(source.id, payload);
      }
      return api.templates.create(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      toast.success(state.mode === 'edit' ? '模板已更新' : '自定义模板已创建');
      onClose();
    },
    onError: (error: unknown) => {
      const message = getApiErrorMessage(error);
      setFormError(message);
      toast.error('保存模板失败', message);
    },
  });

  const title =
    state.mode === 'create' ? '新建自定义模板' : state.mode === 'edit' ? '编辑自定义模板' : '复制为自定义模板';

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !saveMutation.isPending) onClose();
      }}
      title={title}
      description="支持 {{date}}、{{year}}、{{month}}、{{day}}、{{weekday}}、{{time}} 占位符，插入正文时会替换为当前日记日期与时间。"
      wide
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={saveMutation.isPending}
          >
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              saveMutation.mutate();
            }}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending && <span className="spinner" aria-hidden="true" />}
            {saveMutation.isPending ? '保存中…' : '保存模板'}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {formError && (
          <div className="notice notice-danger" role="alert">
            <div>{formError}</div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            <span className="field-label">模板名称</span>
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：周末复盘"
              maxLength={50}
            />
          </label>
          <label className="field">
            <span className="field-label">默认分类（可选）</span>
            <select
              className="select"
              value={defaultCategoryId}
              onChange={(event) => setDefaultCategoryId(event.target.value)}
            >
              <option value="">不指定</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">模板说明（可选）</span>
          <input
            className="input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="一句话说明这个模板适合什么场景"
            maxLength={200}
          />
        </label>

        <div className="field">
          <span className="field-label">模板内容（Markdown）</span>
          <MarkdownEditor value={content} onChange={setContent} />
        </div>
      </div>
    </Modal>
  );
}

export function TemplatesPage() {
  const today = useToday();
  const queryClient = useQueryClient();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<TemplateModalState>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<TemplateDto | null>(null);

  const templatesQuery = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => api.templates.list(),
  });
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => api.categories.list(),
    staleTime: 60_000,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.templates.remove(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      setDeletingTemplate(null);
      toast.success('自定义模板已删除');
    },
    onError: (error: unknown) => {
      toast.error('删除模板失败', getApiErrorMessage(error));
    },
  });

  const categories = categoriesQuery.data ?? [];
  const categoryName = (id: string | null) =>
    id ? (categories.find((category) => category.id === id)?.name ?? '未知分类') : null;

  const templates = templatesQuery.data ?? [];
  const builtinTemplates = templates.filter((template) => template.isBuiltin);
  const customTemplates = templates.filter((template) => !template.isBuiltin);
  const sampleDate = today;

  const renderCard = (template: TemplateDto) => {
    const isPreview = previewId === template.id;
    const rendered = renderTemplate(template.content, { date: sampleDate, time: '09:00' });
    const defaultCategory = categoryName(template.defaultCategoryId);
    return (
      <article key={template.id} className="template-card">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="m-0 text-base font-extrabold">{template.name}</h3>
            {template.description && <p className="field-hint m-0 mt-1">{template.description}</p>}
          </div>
          <span className={template.isBuiltin ? 'badge badge-info' : 'badge badge-accent'}>
            {template.isBuiltin ? '内置 · 只读' : '自定义'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}>
          {defaultCategory && <span>默认分类：{defaultCategory}</span>}
          <span>· {getMarkdownExcerpt(rendered, 60)}</span>
        </div>

        {isPreview && (
          <div className="template-preview">
            <MarkdownView content={rendered} />
          </div>
        )}

        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPreviewId(isPreview ? null : template.id)}
            aria-expanded={isPreview}
          >
            {isPreview ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            {isPreview ? '收起预览' : '预览'}
          </button>

          {template.isBuiltin ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setModalState({ mode: 'copy', template })}
            >
              <Copy size={15} aria-hidden="true" />
              复制为自定义
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalState({ mode: 'edit', template })}
              >
                <Edit3 size={15} aria-hidden="true" />
                编辑
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setDeletingTemplate(template)}
              >
                <Trash2 size={15} aria-hidden="true" />
                删除
              </button>
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="TEMPLATES//SCHEMA"
        title="日记模板"
        description="用模板降低开始书写的门槛。内置模板只读，可复制为自定义模板后自由修改。"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setModalState({ mode: 'create' })}>
            <Plus size={18} aria-hidden="true" />
            新建模板
          </button>
        }
      />

      {templatesQuery.isLoading ? (
        <LoadingState label="正在加载模板…" />
      ) : templatesQuery.isError ? (
        <ErrorState
          title="模板加载失败"
          message={getApiErrorMessage(templatesQuery.error)}
          onRetry={() => void templatesQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-7">
          <section aria-labelledby="builtin-templates-heading">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <LayoutTemplate size={19} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <h2 id="builtin-templates-heading" className="section-title">
                内置模板
              </h2>
              <span className="badge">{builtinTemplates.length} 个</span>
              <span className="field-hint">只读，不可修改或删除</span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {builtinTemplates.map(renderCard)}
            </div>
          </section>

          <section aria-labelledby="custom-templates-heading">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 id="custom-templates-heading" className="section-title">
                自定义模板
              </h2>
              <span className="badge">{customTemplates.length} 个</span>
            </div>
            {customTemplates.length === 0 ? (
              <EmptyState
                icon={<LayoutTemplate size={22} />}
                title="还没有自定义模板"
                description="可以新建模板，或复制上面的内置模板作为起点。"
                action={
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setModalState({ mode: 'create' })}
                  >
                    <Plus size={16} aria-hidden="true" />
                    新建模板
                  </button>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">{customTemplates.map(renderCard)}</div>
            )}
          </section>
        </div>
      )}

      {modalState && (
        <TemplateFormModal
          state={modalState}
          categories={categories}
          onClose={() => setModalState(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingTemplate)}
        title={deletingTemplate ? `确认删除模板「${deletingTemplate.name}」？` : '确认删除模板？'}
        description="删除后不可恢复，已经写入日记的内容不受影响。"
        confirmLabel="确认删除"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingTemplate(null)}
        onConfirm={() => {
          if (deletingTemplate) deleteMutation.mutate(deletingTemplate.id);
        }}
      />
    </div>
  );
}
