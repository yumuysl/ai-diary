import { Module } from '@nestjs/common';
import { MilvusModule } from '../milvus/milvus.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AiSettingsController, AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { IndexingService } from './indexing.service.js';
import { OpenAiProvider } from './openai.provider.js';

@Module({
  imports: [SettingsModule, MilvusModule],
  controllers: [AiController, AiSettingsController],
  providers: [OpenAiProvider, IndexingService, AiService],
  exports: [AiService, IndexingService],
})
export class AiModule {}
