import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  Link,
  useBlocker,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import {
  MAX_TAGS,
  MAX_TAG_LENGTH,
  getDateInTimeZone,
  getMarkdownExcerpt,
  renderTemplate,
  type ClassificationSuggestion,
  type EntryDto,
  type TemplateDto,
} from '@ai-diary/shared';
import { AiAssistPanel } from '../components/AiAssistPanel';
import { MarkdownEditor } from '../components/MarkdownEditor';
import { MarkdownView } from '../components/MarkdownView';
import { ConfirmDialog, Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { formatTimeHHmm, getBrowserTimeZone } from '../lib/format';
import { useGeneralSettings } from '../lib/hooks';
import { invalidateDiaryQueries } from '../lib/invalidate';
import { queryKeys } from '../lib/query-keys';
import {
  isDraftDifferent,
  useDraftStore,
  type EntryDraft,
} from '../stores/draft-store';
import { toast } from '../stores/toast-store';

interface TemplateApplyState {
  template: TemplateDto;
  rendered: string;
}

export function DiaryEditorPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const draftKey = isEdit ? `edit:${id}` : 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const generalQuery = useGeneralSettings();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [dirty, setDirty] = useState(false);
  const [initialized, setInitialized] = useState(!isEdit);
  const [pendingDraft, setPendingDraft] = useState<EntryDraft | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateToApply, setTemplateToApply] = useState<TemplateApplyState | null>(null);

  const initializedRef = useRef(false);
  const dateInitializedRef = useRef(false);
  const newInitRef = useRef(false);
  const savedRef = useRef(false);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => api.categories.list(),
    staleTime: 60_000,
  });
  const templatesQuery = useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => api.templates.list(),
    staleTime: 60_000,
  });
  const entryQuery = useQuery({
    queryKey: queryKeys.entry(id ?? ''),
    queryFn: () => api.entries.get(id!),
    enabled: isEdit,
  });

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !savedRef.current && dirty && currentLocation.pathname !== nextLocation.pathname,
  );

  const timezone = generalQuery.data?.timezone ?? getBrowserTimeZone();
  const fallbackToday = getDateInTimeZone(new Date(), timezone);

  const markEdited = () => {
    setDirty(true);
    setPendingDraft(null);
  };

  /* 新建页：检测已有草稿 */
  useEffect(() => {
    if (isEdit || newInitRef.current) return;
    newInitRef.current = true;
    const draft = useDraftStore.getState().drafts[draftKey];
    if (draft && (draft.title.trim().length > 0 || draft.content.trim().length > 0 || draft.tags.length > 0)) {
      setPendingDraft(draft);
    }
  }, [isEdit, draftKey]);

  /* 新建页：按服务端时区设置默认日期 */
  useEffect(() => {
    if (isEdit || dateInitializedRef.current) return;
    if (!generalQuery.isSuccess && !generalQuery.isError) return;
    const tz = generalQuery.data?.timezone ?? getBrowserTimeZone();
    setEntryDate(getDateInTimeZone(new Date(), tz));
    dateInitializedRef.current = true;
  }, [isEdit, generalQuery.isSuccess, generalQuery.isError, generalQuery.data]);

  /* 编辑页：载入日记 */
  useEffect(() => {
    if (!isEdit || !entryQuery.data || initializedRef.current) return;
    const entry = entryQuery.data;
    initializedRef.current = true;
    setTitle(entry.title ?? '');
    setContent(entry.content);
    setEntryDate(entry.entryDate);
    setCategoryId(entry.categoryId);
    setCategoryTouched(true);
    setTags(entry.tags);
    dateInitializedRef.current = true;
    setInitialized(true);

    const draft = useDraftStore.getState().drafts[draftKey];
    const base = {
      title: entry.title ?? '',
      content: entry.content,
      entryDate: entry.entryDate,
      categoryId: entry.categoryId,
      tags: entry.tags,
    };
    if (draft && isDraftDifferent(draft, base)) {
      setPendingDraft(draft);
    }
  }, [isEdit, entryQuery.data, draftKey]);

  /* 未手动选择分类时，默认选中“其他” */
  useEffect(() => {
    if (!initialized || categoryId) return;
    const categories = categoriesQuery.data;
    if (!categories || categories.length === 0) return;
    const fallback = categories.find((category) => category.isSystem) ?? categories[0];
    if (fallback) setCategoryId(fallback.id);
  }, [initialized, categoryId, categoriesQuery.data]);

  /* 草稿自动保存 */
  useEffect(() => {
    if (!initialized || !dirty) return undefined;
    const timer = window.setTimeout(() => {
      useDraftStore.getState().saveDraft(draftKey, {
        title,
        content,
        entryDate,
        categoryId,
        tags,
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [initialized, dirty, draftKey, title, content, entryDate, categoryId, tags]);

  /* 关闭/刷新页面提醒 */
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty && !savedRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const saveMutation = useMutation<EntryDto, Error, void>({
    mutationFn: async () => {
      if (!title.trim() && !content.trim()) {
        throw new Error('标题与正文不能同时为空');
      }
      if (!entryDate) throw new Error('请选择日记日期');
      if (!categoryId) throw new Error('请选择主要分类');
      const payload = {
        title: title.trim() || null,
        content,
        entryDate,
        categoryId,
        tags,
      };
      return isEdit && id ? api.entries.update(id, payload) : api.entries.create(payload);
    },
    onSuccess: async (saved) => {
      savedRef.current = true;
      setDirty(false);
      setPendingDraft(null);
      useDraftStore.getState().clearDraft(draftKey);
      await invalidateDiaryQueries(queryClient);
      queryClient.setQueryData(queryKeys.entry(saved.id), saved);
      toast.success(isEdit ? '日记已更新' : '日记已保存');
      navigate(`/diary/${saved.id}`, { replace: true });
    },
    onError: (error) => {
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const restoreDraft = () => {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title);
    setContent(pendingDraft.content);
    setEntryDate(pendingDraft.entryDate);
    setCategoryId(pendingDraft.categoryId);
    setCategoryTouched(true);
    setTags(pendingDraft.tags);
    dateInitializedRef.current = true;
    setDirty(true);
    setPendingDraft(null);
    toast.info('已恢复本地草稿');
  };

  const discardDraft = () => {
    useDraftStore.getState().clearDraft(draftKey);
    setPendingDraft(null);
    toast.info('已丢弃本地草稿');
  };

  const addTag = () => {
    const raw = tagInput.trim().replace(/^#+/, '');
    if (!raw) return;
    if (raw.length > MAX_TAG_LENGTH) {
      toast.error('标签过长', `单个标签最长 ${MAX_TAG_LENGTH} 个字符`);
      return;
    }
    if (tags.includes(raw)) {
      setTagInput('');
      return;
    }
    if (tags.length >= MAX_TAGS) {
      toast.error('标签数量已达上限', `最多添加 ${MAX_TAGS} 个标签`);
      return;
    }
    setTags([...tags, raw]);
    setTagInput('');
    markEdited();
  };

  const handleTagKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
      event.preventDefault();
      addTag();
      return;
    }
    if (event.key === 'Backspace' && tagInput.length === 0 && tags.length > 0) {
      setTags(tags.slice(0, -1));
      markEdited();
    }
  };

  const applyTemplateContent = (
    template: TemplateDto,
    rendered: string,
    mode: 'overwrite' | 'append',
  ) => {
    setContent(mode === 'overwrite' ? rendered : content.trim() ? `${content.trimEnd()}\n\n${rendered}` : rendered);
    if (!categoryTouched && template.defaultCategoryId) {
      setCategoryId(template.defaultCategoryId);
    }
    markEdited();
    setTemplateToApply(null);
    setTemplateModalOpen(false);
    toast.success(mode === 'overwrite' ? '已覆盖应用模板' : '已追加模板内容');
  };

  const handleSelectTemplate = (template: TemplateDto) => {
    const rendered = renderTemplate(template.content, {
      date: entryDate || fallbackToday,
      time: formatTimeHHmm(),
    });
    if (content.trim().length > 0) {
      setTemplateToApply({ template, rendered });
      setTemplateModalOpen(false);
      return;
    }
    applyTemplateContent(template, rendered, 'overwrite');
  };

  const handleAiReplaceContent = (text: string) => {
    setContent(text);
    markEdited();
  };

  const handleAiAppendContent = (text: string) => {
    setContent((previous) => (previous.trim().length > 0 ? `${previous.trimEnd()}\n\n${text}` : text));
    markEdited();
  };

  const handleApplyClassification = (suggestion: ClassificationSuggestion) => {
    const exists = categoriesQuery.data?.some((category) => category.id === suggestion.categoryId);
    if (exists) {
      setCategoryId(suggestion.categoryId);
      setCategoryTouched(true);
    } else {
      toast.error('分类已不存在', '建议的分类可能已被删除，请手动选择');
    }
    if (suggestion.tags.length > 0) {
      setTags((previous) => Array.from(new Set([...previous, ...suggestion.tags])).slice(0, MAX_TAGS));
    }
    markEdited();
  };

  if (isEdit && entryQuery.isLoading) {
    return <LoadingState label="正在载入日记…" />;
  }

  if (isEdit && (entryQuery.isError || !entryQuery.data)) {
    return (
      <ErrorState
        title="无法载入日记"
        message={entryQuery.error ? getApiErrorMessage(entryQuery.error) : '日记不存在或已被删除'}
        onRetry={() => void entryQuery.refetch()}
      />
    );
  }

  const categories = categoriesQuery.data ?? [];
  const templates = templatesQuery.data ?? [];
  const templateSampleDate = entryDate || fallbackToday;

  return (
    <div>
      <PageHeader
        eyebrow={isEdit ? 'EDITOR//REVISE' : 'EDITOR//NEW'}
        title={isEdit ? '编辑日记' : '写日记'}
        description={
          isEdit
            ? '修改会同步到统计与向量索引。'
            : '支持 Markdown、公式、代码块与提示块；内容会自动保存为本地草稿。'
        }
        backLink={{
          to: isEdit && id ? `/diary/${id}` : '/diary',
          label: isEdit ? '返回日记详情' : '返回日记时间线',
        }}
      />

      {pendingDraft && (
        <div className="notice notice-warning mb-4" role="status">
          <RotateCcw size={18} aria-hidden="true" />
          <div className="flex-1">
            <div className="notice-title">发现一份未完成的本地草稿</div>
            <div>
              保存于 {new Date(pendingDraft.updatedAt).toLocaleString('zh-CN')}，可以恢复它继续编辑，或丢弃后重新开始。
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={restoreDraft}>
                恢复草稿
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={discardDraft}>
                丢弃草稿
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="editor-sticky-bar">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="mono text-xs" style={{ color: dirty ? 'var(--warning)' : 'var(--text-dim)' }}>
            {dirty ? '● 有未保存的修改' : '○ 当前内容已保存'}
          </span>
          {saveMutation.isError && (
            <span className="text-xs" style={{ color: 'var(--danger)' }} role="alert">
              {getApiErrorMessage(saveMutation.error)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setTemplateModalOpen(true)}
            disabled={saveMutation.isPending}
          >
            <FileText size={16} aria-hidden="true" />
            使用模板
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? <span className="spinner" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
            {saveMutation.isPending ? '保存中…' : '保存日记'}
          </button>
        </div>
      </div>

      <form
        className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]"
        onSubmit={(event) => {
          event.preventDefault();
          saveMutation.mutate();
        }}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <section className="panel panel-pad flex flex-col gap-3" aria-label="日记元信息">
            <label className="field">
              <span className="field-label">标题（可选）</span>
              <input
                className="input"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  markEdited();
                }}
                placeholder="给今天起个标题…"
                maxLength={120}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field">
                <span className="field-label">日记日期</span>
                <input
                  type="date"
                  className="input"
                  value={entryDate}
                  onChange={(event) => {
                    setEntryDate(event.target.value);
                    dateInitializedRef.current = true;
                    markEdited();
                  }}
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">主要分类</span>
                <select
                  className="select"
                  value={categoryId}
                  onChange={(event) => {
                    setCategoryId(event.target.value);
                    setCategoryTouched(true);
                    markEdited();
                  }}
                  disabled={categoriesQuery.isLoading}
                  required
                >
                  {!categoryId && <option value="">请选择分类</option>}
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="field">
              <span className="field-label">
                标签
                <span className="field-hint">
                  {tags.length}/{MAX_TAGS} · 回车或逗号添加
                </span>
              </span>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span key={tag} className="tag-chip">
                      #{tag}
                      <button
                        type="button"
                        className="tag-chip-remove"
                        aria-label={`移除标签 ${tag}`}
                        onClick={() => {
                          setTags(tags.filter((item) => item !== tag));
                          markEdited();
                        }}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  className="input"
                  value={tagInput}
                  onChange={(event) => setTagInput(event.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder="例如：复盘、工作、灵感"
                  maxLength={MAX_TAG_LENGTH}
                  aria-label="添加标签"
                />
                <button type="button" className="btn btn-secondary" onClick={addTag}>
                  <Plus size={17} aria-hidden="true" />
                  添加
                </button>
              </div>
            </div>
          </section>

          <section aria-label="Markdown 正文编辑">
            <MarkdownEditor
              value={content}
              onChange={(value) => {
                setContent(value);
                markEdited();
              }}
            />
          </section>

          <div className="flex justify-end gap-2">
            <Link
              to={isEdit && id ? `/diary/${id}` : '/diary'}
              className="btn btn-ghost no-underline"
            >
              取消
            </Link>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? <span className="spinner" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
              {saveMutation.isPending ? '保存中…' : '保存日记'}
            </button>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <AiAssistPanel
            title={title}
            content={content}
            disabled={saveMutation.isPending}
            onReplaceContent={handleAiReplaceContent}
            onAppendContent={handleAiAppendContent}
            onApplyClassification={handleApplyClassification}
          />

          <section className="panel panel-pad" aria-label="Markdown 提示">
            <h2 className="section-title mb-2">Markdown 提示</h2>
            <ul className="muted m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm">
              <li>支持 GFM 表格、任务列表、删除线与自动链接。</li>
              <li>行内公式使用 $...$，代码块使用三个反引号。</li>
              <li>输入 &gt; [!NOTE] 可创建提示块，也支持 TIP / WARNING / IMPORTANT。</li>
              <li>草稿保存在浏览器本地；保存成功后自动清除。</li>
            </ul>
          </section>

          <section className="panel panel-pad" aria-label="草稿操作">
            <h2 className="section-title mb-2">草稿</h2>
            <p className="field-hint m-0 mb-2">
              {dirty ? '当前修改将在 0.5 秒后自动写入本地草稿。' : '修改内容后会自动保存本地草稿。'}
            </p>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => {
                useDraftStore.getState().clearDraft(draftKey);
                toast.info('已清除本地草稿', '当前页面内容保持不变，保存后会重新写入日记。');
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              清除本地草稿
            </button>
          </section>
        </aside>
      </form>

      <Modal
        open={templateModalOpen}
        onOpenChange={setTemplateModalOpen}
        title="选择日记模板"
        description="选择后会将模板内容按当前日期渲染并插入正文；内置模板只读，可在模板管理页复制并自定义。"
        wide
        footer={
          <>
            <Link to="/templates" className="btn btn-ghost no-underline">
              管理模板
            </Link>
            <button type="button" className="btn btn-secondary" onClick={() => setTemplateModalOpen(false)}>
              关闭
            </button>
          </>
        }
      >
        {templatesQuery.isLoading ? (
          <LoadingState compact label="正在加载模板…" />
        ) : templatesQuery.isError ? (
          <ErrorState
            title="模板加载失败"
            message={getApiErrorMessage(templatesQuery.error)}
            onRetry={() => void templatesQuery.refetch()}
          />
        ) : templates.length === 0 ? (
          <p className="muted m-0 text-sm">暂无可用模板。</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((template) => {
              const rendered = renderTemplate(template.content, {
                date: templateSampleDate,
                time: formatTimeHHmm(),
              });
              return (
                <article key={template.id} className="template-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{template.name}</strong>
                    <span className={template.isBuiltin ? 'badge badge-info' : 'badge badge-accent'}>
                      {template.isBuiltin ? '内置' : '自定义'}
                    </span>
                  </div>
                  {template.description && <p className="field-hint m-0">{template.description}</p>}
                  <p className="entry-card-excerpt m-0">{getMarkdownExcerpt(rendered, 76)}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm mt-auto w-fit"
                    onClick={() => handleSelectTemplate(template)}
                  >
                    <PenLine size={15} aria-hidden="true" />
                    使用此模板
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(templateToApply)}
        onOpenChange={(open) => {
          if (!open) setTemplateToApply(null);
        }}
        title={templateToApply ? `正文已有内容，如何使用「${templateToApply.template.name}」？` : '使用模板'}
        description="请选择追加到当前正文末尾，或覆盖当前正文内容。"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setTemplateToApply(null)}>
              取消
            </button>
            {templateToApply && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => applyTemplateContent(templateToApply.template, templateToApply.rendered, 'append')}
                >
                  追加到末尾
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => applyTemplateContent(templateToApply.template, templateToApply.rendered, 'overwrite')}
                >
                  覆盖当前内容
                </button>
              </>
            )}
          </>
        }
      >
        {templateToApply && (
          <div className="template-preview">
            <MarkdownView content={templateToApply.rendered} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="有未保存的修改"
        description="离开后，当前修改会保留为本地草稿，但不会保存到服务端。确定要离开吗？"
        confirmLabel="放弃并离开"
        cancelLabel="留在本页"
        danger
        onCancel={() => {
          if (blocker.state === 'blocked') blocker.reset();
        }}
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed();
        }}
      />
    </div>
  );
}
