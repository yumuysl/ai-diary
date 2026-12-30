import { z } from 'zod';
import {
  AI_ACTIONS,
  AI_INPUT_MAX_LENGTH,
  EMBEDDING_MODES,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_CONTENT_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TITLE_LENGTH,
} from './constants.js';
import { DATE_STRING_RE, isValidDateString, isValidTimeZone } from './date-utils.js';

export const dateStringSchema = z
  .string()
  .regex(DATE_STRING_RE, '日期格式必须为 YYYY-MM-DD')
  .refine(isValidDateString, '无效的日历日期');

export const uuidSchema = z.string().uuid('无效的 UUID');

export const timezoneSchema = z
  .string()
  .trim()
  .min(1, '时区不能为空')
  .max(100, '时区名称过长')
  .refine(isValidTimeZone, '无效的 IANA 时区');

export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, '颜色必须为 #RRGGBB 格式');

const httpUrlSchema = z
  .string()
  .trim()
  .min(1, '地址不能为空')
  .max(500, '地址过长')
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }, '请输入有效的 HTTP(S) 地址');

const tagsInputSchema = z
  .array(z.string().trim().min(1, '标签不能为空').max(MAX_TAG_LENGTH, `单个标签最长 ${MAX_TAG_LENGTH} 字符`))
  .max(MAX_TAGS, `最多 ${MAX_TAGS} 个标签`)
  .transform((tags) => Array.from(new Set(tags)));

export const createEntrySchema = z
  .object({
    title: z.string().trim().max(MAX_TITLE_LENGTH, `标题最长 ${MAX_TITLE_LENGTH} 字符`).nullable().optional(),
    content: z.string().max(MAX_CONTENT_LENGTH, '正文过长').default(''),
    entryDate: dateStringSchema,
    categoryId: uuidSchema.optional(),
    tags: tagsInputSchema.optional().default([]),
  })
  .superRefine((value, ctx) => {
    const hasTitle = Boolean(value.title && value.title.trim().length > 0);
    const hasContent = value.content.trim().length > 0;
    if (!hasTitle && !hasContent) {
      ctx.addIssue({ code: 'custom', message: '标题与正文不能同时为空', path: ['content'] });
    }
  });

export const updateEntrySchema = z
  .object({
    title: z.string().trim().max(MAX_TITLE_LENGTH, `标题最长 ${MAX_TITLE_LENGTH} 字符`).nullable().optional(),
    content: z.string().max(MAX_CONTENT_LENGTH, '正文过长').optional(),
    entryDate: dateStringSchema.optional(),
    categoryId: uuidSchema.optional(),
    tags: tagsInputSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, '至少提供一个要修改的字段');

export const listEntriesQuerySchema = z
  .object({
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
    categoryId: uuidSchema.optional(),
    q: z.string().trim().max(100, '关键词过长').optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: '开始日期不能晚于结束日期',
    path: ['from'],
  });

export const onThisDayQuerySchema = z.object({
  date: dateStringSchema.optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, '分类名不能为空').max(MAX_CATEGORY_NAME_LENGTH, `分类名最长 ${MAX_CATEGORY_NAME_LENGTH} 字符`),
  color: hexColorSchema,
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, '分类名不能为空').max(MAX_CATEGORY_NAME_LENGTH, `分类名最长 ${MAX_CATEGORY_NAME_LENGTH} 字符`).optional(),
    color: hexColorSchema.optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, '至少提供一个要修改的字段');

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1, '模板名不能为空').max(MAX_TEMPLATE_NAME_LENGTH, `模板名最长 ${MAX_TEMPLATE_NAME_LENGTH} 字符`),
  description: z.string().trim().max(200, '说明最长 200 字符').nullable().optional(),
  content: z.string().min(1, '模板内容不能为空').max(50_000, '模板内容过长'),
  defaultCategoryId: uuidSchema.nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const updateTemplateSchema = z
  .object({
    name: z.string().trim().min(1, '模板名不能为空').max(MAX_TEMPLATE_NAME_LENGTH, `模板名最长 ${MAX_TEMPLATE_NAME_LENGTH} 字符`).optional(),
    description: z.string().trim().max(200, '说明最长 200 字符').nullable().optional(),
    content: z.string().min(1, '模板内容不能为空').max(50_000, '模板内容过长').optional(),
    defaultCategoryId: uuidSchema.nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, '至少提供一个要修改的字段');

export const heatmapQuerySchema = z.object({
  year: z.coerce.number().int().min(1970).max(2100).optional(),
});

export const categoryStatsQuerySchema = z
  .object({
    from: dateStringSchema,
    to: dateStringSchema,
  })
  .refine((value) => value.from <= value.to, {
    message: '开始日期不能晚于结束日期',
    path: ['from'],
  });

export const generalSettingsUpdateSchema = z.object({
  timezone: timezoneSchema,
});

export const aiSettingsUpdateSchema = z
  .object({
    chatBaseUrl: httpUrlSchema.optional(),
    chatModel: z.string().trim().max(120, '模型名称过长').nullable().optional(),
    chatApiKey: z.string().trim().max(500, 'API Key 过长').nullable().optional(),
    clearChatApiKey: z.boolean().optional(),
    embeddingMode: z.enum(EMBEDDING_MODES).optional(),
    embeddingBaseUrl: httpUrlSchema.nullable().optional(),
    embeddingModel: z.string().trim().max(120, '模型名称过长').nullable().optional(),
    embeddingApiKey: z.string().trim().max(500, 'API Key 过长').nullable().optional(),
    clearEmbeddingApiKey: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, '至少提供一个要修改的字段');

export const aiAssistSchema = z.object({
  action: z.enum(AI_ACTIONS),
  title: z.string().trim().max(MAX_TITLE_LENGTH).nullable().optional(),
  content: z.string().min(1, '请先输入正文内容').max(AI_INPUT_MAX_LENGTH, `AI 输入最长 ${AI_INPUT_MAX_LENGTH} 字符`),
});

export const suggestClassificationSchema = z
  .object({
    title: z.string().trim().max(MAX_TITLE_LENGTH).nullable().optional(),
    content: z.string().max(AI_INPUT_MAX_LENGTH, `AI 输入最长 ${AI_INPUT_MAX_LENGTH} 字符`).default(''),
  })
  .superRefine((value, ctx) => {
    const hasTitle = Boolean(value.title && value.title.trim().length > 0);
    const hasContent = value.content.trim().length > 0;
    if (!hasTitle && !hasContent) {
      ctx.addIssue({ code: 'custom', message: '标题与正文不能同时为空', path: ['content'] });
    }
  });

export const aiAskSchema = z
  .object({
    question: z.string().trim().min(1, '请输入问题').max(2000, '问题最长 2000 字符'),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: '开始日期不能晚于结束日期',
    path: ['from'],
  });

export type CreateEntryInput = z.infer<typeof createEntrySchema>;
export type UpdateEntryInput = z.infer<typeof updateEntrySchema>;
export type ListEntriesQuery = z.infer<typeof listEntriesQuerySchema>;
export type OnThisDayQuery = z.infer<typeof onThisDayQuerySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;
export type HeatmapQuery = z.infer<typeof heatmapQuerySchema>;
export type CategoryStatsQuery = z.infer<typeof categoryStatsQuerySchema>;
export type GeneralSettingsUpdateInput = z.infer<typeof generalSettingsUpdateSchema>;
export type AiSettingsUpdateInput = z.infer<typeof aiSettingsUpdateSchema>;
export type AiAssistInput = z.infer<typeof aiAssistSchema>;
export type SuggestClassificationInput = z.infer<typeof suggestClassificationSchema>;
export type AiAskInput = z.infer<typeof aiAskSchema>;
