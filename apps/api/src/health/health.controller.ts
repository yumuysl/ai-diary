import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { HealthResponse } from '@ai-diary/shared';
import { MilvusService } from '../milvus/milvus.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

function safeDetail(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 300);
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly milvusService: MilvusService,
  ) {}

  @Get()
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const dbStartedAt = Date.now();
    let database: HealthResponse['services']['database'];
    try {
      await this.prisma.ping();
      database = { status: 'up', latencyMs: Date.now() - dbStartedAt };
    } catch (error) {
      database = {
        status: 'down',
        latencyMs: Date.now() - dbStartedAt,
        detail: safeDetail(error),
      };
    }

    const milvusStartedAt = Date.now();
    const milvusHealth = await this.milvusService.health();
    const milvus: HealthResponse['services']['milvus'] = {
      status: milvusHealth.connected ? 'up' : 'down',
      latencyMs: Date.now() - milvusStartedAt,
      ...(milvusHealth.detail ? { detail: milvusHealth.detail.slice(0, 300) } : {}),
    };

    const overall: HealthResponse['status'] =
      database.status === 'down' ? 'error' : milvus.status === 'down' ? 'degraded' : 'ok';

    res.status(overall === 'error' ? 503 : 200);
    return {
      status: overall,
      timestamp: new Date().toISOString(),
      services: { database, milvus },
    };
  }
}
