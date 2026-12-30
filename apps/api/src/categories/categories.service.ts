import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SYSTEM_CATEGORY_NAME,
  type CategoryDto,
  type CreateCategoryPayload,
  type UpdateCategoryPayload,
} from '@ai-diary/shared';
import { conflict, forbidden, notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toCategoryDto } from './category.mapper.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<CategoryDto[]> {
    const categories = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { entries: true } } },
    });
    return categories.map((category) => toCategoryDto(category, category._count.entries));
  }

  private async assertNameAvailable(name: string, excludeId?: string): Promise<void> {
    const duplicate = await this.prisma.category.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      throw conflict('DUPLICATE_CATEGORY', `分类「${name}」已存在`);
    }
  }

  async create(input: CreateCategoryPayload): Promise<CategoryDto> {
    const name = input.name.trim();
    await this.assertNameAvailable(name);
    let sortOrder = input.sortOrder;
    if (sortOrder === undefined) {
      const last = await this.prisma.category.findFirst({ orderBy: { sortOrder: 'desc' } });
      sortOrder = (last?.sortOrder ?? -1) + 1;
    }
    try {
      const category = await this.prisma.category.create({
        data: { name, color: input.color.toUpperCase(), sortOrder, isSystem: false },
      });
      return toCategoryDto(category, 0);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw conflict('DUPLICATE_CATEGORY', `分类「${name}」已存在`);
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateCategoryPayload): Promise<CategoryDto> {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw notFound('CATEGORY_NOT_FOUND', '分类不存在');

    const data: Prisma.CategoryUpdateInput = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (existing.isSystem && name !== existing.name) {
        throw forbidden('SYSTEM_CATEGORY_IMMUTABLE', '系统分类「其他」不可改名');
      }
      if (name !== existing.name) {
        await this.assertNameAvailable(name, id);
        data.name = name;
      }
    }
    if (input.color !== undefined) data.color = input.color.toUpperCase();
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

    if (Object.keys(data).length === 0) {
      const count = await this.prisma.entry.count({ where: { categoryId: id } });
      return toCategoryDto(existing, count);
    }

    try {
      const updated = await this.prisma.category.update({
        where: { id },
        data,
        include: { _count: { select: { entries: true } } },
      });
      return toCategoryDto(updated, updated._count.entries);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw conflict('DUPLICATE_CATEGORY', `分类「${input.name}」已存在`);
      }
      throw error;
    }
  }

  async remove(id: string): Promise<{ success: boolean; id: string; movedEntries: number }> {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw notFound('CATEGORY_NOT_FOUND', '分类不存在');
    if (existing.isSystem) {
      throw forbidden('SYSTEM_CATEGORY_IMMUTABLE', `系统分类「${SYSTEM_CATEGORY_NAME}」不可删除`);
    }

    const fallback = await this.prisma.category.findFirst({ where: { isSystem: true } });
    if (!fallback) {
      throw notFound('SYSTEM_CATEGORY_MISSING', '系统分类「其他」不存在，请先执行种子脚本');
    }

    const movedEntries = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.entry.updateMany({
        where: { categoryId: id },
        data: { categoryId: fallback.id },
      });
      await tx.category.delete({ where: { id } });
      return moved.count;
    });

    return { success: true, id, movedEntries };
  }
}
