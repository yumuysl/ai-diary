import { Injectable } from '@nestjs/common';
import type { Prisma, Template } from '@prisma/client';
import type {
  CreateTemplatePayload,
  TemplateDto,
  UpdateTemplatePayload,
} from '@ai-diary/shared';
import { badRequest, forbidden, notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

function toTemplateDto(template: Template): TemplateDto {
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    content: template.content,
    defaultCategoryId: template.defaultCategoryId,
    isBuiltin: template.isBuiltin,
    sortOrder: template.sortOrder,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
  };
}

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<TemplateDto[]> {
    const templates = await this.prisma.template.findMany({
      orderBy: [{ isBuiltin: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return templates.map(toTemplateDto);
  }

  private async assertCategoryExists(categoryId: string | null | undefined): Promise<void> {
    if (!categoryId) return;
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!category) throw badRequest('CATEGORY_NOT_FOUND', '默认分类不存在');
  }

  async create(input: CreateTemplatePayload): Promise<TemplateDto> {
    await this.assertCategoryExists(input.defaultCategoryId);
    let sortOrder = input.sortOrder;
    if (sortOrder === undefined) {
      const last = await this.prisma.template.findFirst({ orderBy: { sortOrder: 'desc' } });
      sortOrder = (last?.sortOrder ?? -1) + 1;
    }
    const template = await this.prisma.template.create({
      data: {
        name: input.name.trim(),
        description: input.description?.trim() || null,
        content: input.content,
        defaultCategoryId: input.defaultCategoryId ?? null,
        sortOrder,
        isBuiltin: false,
      },
    });
    return toTemplateDto(template);
  }

  async update(id: string, input: UpdateTemplatePayload): Promise<TemplateDto> {
    const existing = await this.prisma.template.findUnique({ where: { id } });
    if (!existing) throw notFound('TEMPLATE_NOT_FOUND', '模板不存在');
    if (existing.isBuiltin) {
      throw forbidden('BUILTIN_TEMPLATE_IMMUTABLE', '内置模板不可修改，可复制为自定义模板');
    }
    if (input.defaultCategoryId !== undefined) {
      await this.assertCategoryExists(input.defaultCategoryId);
    }

    const data: Prisma.TemplateUpdateInput = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.description !== undefined) data.description = input.description?.trim() || null;
    if (input.content !== undefined) data.content = input.content;
    if (input.defaultCategoryId !== undefined) {
      data.defaultCategory = input.defaultCategoryId
        ? { connect: { id: input.defaultCategoryId } }
        : { disconnect: true };
    }
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

    const updated = await this.prisma.template.update({ where: { id }, data });
    return toTemplateDto(updated);
  }

  async remove(id: string): Promise<{ success: boolean; id: string }> {
    const existing = await this.prisma.template.findUnique({ where: { id } });
    if (!existing) throw notFound('TEMPLATE_NOT_FOUND', '模板不存在');
    if (existing.isBuiltin) {
      throw forbidden('BUILTIN_TEMPLATE_IMMUTABLE', '内置模板不可删除');
    }
    await this.prisma.template.delete({ where: { id } });
    return { success: true, id };
  }
}
