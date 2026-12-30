import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SYSTEM_CATEGORY_NAME,
  computeWordCount,
  dateStringToUtcDate,
  getDateInTimeZone,
  getLastYearSameDay,
  type CreateEntryPayload,
  type EntryDto,
  type EntryListParams,
  type OnThisDayResponse,
  type PaginatedEntries,
  type UpdateEntryPayload,
} from '@ai-diary/shared';
import { IndexingService } from '../ai/indexing.service.js';
import { AppError, badRequest, notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { parseStoredTags, toEntryDto, type EntryWithRelations } from './entry.mapper.js';

const ENTRY_INCLUDE = { category: true, indexState: true } satisfies Prisma.EntryInclude;

@Injectable()
export class DiaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly indexingService: IndexingService,
  ) {}

  private async resolveCategoryId(categoryId?: string): Promise<string> {
    if (categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: categoryId },
        select: { id: true },
      });
      if (!category) throw badRequest('CATEGORY_NOT_FOUND', '所选分类不存在');
      return category.id;
    }
    const fallback = await this.prisma.category.findFirst({
      where: { isSystem: true },
      select: { id: true },
    });
    if (!fallback) {
      throw new AppError(
        500,
        'SYSTEM_CATEGORY_MISSING',
        `系统分类「${SYSTEM_CATEGORY_NAME}」不存在，请先执行 pnpm db:seed`,
      );
    }
    return fallback.id;
  }

  async create(input: CreateEntryPayload): Promise<EntryDto> {
    const title = input.title?.trim() || null;
    const content = input.content ?? '';
    if (!title && content.trim().length === 0) {
      throw badRequest('EMPTY_ENTRY', '标题与正文不能同时为空');
    }
    const categoryId = await this.resolveCategoryId(input.categoryId);
    const tags = input.tags ?? [];

    const entry = (await this.prisma.entry.create({
      data: {
        title,
        content,
        entryDate: dateStringToUtcDate(input.entryDate),
        categoryId,
        tags,
        wordCount: computeWordCount(content || title || ''),
        indexState: { create: { state: 'pending' } },
      },
      include: ENTRY_INCLUDE,
    })) as EntryWithRelations;

    this.indexingService.scheduleEntryIndex(entry.id);
    return toEntryDto(entry);
  }

  async list(query: EntryListParams): Promise<PaginatedEntries> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.EntryWhereInput = {};

    if (query.from || query.to) {
      where.entryDate = {
        ...(query.from ? { gte: dateStringToUtcDate(query.from) } : {}),
        ...(query.to ? { lte: dateStringToUtcDate(query.to) } : {}),
      };
    }
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.q && query.q.trim().length > 0) {
      const keyword = query.q.trim();
      where.OR = [
        { title: { contains: keyword, mode: 'insensitive' } },
        { content: { contains: keyword, mode: 'insensitive' } },
        { tags: { array_contains: keyword } },
      ];
    }

    const [total, entries] = await this.prisma.$transaction([
      this.prisma.entry.count({ where }),
      this.prisma.entry.findMany({
        where,
        include: ENTRY_INCLUDE,
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: (entries as EntryWithRelations[]).map(toEntryDto),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getById(id: string): Promise<EntryDto> {
    const entry = await this.prisma.entry.findUnique({ where: { id }, include: ENTRY_INCLUDE });
    if (!entry) throw notFound('ENTRY_NOT_FOUND', '日记不存在或已被删除');
    return toEntryDto(entry as EntryWithRelations);
  }

  async update(id: string, input: UpdateEntryPayload): Promise<EntryDto> {
    const existing = await this.prisma.entry.findUnique({ where: { id } });
    if (!existing) throw notFound('ENTRY_NOT_FOUND', '日记不存在或已被删除');

    const title =
      input.title !== undefined ? input.title?.trim() || null : existing.title;
    const content = input.content !== undefined ? input.content : existing.content;
    if (!title && content.trim().length === 0) {
      throw badRequest('EMPTY_ENTRY', '标题与正文不能同时为空');
    }
    const categoryId =
      input.categoryId !== undefined
        ? await this.resolveCategoryId(input.categoryId)
        : existing.categoryId;
    const entryDate =
      input.entryDate !== undefined
        ? dateStringToUtcDate(input.entryDate)
        : existing.entryDate;
    const tags = input.tags !== undefined ? input.tags : parseStoredTags(existing.tags);
    const wordCount = computeWordCount(content || title || '');

    const data: Prisma.EntryUncheckedUpdateInput = {
      title,
      content,
      entryDate,
      categoryId,
      tags,
      wordCount,
    };

    const updated = (await this.prisma.$transaction(async (tx) => {
      await tx.entry.update({ where: { id }, data });
      await tx.entryIndexState.upsert({
        where: { entryId: id },
        create: { entryId: id, state: 'pending' },
        update: { state: 'pending', lastError: null, attempts: 0 },
      });
      return tx.entry.findUniqueOrThrow({ where: { id }, include: ENTRY_INCLUDE });
    })) as EntryWithRelations;

    this.indexingService.scheduleEntryIndex(id);
    return toEntryDto(updated);
  }

  async remove(id: string): Promise<{ success: boolean; id: string }> {
    const existing = await this.prisma.entry.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw notFound('ENTRY_NOT_FOUND', '日记不存在或已被删除');
    await this.prisma.entry.delete({ where: { id } });
    this.indexingService.scheduleEntryDeletion(id);
    return { success: true, id };
  }

  async onThisDay(date?: string): Promise<OnThisDayResponse> {
    const { timezone } = await this.settingsService.getGeneralSettings();
    const sourceDate = date ?? getDateInTimeZone(new Date(), timezone);
    const { targetDate, fallback } = getLastYearSameDay(sourceDate);

    const entries = await this.prisma.entry.findMany({
      where: { entryDate: dateStringToUtcDate(targetDate) },
      include: ENTRY_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
    });

    return {
      sourceDate,
      targetDate,
      fallback,
      entries: (entries as EntryWithRelations[]).map(toEntryDto),
    };
  }
}
