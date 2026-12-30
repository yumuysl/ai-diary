import { Module } from '@nestjs/common';
import { MilvusModule } from '../milvus/milvus.module.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [MilvusModule],
  controllers: [HealthController],
})
export class HealthModule {}
