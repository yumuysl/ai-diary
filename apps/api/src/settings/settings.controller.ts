import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { generalSettingsUpdateSchema, type GeneralSettingsUpdateInput } from '@ai-diary/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SettingsService } from './settings.service.js';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('general')
  getGeneral() {
    return this.settingsService.getGeneralSettings();
  }

  @Patch('general')
  updateGeneral(
    @Body(new ZodValidationPipe(generalSettingsUpdateSchema)) body: GeneralSettingsUpdateInput,
  ) {
    return this.settingsService.updateGeneralSettings(body);
  }
}
