import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { DiaryController } from './diary.controller.js';
import { DiaryService } from './diary.service.js';

@Module({
  imports: [SettingsModule, AiModule],
  controllers: [DiaryController],
  providers: [DiaryService],
})
export class DiaryModule {}
