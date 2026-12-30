import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Save,
  Sparkles,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import type {
  AiConnectionTestResult,
  AiSettingsDto,
  AiSettingsUpdatePayload,
  AiStatusResponse,
  EmbeddingMode,
} from '@ai-diary/shared';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { queryKeys } from '../../lib/query-keys';
import { toast } from '../../stores/toast-store';
import { ErrorState, LoadingState } from '../StateViews';

const PRESETS = [
  { label: 'OpenAI', url: 'https://api.openai.com/v1' },
  { label: 'DeepSeek', url: 'https://api.deepseek.com/v1' },
  { label: 'Ollama 本地', url: 'http://127.0.0.1:11434/v1' },
];

function TestResultLine({
  title,
  result,
}: {
  title: string;
  result: { ok: boolean; message: string; latencyMs: number | null };
}) {
  return (
    <div className={cn('notice', result.ok ? 'notice-success' : 'notice-danger')}>
      {result.ok ? (
        <CheckCircle2 size={18} aria-hidden="true" />
      ) : (
        <XCircle size={18} aria-hidden="true" />
      )}
      <div>
        <div className="notice-title">{title}</div>
        <div>
          {result.message}
          {result.latencyMs !== null && ` · ${result.latencyMs} ms`}
        </div>
      </div>
    </div>
  );
}

function AiSettingsForm({
  settings,
  status,
  statusQuery,
  onRefreshStatus,
}: {
  settings: AiSettingsDto;
  status: AiStatusResponse | undefined;
  statusQuery: { isLoading: boolean; isError: boolean; error: unknown; isFetching: boolean };
  onRefreshStatus: () => void;
}) {
  const queryClient = useQueryClient();
  const [chatBaseUrl, setChatBaseUrl] = useState(settings.chat.baseUrl || 'https://api.openai.com/v1');
  const [chatModel, setChatModel] = useState(settings.chat.model);
  const [chatApiKey, setChatApiKey] = useState('');
  const [clearChatKey, setClearChatKey] = useState(false);
  const [embeddingMode, setEmbeddingMode] = useState<EmbeddingMode>(settings.embedding.mode);
  const [embeddingBaseUrl, setEmbeddingBaseUrl] = useState(settings.embedding.baseUrl);
  const [embeddingModel, setEmbeddingModel] = useState(settings.embedding.model);
  const [embeddingApiKey, setEmbeddingApiKey] = useState('');
  const [clearEmbeddingKey, setClearEmbeddingKey] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: AiSettingsUpdatePayload = {
        chatBaseUrl: chatBaseUrl.trim(),
        chatModel: chatModel.trim() || null,
        embeddingMode,
        embeddingModel: embeddingModel.trim() || null,
      };
      if (embeddingMode === 'custom') {
        payload.embeddingBaseUrl = embeddingBaseUrl.trim() || null;
      }
      if (chatApiKey.trim()) payload.chatApiKey = chatApiKey.trim();
      if (clearChatKey) payload.clearChatApiKey = true;
      if (embeddingMode === 'custom' && embeddingApiKey.trim()) {
        payload.embeddingApiKey = embeddingApiKey.trim();
      }
      if (clearEmbeddingKey) payload.clearEmbeddingApiKey = true;
      return api.settings.updateAi(payload);
    },
    onSuccess: async () => {
      setFormError(null);
      setChatApiKey('');
      setEmbeddingApiKey('');
      setClearChatKey(false);
      setClearEmbeddingKey(false);
      setTestResult(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.aiSettings }),
        queryClient.invalidateQueries({ queryKey: queryKeys.aiStatus }),
      ]);
      toast.success('AI 配置已保存', 'API Key 仅以加密形式保存在服务端');
    },
    onError: (error: unknown) => {
      const message = getApiErrorMessage(error);
      setFormError(message);
      toast.error('保存 AI 配置失败', message);
    },
  });

  const testMutation = useMutation({
    mutationFn: () => api.settings.testAi(),
    onSuccess: (result) => {
      setTestResult(result);
    },
    onError: (error: unknown) => {
      toast.error('测试连接失败', getApiErrorMessage(error));
    },
  });

  const reindexMutation = useMutation({
    mutationFn: () => api.ai.reindex(),
    onSuccess: async (response) => {
      toast.success('开始重建索引', response.message);
      await queryClient.invalidateQueries({ queryKey: queryKeys.aiStatus });
    },
    onError: (error: unknown) => {
      toast.error('无法重建索引', getApiErrorMessage(error));
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="notice notice-info">
        <Sparkles size={18} aria-hidden="true" />
        <div>
          <div className="notice-title">隐私与密钥安全</div>
          启用 AI 或向量索引后，日记文本会发送给你配置的模型服务商。API Key 使用 AES-256-GCM
          加密保存在服务端，任何接口都不会返回明文。
        </div>
      </div>

      {formError && (
        <div className="notice notice-danger" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div>{formError}</div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel-subtle p-4" aria-labelledby="chat-config-heading">
          <h3 id="chat-config-heading" className="section-title mb-1">
            对话模型（Chat）
          </h3>
          <p className="field-hint m-0 mb-3">
            用于写作辅助、分类建议与 AI 问答。填写 API Key 和模型名称即可使用写作 AI。
          </p>

          <div className="flex flex-col gap-3">
            <div className="field">
              <span className="field-label">服务商预设</span>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={cn('segment-btn', chatBaseUrl === preset.url && 'active')}
                    onClick={() => setChatBaseUrl(preset.url)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span className="field-label">Base URL</span>
              <input
                className="input"
                value={chatBaseUrl}
                onChange={(event) => setChatBaseUrl(event.target.value)}
                placeholder="https://api.openai.com/v1"
                inputMode="url"
                autoComplete="off"
              />
              <span className="field-hint">兼容 OpenAI Chat Completions 协议，可使用默认地址或自定义端点。</span>
            </label>

            <label className="field">
              <span className="field-label">API Key</span>
              <input
                type="password"
                className="input"
                value={chatApiKey}
                onChange={(event) => {
                  setChatApiKey(event.target.value);
                  if (event.target.value) setClearChatKey(false);
                }}
                placeholder={
                  settings.chat.hasApiKey
                    ? `已保存：${settings.chat.apiKeyMasked ?? '****'}（留空保持不变）`
                    : '填写 API Key'
                }
                autoComplete="new-password"
              />
              {settings.chat.hasApiKey && (
                <label className="checkbox-line">
                  <input
                    type="checkbox"
                    checked={clearChatKey}
                    onChange={(event) => setClearChatKey(event.target.checked)}
                  />
                  保存时清除已保存的 Chat API Key
                </label>
              )}
            </label>

            <label className="field">
              <span className="field-label">模型名称</span>
              <input
                className="input"
                value={chatModel}
                onChange={(event) => setChatModel(event.target.value)}
                placeholder="例如 gpt-4o-mini / deepseek-chat"
                maxLength={120}
                autoComplete="off"
              />
            </label>
          </div>
        </section>

        <section className="panel-subtle p-4" aria-labelledby="embedding-config-heading">
          <h3 id="embedding-config-heading" className="section-title mb-1">
            Embedding 模型（用于 Milvus 向量索引与 AI 问日记）
          </h3>
          <p className="field-hint m-0 mb-3">
            将日记切分为片段并生成向量写入 Milvus。仅配置 Chat 时写作辅助可用，但 AI 问日记需要 Embedding。
          </p>

          <div className="flex flex-col gap-3">
            <div className="field">
              <span className="field-label">服务来源</span>
              <div className="segmented" role="group" aria-label="Embedding 服务来源">
                <button
                  type="button"
                  className={cn('segment-btn', embeddingMode === 'reuse' && 'active')}
                  aria-pressed={embeddingMode === 'reuse'}
                  onClick={() => setEmbeddingMode('reuse')}
                >
                  复用对话服务
                </button>
                <button
                  type="button"
                  className={cn('segment-btn', embeddingMode === 'custom' && 'active')}
                  aria-pressed={embeddingMode === 'custom'}
                  onClick={() => setEmbeddingMode('custom')}
                >
                  独立服务
                </button>
              </div>
              <span className="field-hint">
                {embeddingMode === 'reuse'
                  ? '复用上方 Chat 的 Base URL 与 API Key。若服务商（如部分 DeepSeek 端点）不提供 Embedding，请切换为独立服务。'
                  : '为 Embedding 单独配置 Base URL 与 API Key；留空时仍会回退使用对话服务配置。'}
              </span>
            </div>

            {embeddingMode === 'custom' && (
              <>
                <label className="field">
                  <span className="field-label">Embedding Base URL</span>
                  <input
                    className="input"
                    value={embeddingBaseUrl}
                    onChange={(event) => setEmbeddingBaseUrl(event.target.value)}
                    placeholder="https://api.openai.com/v1"
                    inputMode="url"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span className="field-label">Embedding API Key</span>
                  <input
                    type="password"
                    className="input"
                    value={embeddingApiKey}
                    onChange={(event) => {
                      setEmbeddingApiKey(event.target.value);
                      if (event.target.value) setClearEmbeddingKey(false);
                    }}
                    placeholder={
                      settings.embedding.hasApiKey
                        ? `已保存：${settings.embedding.apiKeyMasked ?? '****'}（留空保持不变）`
                        : '留空则复用 Chat API Key'
                    }
                    autoComplete="new-password"
                  />
                  {settings.embedding.hasApiKey && (
                    <label className="checkbox-line">
                      <input
                        type="checkbox"
                        checked={clearEmbeddingKey}
                        onChange={(event) => setClearEmbeddingKey(event.target.checked)}
                      />
                      保存时清除已保存的独立 Embedding 密钥
                    </label>
                  )}
                </label>
              </>
            )}

            <label className="field">
              <span className="field-label">Embedding 模型名称</span>
              <input
                className="input"
                value={embeddingModel}
                onChange={(event) => setEmbeddingModel(event.target.value)}
                placeholder="例如 text-embedding-3-small（留空则不启用向量索引）"
                maxLength={120}
                autoComplete="off"
              />
              <span className="field-hint">
                首次建立索引时会自动检测向量维度并写入 Milvus 集合；更换模型或服务地址后需要重建全部索引。
              </span>
            </label>
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
        >
          {saveMutation.isPending ? <span className="spinner" aria-hidden="true" /> : <Save size={17} aria-hidden="true" />}
          {saveMutation.isPending ? '保存中…' : '保存 AI 配置'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => testMutation.mutate()}
          disabled={testMutation.isPending}
          title="使用已保存的配置测试连接"
        >
          {testMutation.isPending ? <span className="spinner" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
          {testMutation.isPending ? '测试中…' : '测试连接（已保存配置）'}
        </button>
        <span className="field-hint">修改后请先保存，再测试连接。</span>
      </div>

      {testResult && (
        <div className="flex flex-col gap-2" aria-live="polite">
          <TestResultLine title="Chat 连接测试" result={testResult.chat} />
          {testResult.embedding && (
            <TestResultLine title="Embedding 连接测试" result={testResult.embedding} />
          )}
        </div>
      )}

      <section className="dashed-divider pt-4" aria-labelledby="index-status-heading">
        <div className="panel-header">
          <div>
            <h3 id="index-status-heading" className="section-title">
              Milvus 向量索引状态
            </h3>
            <p className="field-hint m-0 mt-1">
              集合名固定为 <code>ai_diary</code>（Milvus 仅允许字母、数字与下划线），用于日记片段的语义检索。
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onRefreshStatus}
            disabled={statusQuery.isFetching}
          >
            {statusQuery.isFetching ? <span className="spinner" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
            刷新状态
          </button>
        </div>

        {statusQuery.isLoading ? (
          <LoadingState compact label="正在读取索引状态…" />
        ) : statusQuery.isError || !status ? (
          <ErrorState
            title="索引状态读取失败"
            message={getApiErrorMessage(statusQuery.error)}
            onRetry={onRefreshStatus}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <span className={status.milvus.connected ? 'badge badge-success' : 'badge badge-danger'}>
                {status.milvus.connected ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
                Milvus {status.milvus.connected ? '在线' : '离线'}
              </span>
              <span className="badge">
                <Database size={13} aria-hidden="true" />
                集合 {status.milvus.collection} {status.milvus.collectionExists ? '已存在' : '不存在'}
                {status.milvus.dimension ? ` · ${status.milvus.dimension} 维` : ''}
              </span>
              <span className="badge badge-info">
                已索引 {status.index.indexed} / {status.index.total}
              </span>
              {status.index.pending > 0 && <span className="badge badge-info">待处理 {status.index.pending}</span>}
              {status.index.failed > 0 && <span className="badge badge-danger">失败 {status.index.failed}</span>}
              {status.index.skipped > 0 && <span className="badge">未索引 {status.index.skipped}</span>}
            </div>

            {status.milvus.detail && (
              <div className="notice notice-warning">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>{status.milvus.detail}</div>
              </div>
            )}

            {status.needsReindex && !status.reindexing && (
              <div className="notice notice-warning" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <div className="notice-title">需要重建索引</div>
                  Embedding 配置已变更或与集合维度不一致，点击“重建全部索引”后可恢复 AI 问日记。
                </div>
              </div>
            )}

            {status.reindexing && (
              <div className="notice notice-info" role="status">
                <span className="spinner" aria-hidden="true" />
                <div>
                  <div className="notice-title">正在重建全部索引</div>
                  状态会自动刷新；重建期间 AI 问日记暂时不可用。
                </div>
              </div>
            )}

            {status.lastReindexError && !status.reindexing && (
              <div className="notice notice-danger" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <div className="notice-title">上次重建索引失败</div>
                  {status.lastReindexError}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => reindexMutation.mutate()}
                disabled={
                  reindexMutation.isPending ||
                  status.reindexing ||
                  !status.embeddingConfigured ||
                  !status.milvus.connected
                }
              >
                {reindexMutation.isPending || status.reindexing ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <Database size={17} aria-hidden="true" />
                )}
                {status.reindexing ? '重建中…' : '重建全部索引'}
              </button>
              {!status.embeddingConfigured && (
                <span className="field-hint">请先配置并保存 Embedding 模型名称。</span>
              )}
              {status.lastReindexAt && (
                <span className="field-hint">
                  上次重建：{new Date(status.lastReindexAt).toLocaleString('zh-CN')}
                </span>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function AiSettingsPanel() {
  const settingsQuery = useQuery({
    queryKey: queryKeys.aiSettings,
    queryFn: () => api.settings.getAi(),
  });
  const statusQuery = useQuery<AiStatusResponse>({
    queryKey: queryKeys.aiStatus,
    queryFn: () => api.ai.status(),
    refetchInterval: (query) => (query.state.data?.reindexing ? 1500 : false),
  });

  if (settingsQuery.isLoading) return <LoadingState label="正在读取 AI 配置…" />;
  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <ErrorState
        title="AI 配置读取失败"
        message={getApiErrorMessage(settingsQuery.error)}
        onRetry={() => void settingsQuery.refetch()}
      />
    );
  }

  return (
    <AiSettingsForm
      settings={settingsQuery.data}
      status={statusQuery.data}
      statusQuery={statusQuery}
      onRefreshStatus={() => void statusQuery.refetch()}
    />
  );
}
