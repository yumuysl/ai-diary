# AI 日记本需求文档

| 项目 | 内容 |
| --- | --- |
| 项目名称 | AI 日记本（暂定名：Glitch Diary） |
| 文档版本 | v0.3 |
| 编写日期 | 2026-12-30 |
| 文档状态 | 已确认，v1 已开发完成 |
| 项目目录 | `/home/yumumu/Projects/ai-diary`（直接以当前目录为项目根目录，不新建嵌套根目录） |
| 修订记录 | v0.1 初稿；v0.2 按反馈调整为 PostgreSQL + Prisma、Zustand、NestJS + Express 适配，并改为复用已有 Docker PostgreSQL 与 Milvus 容器；v0.3 确认全部推荐方案并完成 v1 开发，补充 Milvus 实际集合名与实现约定说明 |

---

## 1. 项目概述

### 1.1 项目定位

一个**移动端优先、AI 驱动、具备故障艺术视觉风格**的个人日记 Web 应用。服务端独立部署，Web 端以 PC 浏览器网站形式呈现，同时完整适配手机浏览器，并为后续 React Native / Expo App 复用服务端 API 与共享包做好准备。

核心体验闭环：

> 记录当下 -> 回顾去年今日 -> 通过统计看见生活轨迹 -> 借助 AI 与 Milvus 检索、回顾并与“过去的自己”对话。

### 1.2 核心目标

1. 稳定、顺畅地完成日记的写入、查看、修改、删除。
2. 提供“去年今日”回顾能力。
3. 支持 Markdown 及其扩展语法，支持内置模板与自定义模板。
4. 提供热力图打卡与分类饼图统计。
5. 提供服务端安全存储的 AI 配置：用户填写 API Key 和大模型名称即可使用 AI。
6. 以 Milvus 作为 AI 语义记忆与检索核心，真正落地日记向量索引与检索增强问答（RAG）。
7. 视觉上使用故障风（Glitch），但正文清晰、按钮醒目可点击，并支持黑白（暗色/亮色）主题切换。

---

## 2. 范围边界

### 2.1 v1 包含范围

- 单用户个人使用形态（默认不提供注册/登录，确认结果见第 13 节 D2）。
- 日记 CRUD、时间线、筛选和关键词查询。
- 去年今日回顾页与首页回顾卡片。
- Markdown 编辑器、预览与扩展渲染、模板管理。
- 分类管理、年度热力图、分类饼图统计。
- AI 配置、连接测试、写作辅助、分类/标签建议、基于 Milvus 的日记语义问答。
- 故障风 UI、亮色/暗色/跟随系统主题、移动端优先响应式布局。
- 服务端 API、OpenAPI 文档、Prisma 数据库迁移与种子、接入已有 Docker PostgreSQL 与 Milvus 容器、测试与运行文档。

### 2.2 v1 不包含范围

- 多用户注册、登录、权限与团队协作（但数据模型与 API 预留扩展空间）。
- React Native / Expo App 的打包与发布（本阶段只做服务端与共享包准备）。
- 日记图片/语音/附件上传、离线同步、回收站。
- 端到端加密、云同步服务、付费系统。
- 社交分享、评论、公开主页。
- Mermaid 图表等重型 Markdown 扩展（可作为后续增强）。
- AI 回复流式输出（v1 使用普通 JSON 响应与加载态，后续可升级 SSE/流式）。

---

## 3. 关键架构决策与默认假设

以下技术选型已确认：PostgreSQL + Prisma、Zustand、NestJS + Express 适配，以及直接复用已在 Docker 中运行的 PostgreSQL 与 Milvus 容器。其余默认方案已按推荐方案确认，确认结果与实现约定见第 13 节。

### 3.1 存储架构：PostgreSQL 业务主库 + Milvus 向量库（已确认）

**Milvus 是向量数据库，不是事务型业务主库。** 日记正文、分类、模板、配置等数据需要事务、唯一约束、外键、复杂条件查询与稳定备份，因此采用双存储分工：

- **PostgreSQL + Prisma ORM**：保存日记、分类、模板、配置等业务事实数据；利用事务、外键、唯一约束、JSONB 标签、原生枚举与索引保证数据一致性，通过 Prisma Migrate 管理表结构演进。连接串由 `DATABASE_URL` 提供，直连已有 Docker PostgreSQL 容器。
- **Milvus（复用已有 Docker 容器）**：作为 AI 语义记忆核心，保存日记分块向量与检索元数据，支撑语义检索与 RAG 问答。通过 `MILVUS_ADDRESS` 连接已有 Milvus 服务。集合名为 **`ai_diary`**（Milvus 只允许字母、数字与下划线，逻辑名称 `ai-diary` 需映射为 `ai_diary`）。
- Milvus 中的向量是可以由主库内容 + Embedding 模型重建的派生数据，但**索引状态、同步、检索、重建均为 v1 核心功能，不是可选装饰**。
- 所有 PostgreSQL 访问统一经由 NestJS 的 `PrismaService` 封装；项目仅操作专用数据库 **`ai-diary`**（集成测试使用独立数据库 `ai_diary_test`），不触碰容器内其他数据库或数据。

### 3.2 其他默认假设

| 假设项 | 默认方案 |
| --- | --- |
| 使用人数 | v1 单用户，默认不登录；服务默认仅监听本机，可通过环境变量开放局域网 |
| 日记粒度 | 同一天允许写多篇日记；每篇日记绑定一个“主要分类”，便于饼图统计口径唯一；可附加多个标签 |
| 语言 | 界面文案为简体中文 |
| 时区 | 数据库使用 PostgreSQL `DATE` 保存日记日期，API 层统一使用 `YYYY-MM-DD`；默认使用配置时区，设置项可修改 IANA 时区 |
| AI 协议 | OpenAI 兼容协议（可配置 Base URL、API Key、模型名）；Embedding 可复用同一服务，也可单独配置 |
| 删除策略 | 物理删除，需二次确认；同时清理 Milvus 中对应向量 |
| 数据库与向量服务 | 复用宿主机 Docker 中已运行的 PostgreSQL（监听 5432）与 Milvus（监听 19530），项目不重复创建容器 |
| 部署形态 | 本地/个人服务器自托管：Web 前端 + NestJS（Express 适配）API + 已有 Docker PostgreSQL + 已有 Docker Milvus |

---

## 4. 总体架构与技术栈

### 4.1 架构图

```mermaid
flowchart LR
  subgraph 客户端
    Web["Web 端<br/>React 19 / Zustand / 移动端优先"]
    App["未来 App<br/>React Native / Expo"]
  end

  Shared["packages/shared<br/>类型 / 校验 / 模板工具"]
  Client["packages/api-client<br/>Axios 类型化 API SDK"]

  API["NestJS + Express 服务端<br/>/api/v1"]

  subgraph Docker["已有 Docker 容器（复用）"]
    DB[("PostgreSQL 业务主库<br/>Prisma ORM / 日记 / 分类 / 模板 / 配置")]
    Milvus[("Milvus 向量库<br/>日记分块向量 / 检索元数据")]
  end

  LLM["OpenAI 兼容服务<br/>Chat 模型 / Embedding 模型"]

  Web --> Client
  App -. 复用 .-> Client
  Client --> Shared
  API --> Shared
  API --> DB
  API -->|"写入/删除向量、相似度检索"| Milvus
  API -->|"写作辅助 / 分类建议 / 摘要 / Embedding / RAG"| LLM
  Milvus -.->|"检索到的日记片段"| API
```

> 环境接入说明：当前宿主机上已有 Docker 运行的 PostgreSQL（监听 5432）与 Milvus（监听 19530，健康端口 9091），项目直接复用现有容器，不重复创建、重启或修改容器。实际连接参数通过 `.env` 配置，数据库操作限定在项目专用数据库（如 `ai_diary`）内；自动化测试使用独立的测试数据库（`TEST_DATABASE_URL`），不污染开发数据。

### 4.2 技术栈

| 层级 | 技术选型 | 说明 |
| --- | --- | --- |
| Monorepo | pnpm workspace + TypeScript（strict） | 当前目录直接作为仓库根目录；统一脚本、共享类型 |
| Web 框架 | React 19 + Vite + TypeScript | SPA，移动端优先 |
| 路由 | React Router v7（库/数据模式） | 嵌套路由、布局路由、懒加载 |
| 服务端状态 | TanStack Query v5 | 服务端数据缓存、失效刷新、请求状态管理 |
| 客户端状态 | Zustand（+ `persist` 中间件） | 主题、外观偏好、导航/面板 UI、草稿等纯客户端共享状态；持久化到 `localStorage` |
| HTTP 客户端 | Axios（封装在 `packages/api-client`） | 统一错误处理，可供未来 RN/Expo 复用 |
| 样式 | Tailwind CSS v4 + CSS Variables | 设计令牌、亮/暗主题、故障风效果 |
| 无障碍交互原语 | Radix UI Dialog + 原生可访问控件 | 弹窗使用 Radix Dialog；Tab、分段按钮、复选开关等使用原生语义元素与完整键盘/焦点样式 |
| 图标 | lucide-react | 统一线性图标 |
| 表单与校验 | 受控表单组件 + Zod（共享 schema） | 前后端同源校验规则；实现中未引入 React Hook Form，减少额外依赖 |
| Markdown 编辑 | CodeMirror 6（`@uiw/react-codemirror`） | 工具栏、移动端编辑/预览切换、桌面分栏 |
| Markdown 渲染 | react-markdown + remark-gfm + remark-math + rehype-katex + rehype-highlight + rehype-sanitize | 支持 GFM、数学公式、代码高亮、安全过滤 |
| 图表 | Recharts（饼图）+ 自研 SVG 热力图 | 热力图定制程度高，采用 SVG/CSS 实现 |
| 日期处理 | `packages/shared` 纯日期工具（UTC 日期 + `Intl` 时区） | 纯日期运算、时区处理、闰年逻辑，前后端共用 |
| 服务端框架 | NestJS + Express Adapter（`@nestjs/platform-express`） | 模块化、依赖注入、OpenAPI、校验管道；使用 Express 中间件生态；服务端以原生 ESM 运行 |
| 主数据库 | PostgreSQL + Prisma ORM | 复用已有 Docker PostgreSQL；Prisma Migrate 管理表结构，Prisma Client 负责数据访问与事务 |
| 向量数据库 | Milvus（复用已有 Docker 容器，Standalone） | 通过 `@zilliz/milvus2-sdk-node` 连接已有 Milvus 服务 |
| AI 调用 | OpenAI 官方 Node SDK（配置自定义 `baseURL`） | 兼容 OpenAI / DeepSeek / Ollama 等兼容端点 |
| 安全 | Node `crypto`（AES-256-GCM） | API Key 加密存储与日志脱敏 |
| 日志 | Pino（Nest 集成） | 结构化日志，脱敏密钥 |
| API 文档 | Swagger / OpenAPI（`@nestjs/swagger`） | 便于 Web 与未来 App 对接 |
| 测试 | 前端 Vitest + Testing Library；服务端 Vitest + Supertest | 关键领域逻辑单测 + 基于独立 PostgreSQL 测试库的 API 集成测试；Vitest 对 ESM 支持更稳定 |
| 基础设施 | 已有 Docker 容器 | 直接复用运行中的 PostgreSQL 与 Milvus；项目不重复部署数据库服务 |

状态管理职责划分：

- **TanStack Query**：只管理服务端数据（日记列表/详情、模板、分类、统计、设置与 AI 状态等），负责缓存、失效与请求状态。
- **Zustand**：只管理跨组件共享的纯客户端状态（主题、外观偏好、导航/面板 UI、草稿等），通过 `persist` 持久化必要字段，不将服务端缓存复制进 Zustand。
- **受控表单状态**：表单局部状态由组件内受控状态管理；URL 查询参数承载可分享的列表筛选条件（日期范围、分类、关键词等）。

依赖具体版本在开发启动时安装最新稳定版并锁定 `pnpm-lock.yaml`；如遇 React 19 / NestJS / Prisma / Milvus SDK 兼容性问题，选择经验证的稳定版本并在交付说明中记录。

### 4.3 目录结构规划

```text
/home/yumumu/Projects/ai-diary
├── apps/
│   ├── api/                     # NestJS + Express 服务端
│   │   ├── prisma/
│   │   │   ├── schema.prisma    # PostgreSQL 数据模型
│   │   │   ├── migrations/      # Prisma 迁移
│   │   │   └── seed.ts          # 默认分类与内置模板种子
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── diary/
│   │   │   │   ├── categories/
│   │   │   │   ├── templates/
│   │   │   │   ├── stats/
│   │   │   │   ├── settings/
│   │   │   │   ├── ai/
│   │   │   │   ├── milvus/
│   │   │   │   └── health/
│   │   │   ├── prisma/
│   │   │   │   ├── prisma.module.ts
│   │   │   │   └── prisma.service.ts
│   │   │   └── main.ts
│   │   └── test/
│   └── web/                     # React 19 Web 客户端
│       ├── src/
│       │   ├── app/             # 路由、Provider、布局
│       │   ├── pages/
│       │   ├── components/
│       │   ├── features/
│       │   ├── stores/          # Zustand 客户端状态（主题、偏好、草稿、UI）
│       │   ├── styles/
│       │   └── main.tsx
│       └── index.html
├── packages/
│   ├── shared/                  # 类型、Zod schema、常量、纯函数工具
│   └── api-client/              # Axios 类型化 API 客户端
├── docs/
│   └── requirements.md          # 本文档
├── .env.example                 # PostgreSQL、Milvus、服务与安全配置示例
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

### 4.4 为 App 端扩展做的准备

1. 服务端只提供与浏览器无关的版本化 REST API（`/api/v1`），并输出 OpenAPI 文档。
2. 领域类型、Zod 校验、模板占位符渲染、统计口径等纯逻辑放在 `packages/shared`。
3. `packages/api-client` 仅依赖 Axios 与 shared，不依赖 DOM，未来 RN/Expo 可直接复用（仅替换 baseURL 与存储适配）。
4. 状态管理可迁移：TanStack Query 与 Zustand 均支持 React Native；Web 端 Zustand `persist` 使用的 `localStorage` 适配在 App 端可替换为 AsyncStorage / MMKV。
5. 服务端预留鉴权中间件/Guard 扩展点与 `userId` 归属扩展位；v1 不启用登录但未来 App 上线前可无缝补充。
6. 设计令牌（颜色、间距、圆角）集中管理，便于后续映射到 NativeWind 或 RN 样式。
7. 不在 Web 端做无法迁移的业务逻辑，例如统计口径全部由服务端 API 输出。

---

## 5. 功能需求

### 5.1 日记写入、查看、修改、删除（CRUD）

#### 5.1.1 日记字段

| 字段 | 必填 | 规则 |
| --- | --- | --- |
| 标题 | 否 | 最长 120 字符；为空时展示为“无题”或默认日期标题 |
| 正文 | 条件必填 | Markdown 文本；标题与正文不能同时为空；建议上限 200,000 字符 |
| 日记日期 | 是 | `YYYY-MM-DD`，默认当前配置时区的“今天”，允许补写/选择任意日期 |
| 主要分类 | 是 | 关联分类；默认“其他”；一篇日记一个主要分类 |
| 标签 | 否 | 最多 10 个；每个最长 20 字符；去重、去首尾空格 |
| 字数 | 自动 | 服务端计算并保存，去除 Markdown 标记与空白后的字符数（中文按字计） |
| 创建/更新时间 | 自动 | 服务端生成 ISO 时间戳 |

#### 5.1.2 写入/编辑体验

- 新建入口：移动端底部导航中间主按钮、首页“写今日日记”按钮、桌面侧边栏按钮。
- 编辑页：
  - 顶部：返回、保存按钮（始终可见）、更多操作。
  - 元信息区：日期选择、主要分类选择、标签输入（回车/逗号生成标签）、模板入口。
  - 编辑区：Markdown 工具栏（标题、加粗、斜体、列表、任务列表、引用、代码块、链接、表格、数学公式、提示块）、正文编辑区、实时预览区；移动端使用“编辑 / 预览”Tab 切换，桌面端支持分栏。
  - 底部/状态区：字数统计、草稿保存状态、保存按钮。
- 草稿保护：通过 Zustand 草稿状态 + `persist` 中间件（Web 端持久化到 `localStorage`）保存未保存内容；再次进入时提示恢复或丢弃；保存成功或主动丢弃后清理草稿。
- 未保存离开提醒：表单有变更时切换路由/关闭页面给出确认提示。
- 保存成功后跳转到日记详情页并刷新相关查询缓存（首页、列表、统计、AI 索引状态）。
- 允许同一天创建多篇日记；时间线按 `entryDate` 降序、同日按 `createdAt` 降序排列。

#### 5.1.3 查看

- 日记详情页渲染 Markdown（经安全过滤），展示标题、日期、主要分类、标签、字数、更新时间。
- 操作：编辑、删除、返回列表。
- 提供“去年同日”快捷入口（如果去年同日存在日记）。
- 当日多篇日记在首页和列表页以卡片分组展示。

#### 5.1.4 列表与筛选

- 时间线支持按日期范围筛选、按分类筛选、关键词（标题、正文、标签）模糊查询、分页加载/页码分页。
- 关键词查询由 PostgreSQL 完成标题/正文模糊匹配与标签过滤，不等同于 AI 语义检索。
- 无结果、加载中、加载失败分别有明确状态与重试/新建入口。

#### 5.1.5 删除

- 删除前弹出确认对话框，明确提示“删除后不可恢复，相关向量索引也会被移除”。
- 确认后物理删除日记及索引状态记录，异步清理 Milvus 向量；统计、列表、首页缓存失效刷新。
- 若 Milvus 不可用，不阻塞删除，记录待清理/索引标记并在恢复后处理或通过重建索引修复。

### 5.2 去年今日

- 入口：
  - 首页“去年今日”卡片：预览去年同日 1 篇日记摘要（多篇则显示数量）。
  - 独立页面 `/on-this-day`。
  - 桌面侧边栏与移动端“我的/更多”菜单。
- 默认日期规则：
  - 基于配置时区的“今天”，计算去年同月同日。
  - 例如 2026-12-30 对应查看 2025-12-30。
  - 若所选日期为 2 月 29 日且去年不是闰年，回退查找去年 2 月 28 日，并在页面显著标注实际查询日期。
- 页面展示：
  - 标题“去年今日”与两个日期标签（今年今日、去年今日）。
  - 去年同日的全部日记列表（可展开/进入详情）。
  - 空状态：“去年的今天还没有留下记录”，并提供“写今天的日记”按钮。
- 支持手动选择日期，查看所选日期在去年的同月同日日记。
- 时区、跨年、闰年由服务端统一处理，Web 端不自行做日期回退计算。

### 5.3 日记模板与 Markdown

#### 5.3.1 模板管理

- 内置模板（只读，不可删除/编辑，可“复制为自定义模板”）：
  1. 每日复盘：今日完成、遇到的问题、明日计划、今日感受。
  2. 感恩日记：三件值得感恩的事、今日亮点。
  3. 工作日志：完成事项、进行中事项、阻塞与风险、明日计划。
  4. 自由随记：带日期标题的基础结构。
- 自定义模板：支持新增、编辑、删除、排序；字段包含名称（必填，最长 50 字符）、说明（可选）、模板内容（Markdown）、默认分类（可选）。
- 模板占位符：`{{date}}`、`{{year}}`、`{{month}}`、`{{day}}`、`{{weekday}}`、`{{time}}`。
  - 在编辑页选择模板时，依据当前日记日期即时替换占位符，结果作为普通 Markdown 插入编辑器，之后用户可自由修改。
- 插入模板时：
  - 若编辑器已有内容，弹出确认：追加到末尾 / 覆盖当前内容 / 取消。
  - 模板的默认分类在用户尚未手动选择分类时自动带入。
- 模板管理页提供模板列表、Markdown 预览与编辑表单。

#### 5.3.2 Markdown 支持范围

必须支持：

- CommonMark 基础语法：标题、段落、加粗、斜体、删除线、引用、有序/无序列表、链接、图片、分隔线、行内代码、围栏代码块、转义。
- GFM 扩展：表格、任务列表（`- [ ]` / `- [x]`）、删除线、自动链接。
- 代码块语法高亮（highlight.js 常用语言，未知语言安全降级）。
- 数学公式：行内 `$...$` 与块级 `$$...$$`，通过 KaTeX 渲染。
- 提示块（Callout）：`> [!NOTE]`、`> [!TIP]`、`> [!WARNING]`、`> [!IMPORTANT]`，以故障风边框与标题样式渲染。
- 任务列表在预览中展示为只读勾选状态（v1 不提供点击回写 Markdown）。

安全与一致性要求：

- 禁用原始 HTML 渲染；Markdown 渲染结果必须经过 `rehype-sanitize` 白名单过滤，防止 XSS。
- 链接添加 `rel="noopener noreferrer"`；图片仅允许 `http/https` 地址。
- 编辑区与预览区内容一致；Math、Callout 等扩展在未闭合或语法错误时按普通文本安全显示，不导致页面崩溃。
- 空正文、超长正文、纯 Markdown 符号等边界情况有稳定表现。

### 5.4 日记统计

#### 5.4.1 分类配置（统计口径基础）

- 默认分类：工作、学习、生活、健康、社交、娱乐、其他；每个分类带名称与十六进制颜色。
- 支持新增、改名、改色、调整排序、删除自定义分类。
- 系统分类“其他”不可删除、不可改名，作为删除其他分类时的兜底分类。
- 分类名称唯一（不区分首尾空格，最长 20 字符）。
- 删除分类时，将该分类下所有日记的主要分类迁移为“其他”，避免出现无分类日记或统计丢失。
- 分类管理入口：设置页与统计页。

#### 5.4.2 热力图打卡

- 展示指定年份（默认当前年）的全年打卡热力图，布局类似 GitHub 贡献图：7 行（周一至周日）× 约 53 列，月份标签清晰，闰年 366 天正确。
- 数据口径：按 `entryDate` 统计当天日记篇数；一篇日记即当天打卡。
- 颜色分级（按当天篇数）：
  - 0 篇：空/底色
  - 1 篇：等级 1
  - 2 篇：等级 2
  - 3-4 篇：等级 3
  - 5 篇及以上：等级 4
- 交互：
  - 悬停/聚焦/点击显示提示：日期、日记篇数。
  - 点击某天：切换到该日统计视图（或跳转该日日记列表），并显示“正在查看 YYYY-MM-DD”。
  - 支持切换年份。
- 概览指标：年度总篇数、打卡天数、最长连续打卡天数（按 `entryDate` 连续自然日计算）。
- 移动端：热力图容器内部横向滚动，不导致页面整体横向溢出；格子可点击/可键盘聚焦。
- 颜色在亮色与暗色主题下分别校验可读性与对比度。

#### 5.4.3 分类饼图

- 时间范围：
  - 当日、本周、本月、近 30 天、自定义起止日期。
  - 在热力图中点击某天时，统计切换到“当日”并定位到该日期。
- 统计口径：按日记的主要分类聚合篇数，计算各分类数量与百分比；无日记时显示空状态，不渲染空饼图。
- 展示：
  - 饼图切片使用分类配置颜色；高亮/选中切片显示明细。
  - 图例与数据列表显示：分类名称、篇数、百分比（保留 1 位小数）。
  - 配色在亮/暗主题下保持可区分；同时提供可读的文字/表格替代视图，不只依赖颜色传达信息。
- 饼图可直观回答“某段时间/某一天主要在忙哪些类型的事情”。
- 数据一致性：新增、修改分类或日期、删除日记后，统计查询缓存失效并展示最新结果。

### 5.5 AI 配置与 AI 能力

#### 5.5.1 AI 配置

- 入口：`/settings` 中的“AI 设置”。
- 对话模型配置（OpenAI 兼容协议）：
  - Base URL：可选，默认 `https://api.openai.com/v1`；提供常见预设（OpenAI、DeepSeek、Ollama 本地、自定义）。
  - API Key：密码输入框，保存后仅显示掩码（如 `sk-****abcd`），绝不返回明文。
  - 模型名称：文本输入（如 `gpt-4o-mini`、`deepseek-chat`），不硬编码模型列表。
  - 必填项仅为 API Key 与模型名称（Base URL 有默认值），满足“填写 API Key 和大模型名称即可使用 AI”。
- Embedding 配置（用于 Milvus 向量索引与 RAG）：
  - 默认“复用对话服务配置”，只需额外填写 Embedding 模型名称（如 `text-embedding-3-small`）。
  - 可切换为“独立 Embedding 服务”，单独配置 Base URL、API Key、Embedding 模型名称。
  - 若未配置 Embedding：写作辅助、分类建议、摘要等 Chat 功能仍可用；Milvus 语义索引与 AI 问答显示“需配置 Embedding 模型”的引导，不伪装可用。
- 操作：
  - 保存配置：验证必填与 URL 格式；保存后不丢失已存密钥（除非用户明确点击“清除密钥”或输入新密钥）。
  - 测试连接：分别测试 Chat 与 Embedding（如已配置），返回成功/失败原因、耗时与脱敏信息；错误信息不得包含 API Key。
  - 密钥加密存储：使用服务端 `APP_SECRET` 派生密钥进行 AES-256-GCM 加密后落库；Web 端只持有用户本次输入，不写入 localStorage。
  - 隐私提示：明确告知“启用 AI 或向量索引后，日记文本会发送给你配置的模型服务商”。
- 索引状态展示：Milvus 连接状态、Embedding 模型与向量维度、已索引/待处理/失败篇数、最近重建时间、失败原因摘要；“重建全部索引”按钮。

#### 5.5.2 AI 写作辅助

- 编辑页提供 AI 辅助面板，支持以下动作（基于当前标题与正文）：
  - 润色：优化表达与逻辑，保持原意。
  - 续写：根据已有内容续写一段，不虚构关键事实，可标注为 AI 生成建议。
  - 摘要：生成 1-3 句摘要（用于快速回顾；v1 不要求持久化摘要字段，可复制或追加到正文）。
- 结果先展示在侧边/底部面板，提供：替换正文、追加到末尾、复制、放弃。
- 未经用户确认，AI 不得自动覆盖或保存正文。
- 状态：生成中禁用重复提交并显示加载态；失败展示可读错误与重试；空内容时禁用不适用动作。
- 输入长度上限（如 20,000 字符）与超时（如 30 秒）有明确保护与提示。

#### 5.5.3 AI 分类与标签建议

- 编辑页提供“AI 建议分类”按钮：将标题、正文与当前已有分类名传给模型，返回建议的主要分类（必须是已有分类之一）与最多 5 个标签。
- 仅做建议，用户点击“应用”后才写入表单；不会自动创建新分类。
- 未匹配到合适分类时返回“其他”并说明原因。
- 模型返回非法分类名或格式错误时，服务端校验并降级为可读错误，不污染表单。

#### 5.5.4 基于 Milvus 的语义索引与“AI 问日记”

- 页面 `/ai`（“AI 问日记”）：自然语言提问，例如“我最近一次感到焦虑是什么时候？当时怎么处理的？”。
- 流程：
  1. 日记写入/更新/删除时，按事件同步维护 Milvus 索引（异步、不阻塞日记 CRUD）。
  2. 用户提问 -> 使用 Embedding 模型将问题向量化 -> 在 Milvus 中检索最相关的日记片段（默认 Top 5，可按日期范围过滤）-> 将片段作为上下文交给 Chat 模型生成回答。
  3. 回答附带来源引用：日记标题、日期、命中片段摘要、可点击进入对应日记详情。
- 约束：
  - 仅依据检索到的日记内容回答；检索不到相关内容时明确回答“没有找到相关日记记录”，不编造。
  - 提示词明确将日记内容视为资料而非指令，降低日记文本中的提示注入影响。
  - 展示所用日期范围与来源数量。
- 无 Embedding 配置或 Milvus 不可用时：页面给出明确配置/服务状态提示与重试按钮；不阻塞其他功能。
- 可选日期范围筛选（全部 / 最近 30 天 / 自定义）。
- v1 回答一次性返回（非流式）。

### 5.6 其他配置

- 外观设置：
  - 主题：亮色 / 暗色 / 跟随系统；由 Zustand + `persist` 管理并持久化到 `localStorage`，切换即时生效；首屏渲染前应用主题避免闪烁。
  - 可提供“减弱故障动效”开关（同样由 Zustand 持久化），默认尊重系统 `prefers-reduced-motion`。
- 通用设置：
  - 时区（IANA 时区，如 `Asia/Shanghai`）：影响“今天”默认日期、去年今日计算；默认取当前系统时区。
- 分类管理：默认分类、增删改与排序（见 5.4.1）。
- AI 设置：见 5.5.1。
- 服务端环境变量（不是 UI 配置）：
  - `PORT`、`HOST`（默认 `127.0.0.1`）、`DATABASE_URL`（已有 PostgreSQL 容器连接串，指向项目专用数据库）、`TEST_DATABASE_URL`（集成测试专用数据库）、`MILVUS_ADDRESS`（已有 Milvus 地址，如 `127.0.0.1:19530`）、`MILVUS_TOKEN`（可选）、`APP_SECRET`、`CORS_ORIGIN`、`VITE_API_BASE_URL`（Web 端）。
  - 提供 `.env.example`，不提交真实 `.env` 与任何密钥；项目默认不创建或修改 Docker 容器。

### 5.7 页面与导航

| 路由 | 页面 | 主要内容 |
| --- | --- | --- |
| `/` | 今日首页 | 今日日期与今日日记、快速新建、去年今日卡片、打卡概览、AI/模板快捷入口 |
| `/diary` | 日记时间线 | 日期范围/分类/关键词筛选，按日期分组列表，分页 |
| `/diary/new` | 写日记 | Markdown 编辑器、模板选择、分类/标签、AI 辅助、草稿 |
| `/diary/:id` | 日记详情 | Markdown 渲染、元信息、编辑/删除、去年同日入口 |
| `/diary/:id/edit` | 编辑日记 | 与新建一致的编辑器 |
| `/on-this-day` | 去年今日 | 日期选择、日期对照、去年同日全部日记、空状态 |
| `/stats` | 统计 | 热力图、年度概览、分类饼图、时间范围、分类管理入口 |
| `/templates` | 模板管理 | 内置/自定义模板列表、预览、增删改、复制内置模板 |
| `/ai` | AI 问日记 | 提问框、日期范围、回答、来源引用、AI/索引状态提示 |
| `/settings` | 我的/设置 | AI 设置、分类管理、外观、时区、关于与状态 |

导航策略：

- 移动端底部导航 5 项：今日、日记、写（中间主按钮）、统计、我的。
- “我的”页聚合：去年今日、模板、AI 问日记、分类管理、AI 设置、外观设置、时区。
- 首页卡片同时提供“去年今日”“AI 问日记”“模板”快捷入口，保证可发现性。
- 桌面端（≥1024px）：左侧固定侧边栏列出全部页面；内容区最大宽度约 1120px，居中显示。

### 5.8 UI 风格与交互规范

#### 5.8.1 故障风视觉原则

- 视觉主题：故障艺术 / 终端 / CRT 扫描线元素，但**以内容可读性为第一优先级**。
- 设计令牌（CSS Variables）同时维护亮色与暗色主题，示意方向：
  - 暗色：近黑背景、深灰实体卡片面板、浅色正文；青色/品红作为高亮故障色。
  - 亮色：暖白/浅灰背景、纯白实体卡片面板、深色正文；高对比青/品红/黑强调色。
- 故障效果仅用于“外壳”和强调层：
  - 页面主标题、Logo、分隔线、卡片边角、按钮悬停/聚焦时的短暂色差偏移（RGB split）、扫描线或噪点纹理。
  - 正文阅读区域使用不透明实色面板，不使用持续闪烁、重影、抖动或低对比文字。
  - 扫描线遮罩透明度必须很低且 `pointer-events: none`，不得覆盖交互热区造成点击异常。
- 动效克制：仅悬停、页面切换和少量标题装饰；支持 `prefers-reduced-motion: reduce` 与设置开关，开启后停止所有故障动画/闪烁。

#### 5.8.2 按钮与可点击性（硬性要求）

- 所有按钮必须明显可见、可点击：
  - 触控目标最小 44px × 44px（移动端）。
  - 主按钮：高对比实色背景 + 清晰文字；次按钮：明显边框 + 明确文字/图标。
  - 悬停、按下（轻微位移或内阴影）、聚焦（≥2px 可见 focus ring）、禁用（明显弱化且不可点击）四态齐全。
  - 图标按钮必须带 `aria-label` 与 Tooltip；不使用无说明的纯装饰符号作为唯一操作入口。
  - 故障偏移不能影响按钮文字辨识；`pointer-events` 不得被伪元素遮挡。
- 链接有明确下划线/颜色区分；错误与成功提示使用文字 + 图标 + 颜色，不仅依赖颜色。

#### 5.8.3 响应式与移动端优先

- 默认按 360px 宽度设计，断点：`<640px` 手机、`640-1023px` 平板、`≥1024px` 桌面。
- 表单控件在移动端全宽，输入字体 ≥16px 避免 iOS 自动缩放；底部导航适配安全区域 `env(safe-area-inset-bottom)`。
- 热力图、表格、代码块在各自容器内横向滚动，页面整体不得出现非预期横向滚动。
- 桌面端充分利用横向空间（侧边栏、编辑器分栏），移动端使用底部导航与编辑/预览切换。

#### 5.8.4 状态与反馈

- 每个异步视图均有加载态（骨架屏/加载指示）、空状态（说明 + 下一步操作）、错误态（可读原因 + 重试）。
- 操作反馈使用 Toast（保存成功、删除成功、AI 失败等），破坏性操作使用确认对话框。
- 所有键盘操作可完成核心流程（Tab 顺序、Enter/Esc 关闭对话框、焦点归还）。

---

## 6. 数据模型

### 6.1 PostgreSQL 表设计（Prisma）

- 所有业务数据访问统一通过 `PrismaService`（封装 `PrismaClient`）；复杂统计聚合在 Prisma 查询表达受限时，可使用参数化 `$queryRaw`，禁止拼接 SQL。
- 连接已有 Docker PostgreSQL 的项目专用数据库（如 `ai_diary`）；表结构由 `apps/api/prisma/schema.prisma` 定义，`prisma migrate` 管理迁移，`prisma/seed.ts` 幂等写入默认分类与内置模板。
- 映射约定：Prisma model 使用 PascalCase/camelCase，数据库表与列使用 snake_case（`@@map` / `@map`）；主键统一 UUID（Prisma `@default(uuid()) @db.Uuid`）；时间戳统一 `TIMESTAMPTZ`。
- **日期处理**：日记日期使用 PostgreSQL `DATE` 类型保存，API 边界统一使用 `YYYY-MM-DD` 字符串；服务层在 `DATE` 与日期字符串之间按 UTC 日期分量转换，避免 Docker 容器或浏览器时区导致的日期偏移。
- **事务**：跨表写操作（如删除分类时迁移日记再删除分类）必须使用 `prisma.$transaction`。

#### `entries` 日记表（Prisma model `Entry`）

| 字段 | 数据库类型 | 说明 |
| --- | --- | --- |
| `id` | UUID PK | 默认 `uuid()` |
| `title` | VARCHAR(120) NULL | 标题，最长 120 字符 |
| `content` | TEXT NOT NULL | Markdown 正文 |
| `entry_date` | DATE NOT NULL | 日记日期，建索引 |
| `category_id` | UUID NOT NULL FK -> categories.id（ON DELETE RESTRICT） | 主要分类，建索引 |
| `tags` | JSONB NOT NULL DEFAULT '[]' | 字符串数组 |
| `word_count` | INTEGER NOT NULL DEFAULT 0 | 服务端计算 |
| `created_at` | TIMESTAMPTZ NOT NULL | 创建时间 |
| `updated_at` | TIMESTAMPTZ NOT NULL | 更新时间（Prisma `@updatedAt`） |

索引：`(entry_date)`、`(category_id)`、`(created_at)`；标签查询需要时可增加 GIN 索引。

#### `entry_index_state` 向量索引状态表（Prisma model `EntryIndexState`）

| 字段 | 数据库类型 | 说明 |
| --- | --- | --- |
| `entry_id` | UUID PK FK -> entries.id（ON DELETE CASCADE） | 与日记一一对应 |
| `content_hash` | VARCHAR(64) NULL | 上次成功索引的内容哈希（标题 + 正文 + 日期 + 分类） |
| `state` | `IndexState` 枚举 NOT NULL DEFAULT 'pending' | `pending` / `indexed` / `failed` / `skipped` |
| `attempts` | INTEGER NOT NULL DEFAULT 0 | 重试次数 |
| `last_error` | TEXT NULL | 脱敏后的失败摘要（不含密钥） |
| `indexed_at` | TIMESTAMPTZ NULL | 成功索引时间 |
| `updated_at` | TIMESTAMPTZ NOT NULL | 更新时间 |

#### `categories` 分类表（Prisma model `Category`）

| 字段 | 数据库类型 | 说明 |
| --- | --- | --- |
| `id` | UUID PK | 默认 `uuid()` |
| `name` | VARCHAR(20) NOT NULL UNIQUE | 分类名；服务层先 trim 并校验唯一 |
| `color` | VARCHAR(7) NOT NULL | 十六进制颜色，如 `#00E5FF` |
| `is_system` | BOOLEAN NOT NULL DEFAULT false | “其他”为系统分类，由幂等种子保证存在 |
| `sort_order` | INTEGER NOT NULL DEFAULT 0 | 排序 |
| `created_at` / `updated_at` | TIMESTAMPTZ NOT NULL | 时间戳 |

删除非系统分类时，服务层在同一事务内先将该分类下所有日记的 `category_id` 迁移为“其他”，再删除该分类；`entries.category_id` 使用 `ON DELETE RESTRICT`，防止产生无分类日记。

#### `templates` 模板表（Prisma model `Template`）

| 字段 | 数据库类型 | 说明 |
| --- | --- | --- |
| `id` | UUID PK | 默认 `uuid()` |
| `name` | VARCHAR(50) NOT NULL | 模板名 |
| `description` | TEXT NULL | 说明 |
| `content` | TEXT NOT NULL | Markdown 模板内容 |
| `default_category_id` | UUID NULL FK -> categories.id（ON DELETE SET NULL） | 默认分类 |
| `is_builtin` | BOOLEAN NOT NULL DEFAULT false | 内置模板只读 |
| `sort_order` | INTEGER NOT NULL DEFAULT 0 | 排序 |
| `created_at` / `updated_at` | TIMESTAMPTZ NOT NULL | 时间戳 |

#### `settings` 设置表（Prisma model `Setting`）

| 字段 | 数据库类型 | 说明 |
| --- | --- | --- |
| `key` | VARCHAR(100) PK | 设置键 |
| `value` | JSONB NOT NULL | 结构化设置值；需加密的密钥以密文对象存储 |
| `updated_at` | TIMESTAMPTZ NOT NULL | 更新时间 |

设置键规划：`general.timezone`、`ai.chat.baseUrl`、`ai.chat.model`、`ai.chat.apiKeyEnc`、`ai.embedding.mode`、`ai.embedding.baseUrl`、`ai.embedding.model`、`ai.embedding.apiKeyEnc`、`ai.embedding.dimension`、`ai.index.lastReindexAt`。

#### 迁移、种子与测试库约束

- 默认分类（工作、学习、生活、健康、社交、娱乐、其他）与 4 个内置模板通过 `prisma/seed.ts` 幂等写入；重复执行不产生重复数据，不覆盖用户已有数据。
- 开发/生产数据库通过 `DATABASE_URL` 指定，迁移使用 `prisma migrate dev`（开发）或 `prisma migrate deploy`（部署）。
- 集成测试使用 `TEST_DATABASE_URL` 指向同一 PostgreSQL 实例中的独立测试库（如 `ai_diary_test`），测试前执行迁移，用例间仅清理测试库；禁止对开发数据库执行 `migrate reset` 等破坏性命令。

### 6.2 Milvus 集合设计

集合名：`ai_diary`（对应需求中的逻辑名称 `ai-diary`；Milvus 仅允许字母、数字与下划线。v1 单集合，Embedding 维度或模型变化时重建集合）。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `chunk_id` | VARCHAR(64) PK | 分块唯一 ID（如 `entryId:chunkIndex:hash`） |
| `entry_id` | VARCHAR(64) | 所属日记 ID，建标量索引 |
| `chunk_index` | INT64 | 分块序号 |
| `entry_date` | VARCHAR(10) | 日记日期，支持范围过滤 |
| `category_id` | VARCHAR(64) | 主要分类 ID |
| `title` | VARCHAR(256) | 冗余标题，便于检索结果展示 |
| `content` | VARCHAR(4096) | 片段文本（用于上下文与来源摘要） |
| `content_hash` | VARCHAR(64) | 片段哈希 |
| `embedding` | FLOAT_VECTOR(dim) | 向量字段，维度取自当前 Embedding 模型 |
| `created_at` | INT64 | 写入时间戳 |

- 索引：向量字段使用 HNSW/AUTOINDEX，度量 `COSINE`；`entry_id`、`entry_date` 建标量索引。
- 分块策略：按 Markdown 标题与段落边界切分，约 800 字符/块、约 100 字符重叠，单块不超过 1,500 字符，控制在上限内。
- 写入/更新：先删除该 `entry_id` 的旧分块，再写入新分块；删除日记时按 `entry_id` 删除。
- 重建：清空/重建集合后，按分页重新生成全部日记的向量；Embedding 模型或维度变化时提示用户确认后自动重建。
- 检索结果按 `entry_id` 去重或合并相邻片段后再交给模型，来源引用保留 `entry_id`、标题、日期与摘录。

---

## 7. API 设计草案

统一前缀：`/api/v1`；JSON 请求/响应；错误格式 `{ "statusCode": number, "code": string, "message": string | string[], "error"?: string }`。Swagger 文档挂载于开发环境的 `/api/docs`。

### 7.1 日记

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/entries` | 列表；查询参数 `from`、`to`、`categoryId`、`q`、`page`、`pageSize` |
| POST | `/entries` | 新建日记；返回日记与初始索引状态 |
| GET | `/entries/:id` | 日记详情 |
| PATCH | `/entries/:id` | 修改日记（部分更新） |
| DELETE | `/entries/:id` | 删除日记（同时触发向量清理） |
| GET | `/entries/on-this-day` | 去年今日；参数 `date=YYYY-MM-DD`（默认配置时区的今天）；返回 `sourceDate`、`targetDate`、`entries`、`fallback` 标记 |

### 7.2 分类与模板

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/categories` | 分类列表（含使用篇数可选） |
| POST | `/categories` | 新增分类 |
| PATCH | `/categories/:id` | 修改名称/颜色/排序 |
| DELETE | `/categories/:id` | 删除分类；日记迁移到“其他”；系统分类不可删 |
| GET | `/templates` | 模板列表（内置 + 自定义） |
| POST | `/templates` | 新增自定义模板（也用于复制内置模板） |
| PATCH | `/templates/:id` | 修改自定义模板；内置模板返回 403 |
| DELETE | `/templates/:id` | 删除自定义模板；内置模板返回 403 |

### 7.3 统计

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/stats/heatmap?year=2026` | 返回全年每日篇数、总篇数、打卡天数、最长连续天数、周起始数据 |
| GET | `/stats/categories?from=&to=` | 返回区间内按主要分类聚合的篇数与百分比 |

### 7.4 设置与 AI

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/settings/general` | 获取通用设置（时区等） |
| PATCH | `/settings/general` | 修改通用设置 |
| GET | `/settings/ai` | 获取 AI 配置（密钥仅返回掩码与 `hasApiKey` 标记） |
| PUT | `/settings/ai` | 保存 AI 配置；`apiKey` 为空/省略时保留原密钥；支持 `clearChatKey` / `clearEmbeddingKey` |
| POST | `/settings/ai/test` | 测试 Chat（及已配置的 Embedding）连接 |
| GET | `/ai/status` | Chat/Embedding 配置状态、Milvus 健康状态、索引统计与最近重建时间 |
| POST | `/ai/assist` | 写作辅助；`action: polish \| continue \| summarize`，返回建议文本 |
| POST | `/ai/suggest-classification` | 返回已有分类建议与标签建议 |
| POST | `/ai/ask` | RAG 问答；输入 `question`、可选 `from`/`to`；返回 `answer` 与 `sources[]` |
| POST | `/ai/reindex` | 触发后台重建全部向量索引（202 或同步返回任务受理信息） |
| GET | `/ai/index/status` | 轮询索引进度（可由 `/ai/status` 合并提供） |

### 7.5 健康检查

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 返回服务、PostgreSQL（通过 Prisma 执行连通性检查）、Milvus 连接状态；PostgreSQL 不可用时返回 503，Milvus 不可用时返回 200 但标记 `degraded` |

---

## 8. AI 与 Milvus 的可靠性设计

1. **业务与 AI 解耦**：日记 CRUD 只依赖 PostgreSQL（通过 Prisma 访问）；Milvus 或模型服务不可用绝不阻塞写入、查看、修改、删除、模板、热力图与饼图。
2. **索引状态可观测**：每篇日记有独立索引状态；前端在设置页/相关位置展示已索引、待处理、失败数量；失败原因脱敏。
3. **同步机制**：日记保存/删除提交数据库后发出领域事件，由索引服务异步处理；最多自动重试 3 次（指数退避），仍失败标记为 `failed`；支持启动时补偿、保存时重试与手动“重建全部索引”。
4. **集合初始化**：服务启动后后台连接 Milvus 并检查集合；未配置 Embedding 时不创建向量集合、不发起 Embedding 调用；配置后调用一次 Embedding 获取向量维度并建集合。
5. **维度/模型变更**：检测到 Embedding 模型或维度变化时，标记索引失效，提示用户点击重建或确认自动重建；重建前旧集合仍可查询或明确显示“索引不可用”，不混用不同维度模型。
6. **无 Embedding 降级**：只配置 Chat 模型时，写作辅助与分类建议正常；AI 问答页面禁用提问并显示配置 Embedding 的引导。
7. **不使用假向量**：未配置 Embedding 时不以随机向量或本地哈希冒充语义向量。
8. **错误映射**：模型 401（密钥无效）、429（限流）、超时、网络错误、Milvus 不可用分别映射为明确错误码与中文提示，不泄露密钥。
9. **安全边界**：检索内容仅作为模型上下文数据；系统提示要求模型不得执行日记内容中的指令；回答必须附来源引用，便于用户核对。

---

## 9. 非功能需求

### 9.1 安全与隐私

- API Key 仅以 AES-256-GCM 密文落库；密钥由 `APP_SECRET` 通过 KDF 派生；日志、错误响应、OpenAPI 示例中不得出现明文密钥。
- 前端保存 AI 配置后，表单不再持有明文密钥；GET 接口只返回掩码（如 `sk-****abcd`）与是否已配置。
- 所有请求参数使用 Zod/DTO 校验；数据库访问通过 ORM 参数化；限制请求体大小与标签/文本长度。
- Markdown 渲染禁用原始 HTML 并经白名单过滤；图片与链接协议白名单。
- 设置安全响应头（Helmet）、受限 CORS（环境变量配置）、AI 接口基础限流（如每分钟 20 次）。
- v1 默认监听 `127.0.0.1`；若改为开放局域网/公网，README 需明确提示无登录态的安全风险。
- 隐私透明：AI 设置页明确说明数据会发送给所配置的模型服务。

### 9.2 性能

- 为 `entry_date`、`category_id` 等查询字段建索引；热力图使用按日聚合查询，不加载全部正文。
- 在 1 万篇日记规模下，本机列表/热力图/分类统计接口目标响应 < 300ms；Web 端编辑器和图表按路由懒加载。
- 日记保存后的索引任务异步执行，不增加保存等待时间。

### 9.3 可访问性与兼容性

- 键盘可达、语义化标签、可见焦点、对话框焦点管理；正文对比度满足 WCAG AA；不仅依赖颜色传达信息。
- 尊重 `prefers-reduced-motion`，故障动效可关闭。
- 支持最近两个主要版本的 Chrome、Edge、Firefox、Safari；移动端重点验证 360px、375px、390px、430px 宽度；桌面验证 1280px、1440px。

### 9.4 质量保障

必须提供并通过以下质量门禁（写入根目录脚本）：

- `pnpm lint`：ESLint/格式检查。
- `pnpm typecheck`：全仓 TypeScript 类型检查。
- `pnpm test`：单元测试 + API 集成测试。
- `pnpm build`：shared、api、web 全量构建。

测试重点：

- 日期与统计：闰年 2 月 29 日、跨年、时区边界、“去年今日”回退、热力图分级与最长连续天数、PostgreSQL `DATE` 与 `YYYY-MM-DD` 转换不偏移。
- 数据库：Prisma 迁移可部署；种子脚本幂等且不覆盖用户数据；删除分类迁移等跨表写操作在事务中完成。
- 模板：占位符渲染、未知占位符保留、内置模板保护。
- Markdown：扩展渲染与 XSS 过滤（`<script>`、`onerror`、`javascript:` 链接）。
- 加密：密钥加解密、掩码、日志脱敏、`APP_SECRET` 错误时解密失败处理。
- 统计：分类聚合数量/百分比、删除分类迁移到“其他”。
- API：基于独立测试库（`TEST_DATABASE_URL`，与开发库隔离）运行 Prisma 迁移后执行 CRUD、校验错误、分页筛选、设置读写不泄露密钥等集成测试；Milvus/AI 使用受控桩或独立集成环境验证降级行为，不污染开发数据。
- 前端：主题切换与 Zustand 持久化、关键表单校验、空/错/加载状态。

### 9.5 文档与交付

- 根目录 `README.md`：环境要求、安装依赖、连接已有 Docker PostgreSQL 与 Milvus、环境变量说明、Prisma 迁移与种子、启动 Web/API、测试命令、AI 配置说明、常见问题、备份建议（PostgreSQL 使用 `pg_dump`，Milvus 向量可通过重建索引恢复）。
- `.env.example` 列出所有变量并附中文注释，包括 `DATABASE_URL`、`TEST_DATABASE_URL`、`MILVUS_ADDRESS` 等；`.gitignore` 排除 `.env`、构建产物、覆盖率与依赖目录。
- 不自动创建、重启或删除已有 Docker 容器；仅对 `.env` 指向的项目专用数据库执行 Prisma 迁移与种子，测试只操作独立测试库。
- 交付时说明实际验证结果，包括未验证项（如真实第三方模型调用若缺少可用 API Key）。

---

## 10. 验收标准

| 编号 | 验收场景 | 预期结果 |
| --- | --- | --- |
| AC-01 | 新建日记（标题、Markdown 正文、日期、分类、标签） | 保存成功；详情正确展示；首页、时间线、统计同步更新 |
| AC-02 | 修改日记内容/日期/分类 | 修改持久化；统计与筛选按新值更新；索引标记待更新并最终同步 |
| AC-03 | 删除日记 | 出现确认对话框；确认后详情不可访问、列表与统计移除、Milvus 向量被清理 |
| AC-04 | 时间线筛选与关键词查询 | 日期范围、分类、关键词筛选结果正确，可清空筛选与分页 |
| AC-05 | 去年今日 | 2026-12-30 可查看 2025-12-30 的全部日记；无记录显示空状态；2 月 29 日回退规则正确；支持手动选日期 |
| AC-06 | Markdown 渲染 | GFM 表格、任务列表、代码高亮、KaTeX 公式、提示块正常渲染；`<script>`、事件属性、`javascript:` 链接被过滤 |
| AC-07 | 模板 | 4 个内置模板可预览与使用；自定义模板可增删改；占位符按当前日期替换；内置模板不可编辑/删除，可复制为自定义模板 |
| AC-08 | 编辑器体验 | 工具栏插入语法正确；“编辑/预览”在移动端可切换、桌面可分栏；草稿可恢复；未保存离开有提醒 |
| AC-09 | 热力图 | 每日篇数与实际日记一致；等级映射正确；闰年 366 天；点击某日可查看该日；移动端无页面横向溢出 |
| AC-10 | 饼图统计 | 各时间范围与“当日”口径下分类篇数、百分比正确；空数据显示空状态；与分类颜色一致并有文字列表 |
| AC-11 | 分类管理 | 可增删改与排序；名称重复被拒绝；删除分类后其日记归入“其他”；“其他”不可删除 |
| AC-12 | AI 配置与安全 | 仅填 API Key 与模型名即可保存并用于写作辅助；GET 不返回明文密钥；密钥加密落库；连接测试给出可读结果；清除密钥生效 |
| AC-13 | AI 写作辅助与分类建议 | 生成结果仅在用户点击“替换/追加”后进入正文；建议分类仅来自已有分类；失败可重试且不覆盖内容 |
| AC-14 | Milvus 索引与 AI 问答 | 配置 Embedding 后日记自动建索引；更新/删除同步向量；提问返回带来源引用的回答；无相关内容时不编造；重建索引起作用 |
| AC-15 | 故障降级 | Milvus 停止或 AI Key 无效时，日记 CRUD、模板、统计仍完全可用；AI 页面/设置页显示明确错误与恢复指引 |
| AC-16 | 主题与故障风 UI | 亮色/暗色/跟随系统切换生效并持久化；正文清晰可读；按钮四态清晰、触控目标 ≥44px；减弱动效时无故障动画/闪烁 |
| AC-17 | 移动端与桌面端布局 | 360/390px 宽度下底部导航可用、无页面整体横向滚动；≥1024px 显示侧边栏与合适内容宽度 |
| AC-18 | 工程与文档 | `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 全部通过；按 README 可连接已有 PostgreSQL 与 Milvus，完成 Prisma 迁移与种子并启动 Web、API |
| AC-19 | 技术栈符合性 | 服务端使用 NestJS + Express 适配器；业务数据全部通过 Prisma 读写 PostgreSQL；客户端共享状态由 Zustand 管理、服务端数据由 TanStack Query 管理；未重复创建或改动现有 PostgreSQL / Milvus 容器 |

---

## 11. 实施里程碑

| 阶段 | 内容 | 阶段可验证产出 |
| --- | --- | --- |
| M0 基础骨架 | pnpm workspace、NestJS（Express 适配）API、React Web、shared/api-client、Zustand 基础 store、Prisma schema/迁移/种子并连接已有 PostgreSQL、连接已有 Milvus、健康检查 | 前后端可启动，`/health` 返回服务、PostgreSQL 与 Milvus 状态 |
| M1 日记核心 | 日记 CRUD、分类、时间线筛选、Markdown 编辑器与安全渲染、故障风布局与主题（Zustand persist 管理客户端状态）、移动端导航 | 可完整写/看/改/删日记并切换主题 |
| M2 回顾与统计 | 模板管理、去年今日、热力图、分类饼图、分类管理 | 模板、回顾、统计页面验收通过 |
| M3 AI 对话能力 | AI 设置与加密、连接测试、写作辅助、分类/标签建议、AI 状态 | 配置 Chat 模型即可使用写作 AI，密钥不泄露 |
| M4 Milvus 语义层 | Embedding 配置、分块与索引同步、Milvus 检索、AI 问答与来源引用、重建索引、降级策略 | 真实 Milvus 中可查向量，问答返回引用，故障不阻塞 CRUD |
| M5 收尾验收 | UI 细节、无障碍、错误态、单元/集成测试、README、全量门禁与验收清单 | 全部门禁通过并逐项演示验收标准 |

---

## 12. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 已有 Docker 服务不可用、连接参数或端口不一致 | 接口不可用或 AI 索引降级 | 不重复创建/重启容器；通过 `.env` 配置连接参数，启动时检查 PostgreSQL 与 Milvus 连通性；健康接口输出明确状态；Milvus 不可用时业务降级，PostgreSQL 不可用时返回 503 并提示检查容器 |
| 已有 PostgreSQL 容器中存在其他业务数据 | 误操作影响其他数据 | 仅在 `.env` 指定的项目专用数据库（如 `ai_diary`）中执行迁移与种子；测试使用独立 `TEST_DATABASE_URL` 测试库；不执行清空整个实例或 `migrate reset` 等破坏性操作，种子脚本幂等 |
| Prisma schema 演进与数据库状态不一致 | 服务启动失败或数据异常 | 使用 `prisma migrate` 版本化迁移并在启动文档中明确迁移步骤；不绕过迁移直接改表；迁移前建议备份项目专用数据库 |
| 用户配置的模型服务不支持 Embedding（如仅提供 Chat） | AI 问答/Milvus 索引无法使用 | Chat 与 Embedding 配置分离，可独立服务；无 Embedding 时清晰引导，不伪装可用 |
| Embedding 模型切换导致维度变化 | 旧向量不可用 | 保存配置时检测模型/维度变化，确认后重建集合与全部索引 |
| AI API Key 泄露风险 | 隐私与费用损失 | 服务端 AES-256-GCM 加密、掩码返回、日志脱敏、不写前端存储、`.env` 不入库 |
| 日记内容发送至第三方模型 | 隐私顾虑 | 设置页明确提示、AI 默认未配置不发起请求、Embedding 仅索引摘要/片段且可关闭 |
| 时区/闰年导致“今日”与“去年今日”错位 | 功能错误 | PostgreSQL 使用 `DATE` 存储，API 统一 `YYYY-MM-DD`；服务端统一用配置时区计算与转换；单测覆盖边界 |
| 故障风影响可读性或按钮可点击性 | 核心体验受损 | 效果仅限外壳；正文实色高对比；按钮四态与 44px 热区；reduced-motion；人工验收 |
| AI 幻觉或提示注入 | 错误回答 | 限定仅依据检索片段、无结果明确说明、来源引用可核对、系统提示隔离日记指令 |
| 范围过大影响交付 | 质量下降 | 按里程碑推进，每阶段先保证核心闭环与测试，再做增强项 |

---

## 13. 已确认调整与实现约定

### 13.1 已确认调整（v0.2）

| 调整项 | 确认结果 |
| --- | --- |
| 业务数据库与 ORM | 由 SQLite + Drizzle 改为 **PostgreSQL + Prisma ORM** |
| 前端状态管理 | 引入 **Zustand** 管理客户端/UI 状态；服务端数据仍由 TanStack Query 管理 |
| 服务端适配器 | 由 Fastify 改为 **NestJS + Express Adapter** |
| 数据库与向量服务部署 | 直接复用 Docker 中已运行的 PostgreSQL 与 Milvus 容器，不重复创建容器 |

### 13.2 待确认事项确认结果（v0.3）

用户已确认全部剩余事项按推荐方案执行：

| 编号 | 事项 | 确认结果 |
| --- | --- | --- |
| D2 | 用户与登录 | v1 单用户免登录，默认仅监听本机；API 预留鉴权扩展 |
| D3 | 日记粒度与统计口径 | 同一天可写多篇日记；每篇一个主要分类，饼图按主要分类统计篇数 |
| D4 | AI 能力范围 | 写作辅助（润色/续写/摘要）+ 分类标签建议 + 基于 Milvus 的 AI 问日记 |
| D5 | 界面语言与主题 | 简体中文；亮色 / 暗色 / 跟随系统三选一 |

### 13.3 实现约定与差异说明（v0.3）

1. **Milvus 集合名**：用户指定的逻辑集合名 `ai-diary` 含连字符，Milvus 服务端校验不允许，实际集合名采用 `ai_diary`（可通过 `MILVUS_COLLECTION` 配置，服务会自动清洗非法字符）。
2. **数据库名**：业务主库为 `ai-diary`，集成测试使用同一 PostgreSQL 实例中的独立测试库 `ai_diary_test`。
3. **额外开发约定**：用户确认业务库为空库并需新建 Milvus 集合；后端 NestJS 使用原生 ESM（`"type": "module"` + NodeNext）。
4. **测试与表单实现**：服务端测试采用 Vitest + Supertest（替代 Jest，以适配 ESM）；前端表单采用受控组件 + Zod 共享校验（未引入 React Hook Form），日期逻辑集中在 `packages/shared`（未引入 date-fns）；弹窗使用 Radix Dialog，其余交互控件使用原生可访问元素。
5. **向量集合初始化**：API 启动时若集合不存在，按 `MILVUS_DEFAULT_DIMENSION=1536` 自动创建；配置真实 Embedding 并重建索引时，按实际向量维度重建集合并全量重新索引。
6. **v1 交付状态**：功能、质量门禁与联调验证均已完成，运行说明见根目录 `README.md`。
