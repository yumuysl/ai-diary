import type { Category } from '@prisma/client';
import type { CategoryDto } from '@ai-diary/shared';

export function toCategoryDto(category: Category, entryCount?: number): CategoryDto {
  return {
    id: category.id,
    name: category.name,
    color: category.color,
    isSystem: category.isSystem,
    sortOrder: category.sortOrder,
    ...(entryCount !== undefined ? { entryCount } : {}),
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}
