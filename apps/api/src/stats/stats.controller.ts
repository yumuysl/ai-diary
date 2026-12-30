import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  categoryStatsQuerySchema,
  heatmapQuerySchema,
  type CategoryStatsQuery,
  type HeatmapQuery,
} from '@ai-diary/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { StatsService } from './stats.service.js';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('heatmap')
  heatmap(@Query(new ZodValidationPipe(heatmapQuerySchema)) query: HeatmapQuery) {
    return this.statsService.heatmap(query.year);
  }

  @Get('categories')
  categoryStats(
    @Query(new ZodValidationPipe(categoryStatsQuerySchema)) query: CategoryStatsQuery,
  ) {
    return this.statsService.categoryStats(query.from, query.to);
  }
}
