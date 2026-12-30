# GLITCH//DIARY · AI 日记本

一个**移动端优先、故障风视觉、AI 驱动**的个人日记 Web 应用。服务端基于 **NestJS（Express 适配、ESM）+ Prisma/PostgreSQL + Milvus**，客户端基于 **React 19 + React Router + TanStack Query + Zustand + Axios + Tailwind CSS**，并为后续 React Native / Expo App 复用共享包与 API 做好准备。

- 需求文档：[docs/requirements.md](docs/requirements.md)
- 当前状态：v1 功能已实现并通过质量门禁与联调验证
- 项目根目录：`/home/yumumu/Projects/ai-diary`（直接在当前目录开发，无嵌套项目目录）

---

## 1. 功能特性

- **日记 CRUD**：新建、查看、编辑、删除；标题、Markdown 正文、日期、主要分类、标签；时间线筛选与分页；本地草稿自动保存与恢复；未保存离开拦截。
- **Markdown 及扩展**：GFM（表格、任务列表、删除线、自动链接）、代码块高亮、KaTeX 数学公式、`[!NOTE]` / `[!TIP]` / `[!WARNING]` / `[!IMPORTANT]` 提示块；编辑/预览双栏或移动端 Tab 切换；HTML 与危险链接安全过滤。
- **模板**：4 个内置只读模板（每日复盘、感恩日记、工作日志、自由随记）+ 自定义模板 CRUD；支持 `{{date}}`、`{{year}}`、`{{month}}`、`{{day}}`、`{{weekday}}`、`{{time}}` 占位符；内置模板可复制为自定义模板。
- **去年今日**：查看去年同月同日的全部日记；2 月 29 日回退到去年 2 月 28 日并提示；支持选择任意日期；首页回顾卡片。
- **统计**：年度热力图打卡（分级、年度总篇数、打卡天数、最长连续天数、点击某天查看当日统计）；分类饼图（当日/本周/本月/近 30 天/自定义）；分类管理及删除分类后日记自动归入“其他”。
- **AI 配置与能力**：
  - 设置页填写 API Key 与大模型名称即可使用写作辅助（润色/续写/摘要）与分类/标签建议。
  - 配置 Embedding 模型后，日记自动分块写入 Milvus；支持“AI 问日记”RAG 问答并附带来源引用。
  - **API Key 使用 AES-256-GCM 加密落库**，接口只返回掩码；服务端可测试连接；支持重建全部索引。
  - Milvus 或模型服务不可用时，日记 CRUD、模板、统计完全不受影响。
- **配置**：亮色 / 暗色 / 跟随系统主题（Zustand `persist` 持久化）；减弱故障动效；IANA 时区；分类管理；AI 设置。
- **UI/UX**：移动端优先（底部导航 + 中央新建按钮 + 编辑/预览 Tab）、桌面侧边栏；故障艺术外壳（扫描线、标题 RGB 偏移、错位阴影）+ 高对比实体内容卡片；按钮具备悬停/按下/聚焦/禁用状态与 ≥44px 触控目标；尊重 `prefers-reduced-motion`。

---

## 2. 技术栈

| 层级 | 选型 |
| --- | --- |
| Monorepo | pnpm workspace + TypeScript 5.9（strict） |
| Web | React 19、Vite 7、React Router 7、TanStack Query 5、Zustand 5、Axios、Tailwind CSS 4 |
| 编辑器 / Markdown | CodeMirror 6、react-markdown、remark-gfm、remark-math、rehype-katex、rehype-highlight、rehype-sanitize |
| 图表 | Recharts（饼图）+ 自研 SVG/CSS 热力图 |
| UI 原语 / 图标 | Radix Dialog、lucide-react |
| API | NestJS 12 + Express Adapter（`@nestjs/platform-express`），**原生 ESM**（`"type": "module"` + NodeNext） |
| 业务数据库 | PostgreSQL + Prisma ORM 6（`prisma migrate` / `prisma db seed`） |
| 向量数据库 | Milvus 2.6 + `@zilliz/milvus2-sdk-node` |
| AI 调用 | OpenAI 官方 Node SDK（支持自定义 OpenAI 兼容 Base URL） |
| 安全 / 日志 | Node AES-256-GCM、Helmet、Pino、Zod |
| 测试 | 全仓 Vitest；服务端集成测试使用 Supertest + 独立 PostgreSQL 测试库；前端 Testing Library + jsdom |

---

## 3. 目录结构

```text
/home/yumumu/Projects/ai-diary
├── apps/
│   ├── api/                     # NestJS + Express（ESM）服务端
│   │   ├── prisma/              # schema.prisma / migrations / seed.ts
│   │   ├── src/
│   │   │   ├── modules 对应目录：diary / categories / templates / stats /
│   │   │   │   settings / ai / milvus / health / prisma
│   │   │   ├── common/          # 错误、Zod 管道、异常过滤器、Pino 日志
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── test/                # API 集成测试与测试环境
│   └── web/                     # React 19 移动端优先 Web 客户端
│       ├── src/
│       │   ├── pages/           # 首页、时间线、编辑/详情、去年今日、统计、模板、AI、设置
│       │   ├── components/      # 布局、Markdown、编辑器、热力图、饼图、弹窗、设置面板
│       │   ├── stores/          # Zustand：主题、草稿、Toast
│       │   ├── lib/             # API、Query Keys、Hooks、格式化、失效工具
│       │   └── styles/index.css # 故障风设计令牌与组件样式
│       └── public/favicon.svg
├── packages/
│   ├── shared/                  # 领域类型、Zod schema、日期/模板/字数工具（前后端共用）
│   └── api-client/              # Axios 类型化 API SDK（可被 Web / 未来 RN 复用）
├── docs/requirements.md         # 需求文档
├── .env.example                 # 环境变量示例
├── eslint.config.js
├── pnpm-workspace.yaml
└── package.json
```

---

## 4. 环境要求与现有 Docker 服务

- Node.js ≥ 22（当前环境 v24.21.0），pnpm（当前 12.29.0）。
- **复用已有 Docker 容器**，本项目不会创建、重启或修改容器：
  - PostgreSQL：`127.0.0.1:5432`，项目专用数据库名 `ai-diary`；集成测试使用独立数据库 `ai_diary_test`。
  - Milvus：`127.0.0.1:19530`（健康检查 `9091`），Standalone 2.6.x。
- **Milvus 集合命名说明**：Milvus 只允许集合名包含字母、数字和下划线，需求中的逻辑名称 `ai-diary` 无法直接创建，因此实际集合名为 **`ai_diary`**（由 `MILVUS_COLLECTION=ai_diary` 指定）。API 启动时若集合不存在会自动创建（默认维度 1536，见 `MILVUS_DEFAULT_DIMENSION`）；配置真实 Embedding 模型并重建索引时会按实际向量维度调整。
- 当前工作区已有可用的 `.env`（已被 `.gitignore` 忽略）。新环境请复制 `.env.example` 为 `.env` 并填写真实 PostgreSQL 凭据与随机 `APP_SECRET`。

---

## 5. 快速开始

### 5.1 安装依赖与初始化数据库

```bash
pnpm install

# 生成 Prisma Client、应用迁移、写入默认分类与内置模板
pnpm db:generate
pnpm db:deploy
pnpm db:seed
```

说明：

- 当前 `ai-diary` 数据库已经执行过初始迁移与种子；`pnpm db:seed` 可重复执行且不覆盖用户数据（内置模板内容除外，它们始终只读并由代码同步）。
- 若修改了 `apps/api/prisma/schema.prisma`，开发时使用 `pnpm db:migrate` 创建新迁移；**不要对开发库执行 `prisma migrate reset`**。
- 集成测试所需的 `ai_diary_test` 数据库可在已有 PostgreSQL 中创建：

```sql
CREATE DATABASE "ai_diary_test";
```

### 5.2 启动开发环境

```bash
pnpm dev
```

- Web：<http://127.0.0.1:5173>
- API：<http://127.0.0.1:3000>
- 健康检查：<http://127.0.0.1:3000/health>
- OpenAPI 文档：<http://127.0.0.1:3000/api/docs>

也可以分别启动：`pnpm dev:api`、`pnpm dev:web`。Web 开发服务器会把 `/api` 与 `/health` 代理到 `127.0.0.1:3000`。

### 5.3 生产构建与预览

```bash
pnpm build

# 终端 1：运行编译后的 API
pnpm --filter @ai-diary/api start

# 终端 2：预览构建后的 Web（4173 端口，内置 /api 与 /health 代理到 3000）
pnpm --filter @ai-diary/web preview
```

若将 Web 静态资源独立部署到其他域名/端口，请在构建前设置 `VITE_API_BASE_URL`（例如 `https://api.example.com`）并把前端来源加入 `CORS_ORIGIN`。

---

## 6. 环境变量

完整示例见 [.env.example](.env.example)。

| 变量 | 说明 |
| --- | --- |
| `HOST` / `PORT` | API 监听地址与端口，默认 `127.0.0.1:3000` |
| `DATABASE_URL` | 已有 PostgreSQL 中项目专用库 `ai-diary` 的连接串 |
| `TEST_DATABASE_URL` | 集成测试专用库 `ai_diary_test`；未配置时 API 集成测试自动跳过，且不会触碰开发库 |
| `MILVUS_ADDRESS` | 已有 Milvus 地址，默认 `127.0.0.1:19530` |
| `MILVUS_TOKEN` | Milvus 鉴权 Token（可选） |
| `MILVUS_COLLECTION` | 集合名，默认 `ai_diary`（非法字符会被自动清洗） |
| `MILVUS_DEFAULT_DIMENSION` | 首次自动建集合的默认向量维度，默认 `1536` |
| `APP_SECRET` | **必填**，至少 16 字符（建议 32+ 随机字符），用于加密 AI API Key；修改后旧密钥无法解密，需要重新填写 |
| `CORS_ORIGIN` | 允许的前端来源，逗号分隔 |
| `APP_TIMEZONE` | 初始默认时区，默认 `Asia/Shanghai`；可在设置页修改并落库 |
| `VITE_API_BASE_URL` | Web 请求的 API 根地址；留空使用同源 `/api`（开发/preview 由 Vite 代理） |

---

## 7. AI 配置与 Milvus 语义索引

入口：**设置 → AI 设置**（`/settings#ai`）。

1. **对话模型（Chat）**：选择服务商预设（OpenAI / DeepSeek / Ollama 本地）或填写自定义 Base URL；填写 API Key 与模型名称；至少填写 API Key 和模型名称即可使用写作辅助与分类建议。
2. **Embedding 模型**（AI 问日记与 Milvus 索引必需）：
   - 默认“复用对话服务”：复用 Chat 的 Base URL 与 API Key，只需填写 Embedding 模型名称（如 `text-embedding-3-small`）。
   - 若对话服务不提供 Embedding 端点（例如部分 DeepSeek 配置），可切换为“独立服务”单独填写 Base URL、API Key 与模型名称。
   - 不填写 Embedding 模型时：写作 AI 仍可用；AI 问日记会提示配置 Embedding，不伪造语义能力。
3. 点击 **保存 AI 配置**，再点击 **测试连接（已保存配置）** 验证 Chat 与 Embedding（返回向量维度）。
4. **建立/重建索引**：
   - 新建或修改日记后，后台自动分块、生成向量并写入 Milvus `ai_diary` 集合；删除日记时清理对应向量。
   - 更换 Embedding 模型或服务地址后，状态会标记“需要重建索引”，并阻止 AI 问日记直到重建完成；在设置页点击 **重建全部索引**。重建会使用新模型检测维度、重建集合并重新索引全部日记；如存在失败会显示失败数量与原因。
   - 重建期间状态自动轮询；`chat` 或 `embedding` 未配置时不会发起任何外部 AI 请求。

**安全与隐私**：

- API Key 通过 `APP_SECRET` 使用 scrypt 派生密钥 + AES-256-GCM 加密后保存在 `settings` 表；日志脱敏；任何 GET/PUT 响应都只返回掩码（如 `sk-****abcd`）。
- 启用 AI 或向量索引后，日记文本会发送给你配置的模型服务商；设置页会明确提示。
- RAG 回答只依据检索到的日记片段生成，要求模型使用 `[来源 n]` 标注；无相关内容时明确回答“没有找到相关的日记记录。”，不编造。

---

## 8. API 概览

统一业务前缀：`/api/v1`；健康检查位于 `/health`；Swagger 文档位于 `/api/docs`。

| 模块 | 主要接口 |
| --- | --- |
| 健康检查 | `GET /health`（PostgreSQL 不可用返回 503；Milvus 不可用返回 200 `degraded`） |
| 日记 | `GET/POST /entries`、`GET/PATCH/DELETE /entries/:id`、`GET /entries/on-this-day?date=YYYY-MM-DD` |
| 分类 | `GET/POST /categories`、`PATCH/DELETE /categories/:id`（“其他”不可删除/改名；删除时迁移日记） |
| 模板 | `GET/POST /templates`、`PATCH/DELETE /templates/:id`（内置模板只读） |
| 统计 | `GET /stats/heatmap?year=`、`GET /stats/categories?from=&to=` |
| 通用设置 | `GET/PATCH /settings/general` |
| AI 设置 | `GET/PUT /settings/ai`、`POST /settings/ai/test` |
| AI 能力 | `GET /ai/status`、`POST /ai/assist`、`POST /ai/suggest-classification`、`POST /ai/ask`、`POST /ai/reindex` |

错误响应格式：`{ "statusCode": number, "code": string, "message": string | string[], "details"?: unknown }`。

---

## 9. 数据模型与备份

- **PostgreSQL（Prisma）**：`entries`、`entry_index_state`、`categories`、`templates`、`settings`；迁移位于 `apps/api/prisma/migrations/`。
- **Milvus**：集合 `ai_diary`，字段包括 `chunk_id`（主键）、`embedding`（FLOAT_VECTOR）、`entry_id`、`chunk_index`、`entry_date`、`category_id`、`title`、`content`、`content_hash`、`created_at`；向量索引 `AUTOINDEX` + `COSINE`，`entry_id` / `entry_date` 建立标量索引。
- 向量是派生数据：即使 Milvus 数据丢失，重新配置 Embedding 并“重建全部索引”即可从 PostgreSQL 恢复。
- 备份建议：PostgreSQL 使用 `pg_dump` 导出 `ai-diary` 数据库；Milvus 数据位于已有 Docker 数据卷中，项目不管理、不修改其容器。

---

## 10. 开发脚本与质量门禁

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 构建共享包并同时启动 API 与 Web 开发服务 |
| `pnpm build` | 依次构建 shared、api-client、NestJS API、React Web |
| `pnpm typecheck` | 全仓 TypeScript 类型检查 |
| `pnpm lint` | ESLint 9 全仓检查 |
| `pnpm test` | 全仓测试（shared / web / api） |
| `pnpm db:generate` | `prisma generate` |
| `pnpm db:migrate` | 开发环境创建/应用迁移（`prisma migrate dev`） |
| `pnpm db:deploy` | 应用已有迁移（`prisma migrate deploy`） |
| `pnpm db:seed` | 幂等写入默认分类与内置模板 |

测试说明：

- `shared`：日期/闰年/时区、去年今日回退、热力图等级、最长连续、模板占位符、Markdown 字数/摘要等 14 个单测。
- `web`：Zustand 主题/草稿持久化、Markdown 扩展与 XSS 过滤、热力图等级与闰年等 10 个单测。
- `api`：AES-256-GCM 加解密/掩码、Markdown 分块、AI 响应解析、Milvus 集合名清洗，以及基于独立测试库 `ai_diary_test` 的 7 个集成测试（自动执行迁移与种子、覆盖 CRUD / 去年今日 / 分类迁移 / 统计 / 设置 / AI 配置加密与降级）。**集成测试不会连接或清空开发库**；未设置 `TEST_DATABASE_URL` 时集成测试自动跳过。
- 当前质量门禁结果：`pnpm lint`、`pnpm typecheck`、`pnpm test`（44 个测试）、`pnpm build` 全部通过。

---

## 11. 故障排查

- **无法连接 PostgreSQL / 表不存在**：确认已有容器在 `127.0.0.1:5432` 监听，`.env` 中凭据与库名 `ai-diary` 正确；执行 `pnpm db:deploy && pnpm db:seed`。
- **Milvus 离线**：日记 CRUD、模板、分类与统计仍可用；`/health` 会标记 `degraded`，AI 问日记返回可读错误。恢复容器后在设置页刷新状态或重建索引。
- **`EMBEDDING_DIMENSION_MISMATCH` / `REINDEX_REQUIRED`**：新 Embedding 模型维度或服务地址与已建索引不一致，进入设置页点击“重建全部索引”。
- **AI 问答提示未配置**：仅配置 Chat 时写作辅助可用；AI 问日记还需要保存 Embedding 模型名称（以及可用的 Embedding 端点）。
- **修改 `APP_SECRET` 后密钥失效**：旧密文无法解密，重新在设置页填写 API Key 即可。
- **Prisma 提示 `package.json#prisma` 弃用警告**：来自 Prisma 6 的 seed 配置提示，不影响运行；后续升级 Prisma 7 时可迁移到 `prisma.config.ts`。
- **端口被占用**：通过 `.env` 的 `PORT` 调整 API 端口，并同步修改 `apps/web/vite.config.ts` 的代理目标（或设置 `VITE_API_BASE_URL` 与 `CORS_ORIGIN`）。

---

## 12. 已验证范围与未验证项

已在当前环境实际验证：

- PostgreSQL 迁移与种子数据（现有 `ai-diary` 库，兼容 PostgreSQL 9.6）；独立 `ai_diary_test` 测试库集成测试。
- Milvus 2.6.25 集合 `ai_diary` 的创建、动态维度校验、写入/删除向量、相似度检索、日期过滤、重建索引与降级。
- AI 配置加密与掩码、连接测试、润色/摘要/分类建议、Milvus RAG 问答及来源引用、Embedding 配置变更后的重建流程（使用本地 OpenAI 兼容 mock 服务完成端到端验证）。
- 无头 Chromium 浏览器端到端验证：日记编辑（模板、标签、Markdown 公式/表格/代码/提示块）、详情、编辑、删除、草稿恢复与离开拦截、去年今日（含闰年回退）、热力图与饼图、模板复制/编辑/删除、分类增删改、AI 设置/索引/问答、主题切换、桌面与 390px 移动端布局且无控制台错误。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 全部通过。

未验证 / 不在本阶段范围：

- **真实第三方大模型服务调用**：当前环境未提供可用 API Key，AI 协议层通过本地 OpenAI 兼容 mock 服务验证；在设置页填入真实 API Key 与模型名称即可联调。
- **React Native / Expo App**：本阶段仅完成服务端 API、共享类型/校验与 `packages/api-client` 预留，原生 App 尚未开发。
- 多用户登录/权限、图片/语音附件、离线同步、回收站等 v1 明确不包含的功能。

---

## 13. 安全提示

- v1 为**单用户免登录**模式，API 默认只监听 `127.0.0.1`。在未增加鉴权前，请勿直接暴露到公网或不可信局域网。
- 不要提交 `.env`；`APP_SECRET` 与数据库密码仅保存在本地环境。
- 启用 AI/向量索引前请确认可接受日记内容发送给所配置的模型服务商。
