import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  History,
  LayoutTemplate,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { getApiErrorMessage } from '@ai-diary/api-client';
import { AiSettingsPanel } from '../components/settings/AiSettingsPanel';
import { AppearancePanel } from '../components/settings/AppearancePanel';
import { CategoriesPanel } from '../components/settings/CategoriesPanel';
import { GeneralPanel } from '../components/settings/GeneralPanel';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, LoadingState } from '../components/StateViews';
import { api } from '../lib/api';
import { queryKeys } from '../lib/query-keys';

function SectionHeading({
  code,
  title,
  description,
}: {
  code: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-4">
      <div className="eyebrow mb-1">{code}</div>
      <h2 className="section-title text-lg">{title}</h2>
      <p className="field-hint m-0 mt-1">{description}</p>
    </div>
  );
}

function HealthPanel() {
  const healthQuery = useQuery({
    queryKey: queryKeys.health,
    queryFn: () => api.health(),
    retry: 1,
  });

  return (
    <section id="status" className="settings-section panel panel-pad" aria-labelledby="status-heading">
      <div className="panel-header">
        <div>
          <div className="eyebrow mb-1">SYS//HEALTH</div>
          <h2 id="status-heading" className="section-title text-lg">
            服务状态
          </h2>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => void healthQuery.refetch()}
          disabled={healthQuery.isFetching}
        >
          {healthQuery.isFetching ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <RefreshCw size={15} aria-hidden="true" />
          )}
          刷新
        </button>
      </div>

      {healthQuery.isLoading ? (
        <LoadingState compact label="正在检查服务状态…" />
      ) : healthQuery.isError ? (
        <ErrorState
          title="健康检查失败"
          message={getApiErrorMessage(healthQuery.error)}
          onRetry={() => void healthQuery.refetch()}
        />
      ) : healthQuery.data ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                healthQuery.data.status === 'ok'
                  ? 'badge badge-success'
                  : healthQuery.data.status === 'degraded'
                    ? 'badge badge-warning'
                    : 'badge badge-danger'
              }
            >
              总体状态：{healthQuery.data.status === 'ok' ? '正常' : healthQuery.data.status === 'degraded' ? '降级运行' : '异常'}
            </span>
            <span className="field-hint">
              检查时间：{new Date(healthQuery.data.timestamp).toLocaleString('zh-CN')}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="stat-tile">
              <span className="stat-label">PostgreSQL</span>
              <span className="inline-flex items-center gap-2 font-bold">
                {healthQuery.data.services.database.status === 'up' ? (
                  <CheckCircle2 size={18} style={{ color: 'var(--success)' }} aria-hidden="true" />
                ) : (
                  <XCircle size={18} style={{ color: 'var(--danger)' }} aria-hidden="true" />
                )}
                {healthQuery.data.services.database.status === 'up' ? '在线' : '离线'}
                {healthQuery.data.services.database.latencyMs !== null && (
                  <span className="mono text-xs muted">
                    {healthQuery.data.services.database.latencyMs} ms
                  </span>
                )}
              </span>
              <span className="stat-hint">业务主库（Prisma），不可用时无法读写日记。</span>
              {healthQuery.data.services.database.detail && (
                <span className="text-xs" style={{ color: 'var(--danger)' }}>
                  {healthQuery.data.services.database.detail}
                </span>
              )}
            </div>

            <div className="stat-tile">
              <span className="stat-label">Milvus</span>
              <span className="inline-flex items-center gap-2 font-bold">
                {healthQuery.data.services.milvus.status === 'up' ? (
                  <CheckCircle2 size={18} style={{ color: 'var(--success)' }} aria-hidden="true" />
                ) : (
                  <XCircle size={18} style={{ color: 'var(--warning)' }} aria-hidden="true" />
                )}
                {healthQuery.data.services.milvus.status === 'up' ? '在线' : '离线'}
                {healthQuery.data.services.milvus.latencyMs !== null && (
                  <span className="mono text-xs muted">
                    {healthQuery.data.services.milvus.latencyMs} ms
                  </span>
                )}
              </span>
              <span className="stat-hint">向量检索库；离线时日记、模板与统计仍可使用，AI 问日记降级。</span>
              {healthQuery.data.services.milvus.detail && (
                <span className="text-xs" style={{ color: 'var(--warning)' }}>
                  {healthQuery.data.services.milvus.detail}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function SettingsPage() {
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) return undefined;
    const id = location.hash.slice(1);
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [location.hash]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="SYS//CONFIG"
        title="系统设置"
        description="配置 AI 服务、分类、外观与通用选项。API Key 只会加密保存在服务端。"
      />

      <nav className="flex flex-wrap gap-2" aria-label="设置快捷导航">
        <a href="#ai" className="btn btn-ghost btn-sm no-underline">
          AI 设置
        </a>
        <a href="#categories" className="btn btn-ghost btn-sm no-underline">
          分类管理
        </a>
        <a href="#appearance" className="btn btn-ghost btn-sm no-underline">
          外观主题
        </a>
        <a href="#general" className="btn btn-ghost btn-sm no-underline">
          通用设置
        </a>
        <a href="#status" className="btn btn-ghost btn-sm no-underline">
          服务状态
        </a>
      </nav>

      <section className="grid gap-2.5 sm:grid-cols-3" aria-label="更多功能入口">
        <Link to="/on-this-day" className="quick-link">
          <History size={20} aria-hidden="true" />
          <span>
            去年今日
            <small>回看去年同一天的记录</small>
          </span>
        </Link>
        <Link to="/templates" className="quick-link">
          <LayoutTemplate size={20} aria-hidden="true" />
          <span>
            模板管理
            <small>内置模板与自定义模板</small>
          </span>
        </Link>
        <Link to="/ai" className="quick-link">
          <Sparkles size={20} aria-hidden="true" />
          <span>
            AI 问日记
            <small>用 Milvus 语义检索回顾过去</small>
          </span>
        </Link>
      </section>

      <section id="ai" className="settings-section panel panel-pad" aria-labelledby="ai-settings-heading">
        <SectionHeading
          code="CONFIG//AI"
          title="AI 设置"
          description="填写 API Key 与大模型名称即可使用写作 AI；配置 Embedding 后启用 Milvus 语义索引与 AI 问日记。"
        />
        <AiSettingsPanel />
      </section>

      <section
        id="categories"
        className="settings-section panel panel-pad"
        aria-labelledby="categories-settings-heading"
      >
        <SectionHeading
          code="CONFIG//TAXONOMY"
          title="分类管理"
          description="维护日记的主要分类与颜色，它们直接决定饼图统计口径与分类展示。"
        />
        <CategoriesPanel />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          id="appearance"
          className="settings-section panel panel-pad"
          aria-labelledby="appearance-heading"
        >
          <SectionHeading
            code="CONFIG//DISPLAY"
            title="外观与主题"
            description="故障风视觉外壳 + 清晰正文；支持亮色、暗色、跟随系统与减弱动效。"
          />
          <AppearancePanel />
        </section>

        <section id="general" className="settings-section panel panel-pad" aria-labelledby="general-heading">
          <SectionHeading
            code="CONFIG//GENERAL"
            title="通用设置"
            description="时区影响“今天”、去年今日与年度热力图；日记日期本身按纯日期保存。"
          />
          <GeneralPanel />
        </section>
      </div>

      <HealthPanel />

      <p className="mono dim m-0 text-center text-xs">
        <Database size={12} className="mr-1 inline-block" aria-hidden="true" />
        GLITCH//DIARY v1.0 · React 19 + NestJS (Express) + Prisma/PostgreSQL + Milvus
      </p>
    </div>
  );
}
