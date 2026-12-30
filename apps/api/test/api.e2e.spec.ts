import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RequestMethod, type INestApplication } from '@nestjs/common';
import { ExpressAdapter } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AllExceptionsFilter } from '../src/common/http-exception.filter.js';
import { MilvusService } from '../src/milvus/milvus.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = '/api/v1';
const DEFAULT_CATEGORY_NAMES = ['工作', '学习', '生活', '健康', '社交', '娱乐', '其他'];
const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

const milvusStub = {
  getStatus: async () => ({
    connected: true,
    collection: 'ai_diary',
    collectionExists: true,
    dimension: 1536,
    detail: null,
  }),
  getCachedStatus: () => ({
    connected: true,
    collection: 'ai_diary',
    collectionExists: true,
    dimension: 1536,
    detail: null,
  }),
  health: async () => ({ connected: true }),
};

describe.skipIf(!hasTestDatabase)('API integration (isolated PostgreSQL test database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let workId = '';
  let studyId = '';
  let otherId = '';

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    const testEnv = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL };
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      cwd: apiDir,
      env: testEnv,
      stdio: 'pipe',
    });
    execFileSync('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], {
      cwd: apiDir,
      env: testEnv,
      stdio: 'pipe',
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MilvusService)
      .useValue(milvusStub)
      .compile();

    app = moduleRef.createNestApplication(new ExpressAdapter(), { bodyParser: false });
    app.use(json({ limit: '2mb' }));
    app.setGlobalPrefix('api/v1', {
      exclude: [{ path: 'health', method: RequestMethod.GET }],
    });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    prisma = app.get(PrismaService);
    workId = (await prisma.category.findUniqueOrThrow({ where: { name: '工作' } })).id;
    studyId = (await prisma.category.findUniqueOrThrow({ where: { name: '学习' } })).id;
    otherId = (await prisma.category.findUniqueOrThrow({ where: { name: '其他' } })).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await prisma.entryIndexState.deleteMany();
    await prisma.entry.deleteMany();
    await prisma.template.deleteMany({ where: { isBuiltin: false } });
    await prisma.category.deleteMany({
      where: { isSystem: false, name: { notIn: DEFAULT_CATEGORY_NAMES } },
    });
    await prisma.setting.deleteMany({ where: { key: { startsWith: 'ai.' } } });
    await prisma.setting.deleteMany({ where: { key: 'general.timezone' } });
  });

  it('reports health with PostgreSQL and Milvus status', async () => {
    const response = await request(server()).get('/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.services.database.status).toBe('up');
    expect(response.body.services.milvus.status).toBe('up');
  });

  it('seeds default categories and protects the system category', async () => {
    const list = await request(server()).get(`${API}/categories`).expect(200);
    expect(list.body).toHaveLength(7);
    const other = list.body.find((item: { name: string }) => item.name === '其他');
    expect(other.isSystem).toBe(true);

    const created = await request(server())
      .post(`${API}/categories`)
      .send({ name: '测试分类', color: '#12ab34' })
      .expect(201);
    expect(created.body.name).toBe('测试分类');
    expect(created.body.color).toBe('#12AB34');

    const duplicate = await request(server())
      .post(`${API}/categories`)
      .send({ name: '测试分类', color: '#000000' })
      .expect(409);
    expect(duplicate.body.code).toBe('DUPLICATE_CATEGORY');

    const updated = await request(server())
      .patch(`${API}/categories/${created.body.id}`)
      .send({ name: '测试分类改', color: '#00ff00', sortOrder: 42 })
      .expect(200);
    expect(updated.body.name).toBe('测试分类改');
    expect(updated.body.sortOrder).toBe(42);

    const renameSystem = await request(server())
      .patch(`${API}/categories/${other.id}`)
      .send({ name: '不可改名' })
      .expect(403);
    expect(renameSystem.body.code).toBe('SYSTEM_CATEGORY_IMMUTABLE');

    const deleteSystem = await request(server()).delete(`${API}/categories/${other.id}`).expect(403);
    expect(deleteSystem.body.code).toBe('SYSTEM_CATEGORY_IMMUTABLE');

    const removed = await request(server()).delete(`${API}/categories/${created.body.id}`).expect(200);
    expect(removed.body.movedEntries).toBe(0);
  });

  it('lists builtin templates, supports custom templates and protects builtin ones', async () => {
    const list = await request(server()).get(`${API}/templates`).expect(200);
    expect(list.body).toHaveLength(4);
    expect(list.body.every((item: { isBuiltin: boolean }) => item.isBuiltin)).toBe(true);
    const builtin = list.body[0];

    await request(server())
      .patch(`${API}/templates/${builtin.id}`)
      .send({ name: '不能修改' })
      .expect(403)
      .expect((res) => expect(res.body.code).toBe('BUILTIN_TEMPLATE_IMMUTABLE'));
    await request(server())
      .delete(`${API}/templates/${builtin.id}`)
      .expect(403)
      .expect((res) => expect(res.body.code).toBe('BUILTIN_TEMPLATE_IMMUTABLE'));

    const created = await request(server())
      .post(`${API}/templates`)
      .send({
        name: '我的自定义模板',
        description: '测试说明',
        content: '# {{date}}\n\n- [ ] 测试任务',
        defaultCategoryId: workId,
      })
      .expect(201);
    expect(created.body.isBuiltin).toBe(false);
    expect(created.body.defaultCategoryId).toBe(workId);

    await request(server())
      .post(`${API}/templates`)
      .send({
        name: '无效分类模板',
        content: '内容',
        defaultCategoryId: '00000000-0000-4000-8000-000000000000',
      })
      .expect(400)
      .expect((res) => expect(res.body.code).toBe('CATEGORY_NOT_FOUND'));

    const updated = await request(server())
      .patch(`${API}/templates/${created.body.id}`)
      .send({ name: '我的自定义模板 2', description: null })
      .expect(200);
    expect(updated.body.name).toBe('我的自定义模板 2');
    expect(updated.body.description).toBeNull();

    await request(server()).delete(`${API}/templates/${created.body.id}`).expect(200);
    const afterDelete = await request(server()).get(`${API}/templates`).expect(200);
    expect(afterDelete.body).toHaveLength(4);
  });

  it('supports diary CRUD, filters, tags search, on-this-day and statistics', async () => {
    await request(server())
      .post(`${API}/entries`)
      .send({ title: '', content: '   ', entryDate: '2025-12-30' })
      .expect(400)
      .expect((res) => expect(res.body.code).toBe('VALIDATION_ERROR'));

    const entryA = await request(server())
      .post(`${API}/entries`)
      .send({
        title: '去年的今天',
        content: '去年今天学习了 Milvus 向量检索。',
        entryDate: '2025-12-30',
        categoryId: workId,
        tags: ['复盘', '学习', '复盘'],
      })
      .expect(201);
    expect(entryA.body.entryDate).toBe('2025-12-30');
    expect(entryA.body.tags).toEqual(['复盘', '学习']);
    expect(entryA.body.category.name).toBe('工作');
    expect(entryA.body.wordCount).toBeGreaterThan(0);
    expect(entryA.body.indexState).toBe('pending');

    const entryB = await request(server())
      .post(`${API}/entries`)
      .send({
        title: '今天的日记',
        content: '今天完成了工作记录。',
        entryDate: '2026-12-30',
        categoryId: studyId,
        tags: ['日志'],
      })
      .expect(201);

    const entryC = await request(server())
      .post(`${API}/entries`)
      .send({
        title: '年终补记',
        content: '补记：整理了年度计划。',
        entryDate: '2025-12-31',
        categoryId: workId,
      })
      .expect(201);

    const rangeList = await request(server())
      .get(`${API}/entries?from=2025-12-30&to=2025-12-31`)
      .expect(200);
    expect(rangeList.body.total).toBe(2);
    expect(rangeList.body.items.map((item: { entryDate: string }) => item.entryDate)).toEqual([
      '2025-12-31',
      '2025-12-30',
    ]);

    const byCategory = await request(server())
      .get(`${API}/entries?categoryId=${studyId}`)
      .expect(200);
    expect(byCategory.body.total).toBe(1);
    expect(byCategory.body.items[0].title).toBe('今天的日记');

    const byKeyword = await request(server()).get(`${API}/entries?q=milvus`).expect(200);
    expect(byKeyword.body.total).toBe(1);
    expect(byKeyword.body.items[0].id).toBe(entryA.body.id);

    const byTag = await request(server()).get(`${API}/entries?q=复盘`).expect(200);
    expect(byTag.body.total).toBe(1);
    expect(byTag.body.items[0].id).toBe(entryA.body.id);

    await request(server())
      .get(`${API}/entries?from=2026-01-01&to=2025-01-01`)
      .expect(400)
      .expect((res) => expect(res.body.code).toBe('VALIDATION_ERROR'));

    const onThisDay = await request(server())
      .get(`${API}/entries/on-this-day?date=2026-12-30`)
      .expect(200);
    expect(onThisDay.body.sourceDate).toBe('2026-12-30');
    expect(onThisDay.body.targetDate).toBe('2025-12-30');
    expect(onThisDay.body.fallback).toBe(false);
    expect(onThisDay.body.entries).toHaveLength(1);
    expect(onThisDay.body.entries[0].id).toBe(entryA.body.id);

    const leapDay = await request(server())
      .get(`${API}/entries/on-this-day?date=2024-02-29`)
      .expect(200);
    expect(leapDay.body.targetDate).toBe('2023-02-28');
    expect(leapDay.body.fallback).toBe(true);
    expect(leapDay.body.entries).toEqual([]);

    const updated = await request(server())
      .patch(`${API}/entries/${entryA.body.id}`)
      .send({ title: '去年的今天（修改）', tags: ['复盘', '年度'] })
      .expect(200);
    expect(updated.body.title).toBe('去年的今天（修改）');
    expect(updated.body.tags).toEqual(['复盘', '年度']);
    expect(updated.body.indexState).toBe('pending');

    await request(server())
      .patch(`${API}/entries/${entryA.body.id}`)
      .send({ title: null, content: '   ' })
      .expect(400)
      .expect((res) => expect(res.body.code).toBe('EMPTY_ENTRY'));

    await request(server()).get(`${API}/entries/not-a-uuid`).expect(400);
    await request(server())
      .get(`${API}/entries/00000000-0000-4000-8000-000000000000`)
      .expect(404)
      .expect((res) => expect(res.body.code).toBe('ENTRY_NOT_FOUND'));

    const heatmap = await request(server()).get(`${API}/stats/heatmap?year=2025`).expect(200);
    expect(heatmap.body.totalEntries).toBe(2);
    expect(heatmap.body.activeDays).toBe(2);
    expect(heatmap.body.longestStreak).toBe(2);
    expect(heatmap.body.days).toHaveLength(365);
    expect(heatmap.body.days.find((day: { date: string }) => day.date === '2025-12-30').count).toBe(1);

    const leapHeatmap = await request(server()).get(`${API}/stats/heatmap?year=2024`).expect(200);
    expect(leapHeatmap.body.days).toHaveLength(366);

    const categoryStats = await request(server())
      .get(`${API}/stats/categories?from=2025-12-30&to=2025-12-31`)
      .expect(200);
    expect(categoryStats.body.total).toBe(2);
    expect(categoryStats.body.items).toHaveLength(1);
    expect(categoryStats.body.items[0]).toMatchObject({
      categoryId: workId,
      name: '工作',
      count: 2,
      percentage: 100,
    });
    expect(categoryStats.body.items[0].color).toMatch(/^#[0-9A-F]{6}$/i);

    const emptyStats = await request(server())
      .get(`${API}/stats/categories?from=2020-01-01&to=2020-01-02`)
      .expect(200);
    expect(emptyStats.body.total).toBe(0);
    expect(emptyStats.body.items).toEqual([]);

    await request(server()).delete(`${API}/entries/${entryA.body.id}`).expect(200);
    await request(server())
      .get(`${API}/entries/${entryA.body.id}`)
      .expect(404)
      .expect((res) => expect(res.body.code).toBe('ENTRY_NOT_FOUND'));
    // 其余日记依然存在
    await request(server()).get(`${API}/entries/${entryB.body.id}`).expect(200);
    await request(server()).get(`${API}/entries/${entryC.body.id}`).expect(200);
  });

  it('migrates entries to "其他" when a custom category is deleted', async () => {
    const tempCategory = await request(server())
      .post(`${API}/categories`)
      .send({ name: '临时分类', color: '#AABBCC' })
      .expect(201);
    const entry = await request(server())
      .post(`${API}/entries`)
      .send({
        title: '临时分类日记',
        content: '分类删除后应该归入其他。',
        entryDate: '2025-12-29',
        categoryId: tempCategory.body.id,
      })
      .expect(201);

    const removed = await request(server())
      .delete(`${API}/categories/${tempCategory.body.id}`)
      .expect(200);
    expect(removed.body.movedEntries).toBe(1);

    const migrated = await request(server()).get(`${API}/entries/${entry.body.id}`).expect(200);
    expect(migrated.body.categoryId).toBe(otherId);
    expect(migrated.body.category.name).toBe('其他');
  });

  it('reads and validates general timezone settings', async () => {
    const initial = await request(server()).get(`${API}/settings/general`).expect(200);
    expect(initial.body.timezone).toBe('Asia/Shanghai');

    const updated = await request(server())
      .patch(`${API}/settings/general`)
      .send({ timezone: 'UTC' })
      .expect(200);
    expect(updated.body.timezone).toBe('UTC');

    const fetched = await request(server()).get(`${API}/settings/general`).expect(200);
    expect(fetched.body.timezone).toBe('UTC');

    await request(server())
      .patch(`${API}/settings/general`)
      .send({ timezone: 'Invalid/Zone' })
      .expect(400)
      .expect((res) => expect(res.body.code).toBe('VALIDATION_ERROR'));
  });

  it('stores AI keys encrypted, masks them and degrades when unconfigured', async () => {
    const initial = await request(server()).get(`${API}/settings/ai`).expect(200);
    expect(initial.body.chat.baseUrl).toBe('https://api.openai.com/v1');
    expect(initial.body.chat.model).toBe('');
    expect(initial.body.chat.hasApiKey).toBe(false);
    expect(initial.body.embedding.mode).toBe('reuse');

    await request(server())
      .post(`${API}/ai/assist`)
      .send({ action: 'summarize', content: '测试内容' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('AI_CHAT_NOT_CONFIGURED'));
    await request(server())
      .post(`${API}/ai/ask`)
      .send({ question: '测试问题' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('AI_CHAT_NOT_CONFIGURED'));

    await request(server())
      .put(`${API}/settings/ai`)
      .send({ chatBaseUrl: 'not-a-url' })
      .expect(400)
      .expect((res) => expect(res.body.code).toBe('VALIDATION_ERROR'));

    const rawKey = 'sk-test-1234567890abcd';
    const saved = await request(server())
      .put(`${API}/settings/ai`)
      .send({ chatApiKey: rawKey, chatModel: 'mock-chat' })
      .expect(200);
    expect(saved.body.chat.hasApiKey).toBe(true);
    expect(saved.body.chat.apiKeyMasked).toBe('sk-****abcd');
    expect(JSON.stringify(saved.body)).not.toContain(rawKey);

    const fetched = await request(server()).get(`${API}/settings/ai`).expect(200);
    expect(JSON.stringify(fetched.body)).not.toContain(rawKey);
    const encryptedRow = await prisma.setting.findUnique({ where: { key: 'ai.chat.apiKeyEnc' } });
    expect(typeof encryptedRow?.value).toBe('string');
    expect(String(encryptedRow?.value).startsWith('v1.')).toBe(true);
    expect(String(encryptedRow?.value)).not.toContain(rawKey);

    // 仅有 Chat 配置时，AI 问答应明确提示缺少 Embedding 配置
    await request(server())
      .post(`${API}/ai/ask`)
      .send({ question: '测试问题' })
      .expect(409)
      .expect((res) => expect(res.body.code).toBe('AI_EMBEDDING_NOT_CONFIGURED'));

    const chatOnlyStatus = await request(server()).get(`${API}/ai/status`).expect(200);
    expect(chatOnlyStatus.body.chatConfigured).toBe(true);
    expect(chatOnlyStatus.body.embeddingConfigured).toBe(false);
    expect(chatOnlyStatus.body.semanticReady).toBe(false);
    expect(chatOnlyStatus.body.milvus.collection).toBe('ai_diary');

    await request(server())
      .put(`${API}/settings/ai`)
      .send({ embeddingMode: 'reuse', embeddingModel: 'mock-embedding' })
      .expect(200);
    const embeddingStatus = await request(server()).get(`${API}/ai/status`).expect(200);
    expect(embeddingStatus.body.embeddingConfigured).toBe(true);
    expect(embeddingStatus.body.semanticReady).toBe(true);

    const cleared = await request(server())
      .put(`${API}/settings/ai`)
      .send({
        chatBaseUrl: 'https://api.openai.com/v1',
        chatModel: null,
        embeddingModel: null,
        clearChatApiKey: true,
        clearEmbeddingApiKey: true,
        embeddingMode: 'reuse',
      })
      .expect(200);
    expect(cleared.body.chat.hasApiKey).toBe(false);
    expect(cleared.body.chat.model).toBe('');
    expect(cleared.body.embedding.model).toBe('');
    const remainingKeys = await prisma.setting.findMany({
      where: { key: { in: ['ai.chat.apiKeyEnc', 'ai.embedding.apiKeyEnc'] } },
    });
    expect(remainingKeys).toHaveLength(0);
  });
});
