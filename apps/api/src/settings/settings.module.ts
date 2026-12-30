import { Module } from '@nestjs/common';
import { CryptoService } from './crypto.service.js';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

@Module({
  controllers: [SettingsController],
  providers: [CryptoService, SettingsService],
  exports: [CryptoService, SettingsService],
})
export class SettingsModule {}
