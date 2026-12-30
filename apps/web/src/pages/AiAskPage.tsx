import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Database,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import type { AiStatusResponse, AskResponse } from '@ai-diary/shared';
import { MarkdownView } from '../components/MarkdownView';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { formatDateWithWeekday } from '../lib/format';
import { queryKeys } from '../lib/query-keys';

const EXAMPLE_QUESTIONS = [
  '我最近一次感到焦虑是什么时候？当时是怎么处理的？',
  '回顾一下我今年在学习上投入了哪些事情。',
  '我最近一次觉得很有成就感是什么事？',
];

export function AiAskPage() {
  const [question, setQuestion] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const statusQuery = useQuery<AiStatusResponse>({
    queryKey: queryKeys.aiStatus,
    queryFn: () => api.ai.status(),
    refetchInterval: (query) => (query.state.data?.reindexing ? 1500 : false),
  });

  const status = statusQuery.data;
  const rangeInvalid = Boolean(from && to && from > to);
  const canAsk = Boolean(status?.semanticReady) && !asking && question.trim().length > 0 && !rangeInvalid;

  const handleAsk = async (overrideQuestion?: string) => {
    const finalQuestion = (overrideQuestion ?? question).trim();
    if (!finalQuestion) return;
    if (rangeInvalid) {
      setError('开始日期不能晚于结束日期');
      return;
    }
    setAsking(true);
    setError(null);
    try {
      const response = await api.ai.ask({
        question: finalQuestion,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      });
      setResult(response);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setResult(null);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="AI//MEMORY-QUERY"
        title="AI 问日记"
        description="通过 Milvus 语义检索你的日记片段，再由大模型基于这些片段回答，并附上来源引用。"
        actions={
          <Link to="/settings#ai" className="btn btn-secondary">
            <Settings size={17} aria-hidden="true" />
            AI 与索引设置
          </Link>
        }
      />

      {statusQuery.isLoading ? (
        <LoadingState label="正在检查 AI 与向量索引状态…" />
      ) : statusQuery.isError || !status ? (
        <ErrorState
          title="无法读取 AI 状态"
          message={getApiErrorMessage(statusQuery.error)}
          onRetry={() => void statusQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-5">
          <section className="panel panel-pad" aria-label="AI 与索引状态">
            <div className="panel-header">
              <h2 className="section-title">服务状态</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void statusQuery.refetch()}
                disabled={statusQuery.isFetching}
              >
                {statusQuery.isFetching ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <RefreshCw size={15} aria-hidden="true" />
                )}
                刷新状态
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className={status.chatConfigured ? 'badge badge-success' : 'badge badge-warning'}>
                Chat {status.chatConfigured ? '已配置' : '未配置'}
              </span>
              <span
                className={status.embeddingConfigured ? 'badge badge-success' : 'badge badge-warning'}
              >
                Embedding {status.embeddingConfigured ? '已配置' : '未配置'}
              </span>
              <span className={status.milvus.connected ? 'badge badge-success' : 'badge badge-danger'}>
                {status.milvus.connected ? (
                  <Wifi size={13} aria-hidden="true" />
                ) : (
                  <WifiOff size={13} aria-hidden="true" />
                )}
                Milvus {status.milvus.connected ? '在线' : '离线'}
              </span>
              <span className="badge">
                <Database size={13} aria-hidden="true" />
                集合 {status.milvus.collection}
                {status.milvus.dimension ? ` · ${status.milvus.dimension} 维` : ''}
              </span>
              <span className="badge badge-info">
                已索引 {status.index.indexed} / {status.index.total}
                {status.index.failed > 0 ? ` · 失败 ${status.index.failed}` : ''}
                {status.index.skipped > 0 ? ` · 未索引 ${status.index.skipped}` : ''}
              </span>
            </div>

            {status.reindexing && (
              <div className="notice notice-info mt-3" role="status">
                <span className="spinner" aria-hidden="true" />
                <div>
                  <div className="notice-title">正在重建向量索引</div>
                  <div>完成后会自动刷新状态，你也可以留在本页等待。</div>
                </div>
              </div>
            )}

            {!status.reindexing && status.needsReindex && (
              <div className="notice notice-warning mt-3" role="alert">
                <div>
                  <div className="notice-title">需要重建向量索引</div>
                  <div>
                    Embedding 配置已变更，或索引维度与 Milvus 集合不一致。请前往 AI 设置点击“重建全部索引”后再提问。
                  </div>
                  <Link to="/settings#ai" className="btn btn-secondary btn-sm mt-2 no-underline">
                    前往重建索引
                  </Link>
                </div>
              </div>
            )}

            {!status.reindexing && !status.needsReindex && (!status.chatConfigured || !status.embeddingConfigured) && (
              <div className="notice notice-warning mt-3">
                <div>
                  <div className="notice-title">AI 问答尚未就绪</div>
                  <div>
                    还需要配置：
                    {[
                      !status.chatConfigured ? 'Chat API Key 与对话模型' : null,
                      !status.embeddingConfigured ? 'Embedding 模型' : null,
                    ]
                      .filter(Boolean)
                      .join('、')}
                    。填写后即可使用写作辅助与 AI 问日记。
                  </div>
                  <Link to="/settings#ai" className="btn btn-secondary btn-sm mt-2 no-underline">
                    前往配置 AI
                  </Link>
                </div>
              </div>
            )}

            {!status.reindexing &&
              status.chatConfigured &&
              status.embeddingConfigured &&
              (!status.milvus.connected || !status.milvus.collectionExists) && (
                <div className="notice notice-danger mt-3" role="alert">
                  <div>
                    <div className="notice-title">向量服务暂不可用</div>
                    <div>
                      {status.milvus.detail ?? '无法连接 Milvus 或集合不存在，请确认容器正在运行。'}
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm mt-2"
                      onClick={() => void statusQuery.refetch()}
                    >
                      重试连接
                    </button>
                  </div>
                </div>
              )}

            {status.lastReindexError && (
              <div className="notice notice-danger mt-3" role="alert">
                <div>
                  <div className="notice-title">上次重建索引出现问题</div>
                  <div>{status.lastReindexError}</div>
                </div>
              </div>
            )}
          </section>

          <section className="panel panel-strong panel-pad" aria-labelledby="ask-form-heading">
            <div className="panel-header">
              <div>
                <h2 id="ask-form-heading" className="section-title inline-flex items-center gap-2">
                  <Sparkles size={19} style={{ color: 'var(--accent-2)' }} aria-hidden="true" />
                  向过去的自己提问
                </h2>
                <p className="field-hint m-0 mt-1">
                  回答只会基于检索到的日记内容生成；找不到相关记录时会明确告诉你，而不是编造。
                </p>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap gap-2" aria-label="示例问题">
              {EXAMPLE_QUESTIONS.map((example) => (
                <button
                  key={example}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setQuestion(example)}
                  disabled={asking}
                >
                  {example}
                </button>
              ))}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleAsk();
              }}
              className="flex flex-col gap-3"
            >
              <label className="field">
                <span className="field-label">你的问题</span>
                <textarea
                  className="textarea"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="例如：我最近一次感到焦虑是什么时候？当时是怎么处理的？"
                  maxLength={2000}
                  rows={3}
                  disabled={asking}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field">
                  <span className="field-label">限定开始日期（可选）</span>
                  <input
                    type="date"
                    className="input"
                    value={from}
                    max={to || undefined}
                    onChange={(event) => setFrom(event.target.value)}
                    disabled={asking}
                  />
                </label>
                <label className="field">
                  <span className="field-label">限定结束日期（可选）</span>
                  <input
                    type="date"
                    className="input"
                    value={to}
                    min={from || undefined}
                    onChange={(event) => setTo(event.target.value)}
                    disabled={asking}
                  />
                </label>
              </div>

              {rangeInvalid && (
                <p className="notice notice-warning m-0" role="alert">
                  开始日期不能晚于结束日期。
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="field-hint">
                  {status.semanticReady
                    ? '语义检索已就绪，将检索最相关的日记片段作为回答依据。'
                    : '完成上方提示的配置或修复后即可提问。'}
                </span>
                <button type="submit" className="btn btn-primary" disabled={!canAsk}>
                  {asking ? <span className="spinner" aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
                  {asking ? '正在检索与思考…' : '提问'}
                </button>
              </div>
            </form>
          </section>

          {asking && <LoadingState label="正在通过 Milvus 检索日记并组织回答，请稍候…" />}

          {error && (
            <div className="notice notice-danger" role="alert">
              <div>
                <div className="notice-title">提问失败</div>
                <div>{error}</div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm mt-2"
                  onClick={() => void handleAsk()}
                  disabled={asking || !canAsk}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {result && !asking && (
            <section className="panel panel-pad" aria-labelledby="answer-heading">
              <div className="panel-header">
                <h2 id="answer-heading" className="section-title">
                  回答
                </h2>
                <span className={result.grounded ? 'badge badge-success' : 'badge badge-warning'}>
                  {result.grounded ? `基于 ${result.sources.length} 篇日记` : '未找到相关日记'}
                </span>
              </div>

              <div className="ai-result mt-0">
                <MarkdownView content={result.answer} />
              </div>

              {result.sources.length > 0 && (
                <div className="mt-5">
                  <h3 className="section-title mb-3">来源引用</h3>
                  <div className="flex flex-col gap-3">
                    {result.sources.map((source, index) => (
                      <Link
                        key={source.entryId}
                        to={`/diary/${source.entryId}`}
                        className="panel-subtle block p-3 no-underline transition-transform hover:-translate-y-0.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="badge badge-accent">来源 {index + 1}</span>
                          <span className="text-xs muted">{formatDateWithWeekday(source.entryDate)}</span>
                        </div>
                        <div className="mt-1.5 font-bold" style={{ color: 'var(--text)' }}>
                          {source.title?.trim() || '无题日记'}
                        </div>
                        <p className="entry-card-excerpt mt-1">{source.excerpt}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
