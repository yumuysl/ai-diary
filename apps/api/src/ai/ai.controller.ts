import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  aiAskSchema,
  aiAssistSchema,
  aiSettingsUpdateSchema,
  suggestClassificationSchema,
  type AiAskInput,
  type AiAssistInput,
  type AiSettingsUpdateInput,
  type SuggestClassificationInput,
} from '@ai-diary/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SettingsService } from '../settings/settings.service.js';
import { AiService } from './ai.service.js';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('status')
  status() {
    return this.aiService.getStatus();
  }

  @Post('assist')
  assist(@Body(new ZodValidationPipe(aiAssistSchema)) body: AiAssistInput) {
    return this.aiService.assist(body);
  }

  @Post('suggest-classification')
  suggestClassification(
    @Body(new ZodValidationPipe(suggestClassificationSchema)) body: SuggestClassificationInput,
  ) {
    return this.aiService.suggestClassification(body);
  }

  @Post('ask')
  ask(@Body(new ZodValidationPipe(aiAskSchema)) body: AiAskInput) {
    return this.aiService.ask(body);
  }

  @Post('reindex')
  @HttpCode(202)
  reindex() {
    return this.aiService.reindex();
  }
}

@ApiTags('settings')
@Controller('settings/ai')
export class AiSettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly aiService: AiService,
  ) {}

  @Get()
  getSettings() {
    return this.settingsService.getPublicAiSettings();
  }

  @Put()
  updateSettings(
    @Body(new ZodValidationPipe(aiSettingsUpdateSchema)) body: AiSettingsUpdateInput,
  ) {
    return this.aiService.updateAiSettings(body);
  }

  @Post('test')
  @HttpCode(200)
  testConnection() {
    return this.aiService.testConnection();
  }
}
