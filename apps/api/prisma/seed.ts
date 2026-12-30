import { PrismaClient } from '@prisma/client';
import {
  BUILTIN_TEMPLATES,
  DEFAULT_CATEGORIES,
  SYSTEM_CATEGORY_NAME,
} from '@ai-diary/shared';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  for (const definition of DEFAULT_CATEGORIES) {
    const existing = await prisma.category.findUnique({ where: { name: definition.name } });
    if (!existing) {
      await prisma.category.create({
        data: {
          name: definition.name,
          color: definition.color,
          sortOrder: definition.sortOrder,
          isSystem: definition.isSystem,
        },
      });
    } else if (definition.isSystem && !existing.isSystem) {
      await prisma.category.update({
        where: { id: existing.id },
        data: { isSystem: true },
      });
    }
  }

  const categories = await prisma.category.findMany();
  const byName = new Map(categories.map((category) => [category.name, category]));
  const fallbackCategory = byName.get(SYSTEM_CATEGORY_NAME);
  if (!fallbackCategory) {
    throw new Error(`系统分类「${SYSTEM_CATEGORY_NAME}」初始化失败`);
  }

  for (const definition of BUILTIN_TEMPLATES) {
    const defaultCategoryId = byName.get(definition.defaultCategoryName)?.id ?? fallbackCategory.id;
    const existing = await prisma.template.findFirst({
      where: { isBuiltin: true, name: definition.name },
    });
    if (existing) {
      await prisma.template.update({
        where: { id: existing.id },
        data: {
          description: definition.description,
          content: definition.content,
          defaultCategoryId,
          sortOrder: definition.sortOrder,
        },
      });
    } else {
      await prisma.template.create({
        data: {
          name: definition.name,
          description: definition.description,
          content: definition.content,
          defaultCategoryId,
          isBuiltin: true,
          sortOrder: definition.sortOrder,
        },
      });
    }
  }

  console.log(
    `Seed 完成：分类 ${categories.length} 个，内置模板 ${BUILTIN_TEMPLATES.length} 个`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed 失败：', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
