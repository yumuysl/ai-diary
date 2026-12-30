import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bot, Copy, RefreshCw, Sparkles, Tags, Wand2 } from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import type {
  AiAction,
  AiStatusResponse,
  ClassificationSuggestion,
} from '@ai-diary/shared';
import { api } from '../lib/api';
import { queryKeys } from '../lib/query-keys';
import { toast } from '../stores/toast-store';
import { MarkdownView } from './MarkdownView';

type AiResult =
  | { kind: 'assist'; action: AiAction; text: string }
  | { kind: 'classification'; suggestion: ClassificationSuggestion }
  | null;

const ACTION_LABELS: Record<AiAction, string> = {
  polish: '润色',
  continue: '续写',
  summarize: '摘要',
};

interface AiAssistPanelProps {
  title: string;
  content: string;
  disabled?: boolean;
  onReplaceContent: (text: string) => void;
  onAppendContent: (text: string) => void;
  onApplyClassification: (suggestion: ClassificationSuggestion) => void;
}

export function AiAssistPanel({
  title,
  content,
  disabled = false,
  onReplaceContent,
  onAppendContent,
  onApplyClassification,
}: AiAssistPanelProps) {
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [result, setResult] = useState<AiResult>(null);
  const [error, setError] = useState<string | null>(null);

  const statusQuery = useQuery<AiStatusResponse>({
    queryKey: queryKeys.aiStatus,
    queryFn: () => api.ai.status(),
    staleTime: 30_000,
  });

  const status = statusQuery.data;
  const hasContent = content.trim().length > 0;
  const hasAnyInput = hasContent || title.trim().length > 0;
  const busy = loadingAction !== null || disabled;

  const runAssist = async (action: AiAction) => {
    if (!hasContent) {
      toast.info('请先输入正文内容');
      return;
    }
    setLoadingAction(action);
    setError(null);
    setResult(null);
    try {
      const response = await api.ai.assist({ action, title: title.trim() || undefined, content });
      setResult({ kind: 'assist', action, text: response.result });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const runSuggestClassification = async () => {
    if (!hasAnyInput) {
      toast.info('请先输入标题或正文');
      return;
    }
    setLoadingAction('classify');
    setError(null);
    setResult(null);
    try {
      const suggestion = await api.ai.suggestClassification({
        title: title.trim() || undefined,
        content,
      });
      setResult({ kind: 'classification', suggestion });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const copyResult = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('已复制到剪贴板');
    } catch {
      toast.error('复制失败，请手动选择文本复制');
    }
  };

  return (
    <section className="ai-panel" aria-labelledby="ai-assist-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ai-assist-heading" className="section-title inline-flex items-center gap-2">
          <Sparkles size={18} style={{ color: 'var(--accent-2)' }} aria-hidden="true" />
          AI 写作辅助
        </h2>
        {statusQuery.isFetching && <span className="spinner" aria-label="正在检查 AI 状态" />}
      </div>

      {statusQuery.isLoading ? (
        <p className="muted mt-2 mb-0 text-sm">正在检查 AI 配置…</p>
      ) : statusQuery.isError ? (
        <div className="notice notice-warning mt-3">
          <RefreshCw size={18} aria-hidden="true" />
          <div>
            <div className="notice-title">无法读取 AI 状态</div>
            <div>{getApiErrorMessage(statusQuery.error)}</div>
            <button
              type="button"
              className="btn btn-secondary btn-sm mt-2"
              onClick={() => void statusQuery.refetch()}
            >
              重试
            </button>
          </div>
        </div>
      ) : !status?.chatConfigured ? (
        <div className="notice notice-info mt-3">
          <Bot size={18} aria-hidden="true" />
          <div>
            <div className="notice-title">尚未配置 AI 对话服务</div>
            <div>
              在设置页填写 API Key 与模型名称后，即可使用润色、续写、摘要与分类建议。
            </div>
            <Link to="/settings#ai" className="btn btn-secondary btn-sm mt-2 no-underline">
              前往配置 AI
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="field-hint mt-1 mb-2">
            AI 生成内容只会显示在下方，不会自动覆盖正文，需由你确认后应用。
          </p>
          <div className="flex flex-wrap gap-2">
            {(['polish', 'continue', 'summarize'] as AiAction[]).map((action) => (
              <button
                key={action}
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy || !hasContent}
                onClick={() => void runAssist(action)}
              >
                {loadingAction === action ? (
                  <span className="spinner" aria-hidden="true" />
                ) : action === 'polish' ? (
                  <Wand2 size={15} aria-hidden="true" />
                ) : action === 'summarize' ? (
                  <Bot size={15} aria-hidden="true" />
                ) : (
                  <Sparkles size={15} aria-hidden="true" />
                )}
                {ACTION_LABELS[action]}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy || !hasAnyInput}
              onClick={() => void runSuggestClassification()}
            >
              {loadingAction === 'classify' ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <Tags size={15} aria-hidden="true" />
              )}
              建议分类
            </button>
          </div>

          {loadingAction && (
            <p className="muted mt-3 mb-0 inline-flex items-center gap-2 text-sm" role="status">
              <span className="spinner" aria-hidden="true" />
              {loadingAction === 'classify' ? '正在分析分类与标签…' : `正在生成${ACTION_LABELS[loadingAction as AiAction]}建议…`}
            </p>
          )}

          {error && (
            <div className="notice notice-danger mt-3" role="alert">
              <div>
                <div className="notice-title">AI 请求失败</div>
                <div>{error}</div>
              </div>
            </div>
          )}

          {result?.kind === 'assist' && (
            <div className="ai-result">
              <div className="mono mb-2 text-xs dim">AI {ACTION_LABELS[result.action]}建议</div>
              <MarkdownView content={result.text} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={disabled}
                  onClick={() => {
                    onReplaceContent(result.text);
                    setResult(null);
                    toast.success('已用 AI 建议替换正文，记得保存');
                  }}
                >
                  替换正文
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={disabled}
                  onClick={() => {
                    onAppendContent(result.text);
                    setResult(null);
                    toast.success('已追加到正文末尾，记得保存');
                  }}
                >
                  追加到末尾
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void copyResult(result.text)}
                >
                  <Copy size={15} aria-hidden="true" />
                  复制
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResult(null)}>
                  放弃
                </button>
              </div>
            </div>
          )}

          {result?.kind === 'classification' && (
            <div className="ai-result">
              <div className="mono mb-2 text-xs dim">AI 分类建议</div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge badge-accent">建议分类：{result.suggestion.categoryName}</span>
                {result.suggestion.tags.map((tag) => (
                  <span key={tag} className="tag-chip">
                    #{tag}
                  </span>
                ))}
              </div>
              <p className="muted mt-2 mb-0 text-sm">{result.suggestion.reason}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={disabled}
                  onClick={() => {
                    onApplyClassification(result.suggestion);
                    setResult(null);
                    toast.success('已应用分类建议，记得保存');
                  }}
                >
                  <Tags size={15} aria-hidden="true" />
                  应用建议
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResult(null)}>
                  放弃
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
