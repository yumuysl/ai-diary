import { Module } from '@nestjs/common';
import { AiModule } from './ai/ai.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { DiaryModule } from './diary/diary.module.js';
import { HealthModule } from './health/health.module.js';
import { MilvusModule } from './milvus/milvus.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { StatsModule } from './stats/stats.module.js';
import { TemplatesModule } from './templates/templates.module.js';

@Module({
  imports: [
    PrismaModule,
    MilvusModule,
    SettingsModule,
    AiModule,
    CategoriesModule,
    TemplatesModule,
    StatsModule,
    DiaryModule,
    HealthModule,
  ],
})
export class AppModule {}
