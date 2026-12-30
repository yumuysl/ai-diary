export const APP_NAME = 'Glitch Diary';
export const SYSTEM_CATEGORY_NAME = '其他';
export const DEFAULT_TIMEZONE = 'Asia/Shanghai';

export interface DefaultCategoryDefinition {
  name: string;
  color: string;
  sortOrder: number;
  isSystem: boolean;
}

export const DEFAULT_CATEGORIES: DefaultCategoryDefinition[] = [
  { name: '工作', color: '#00E5FF', sortOrder: 0, isSystem: false },
  { name: '学习', color: '#FF3BD4', sortOrder: 1, isSystem: false },
  { name: '生活', color: '#B8FF3D', sortOrder: 2, isSystem: false },
  { name: '健康', color: '#FFB000', sortOrder: 3, isSystem: false },
  { name: '社交', color: '#8B7CFF', sortOrder: 4, isSystem: false },
  { name: '娱乐', color: '#FF6B6B', sortOrder: 5, isSystem: false },
  { name: '其他', color: '#8A94A6', sortOrder: 6, isSystem: true },
];

export interface BuiltinTemplateDefinition {
  name: string;
  description: string;
  content: string;
  defaultCategoryName: string;
  sortOrder: number;
}

export const BUILTIN_TEMPLATES: BuiltinTemplateDefinition[] = [
  {
    name: '每日复盘',
    description: '用四个问题收束今天，为明天留一盏灯。',
    defaultCategoryName: '生活',
    sortOrder: 0,
    content: `# {{date}} 每日复盘

> [!NOTE]
> {{date}} {{weekday}}，给今天做一次短暂的存档。

## 今日完成
- [ ] 写下今天完成的一件事

## 遇到的问题

## 明日计划
- [ ] 写下明天最重要的一件事

## 今日感受
`,
  },
  {
    name: '感恩日记',
    description: '记录三件值得感恩的小事与今天的高光时刻。',
    defaultCategoryName: '生活',
    sortOrder: 1,
    content: `# {{date}} 感恩日记

## 今天值得感恩的三件事
1. 
2. 
3. 

## 今日高光时刻

> [!TIP]
> 再微小的事，也值得被认真记住。
`,
  },
  {
    name: '工作日志',
    description: '梳理完成事项、阻塞风险与下一步计划。',
    defaultCategoryName: '工作',
    sortOrder: 2,
    content: `# {{date}} 工作日志

## 完成事项
- [ ] 记录已完成的工作

## 进行中
- [ ] 记录进行中的工作

## 阻塞与风险

## 明日计划
- [ ] 记录明天的计划
`,
  },
  {
    name: '自由随记',
    description: '不设框架，写下此刻脑海里出现的一切。',
    defaultCategoryName: '其他',
    sortOrder: 3,
    content: `# {{date}} {{weekday}} 随记

> [!NOTE]
> 此刻，你在想什么？


`,
  },
];

export const AI_ACTIONS = ['polish', 'continue', 'summarize'] as const;
export const EMBEDDING_MODES = ['reuse', 'custom'] as const;

export const MAX_TITLE_LENGTH = 120;
export const MAX_CONTENT_LENGTH = 200_000;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 20;
export const MAX_TEMPLATE_NAME_LENGTH = 50;
export const MAX_CATEGORY_NAME_LENGTH = 20;
export const AI_INPUT_MAX_LENGTH = 20_000;

export function getHeatmapLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(count) || count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

export const HEATMAP_LEVEL_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '未打卡',
  1: '1 篇',
  2: '2 篇',
  3: '3-4 篇',
  4: '5 篇及以上',
};
