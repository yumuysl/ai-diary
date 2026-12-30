import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  createEntrySchema,
  listEntriesQuerySchema,
  onThisDayQuerySchema,
  updateEntrySchema,
  type CreateEntryInput,
  type ListEntriesQuery,
  type OnThisDayQuery,
  type UpdateEntryInput,
} from '@ai-diary/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DiaryService } from './diary.service.js';

@ApiTags('entries')
@Controller('entries')
export class DiaryController {
  constructor(private readonly diaryService: DiaryService) {}

  @Get()
  list(@Query(new ZodValidationPipe(listEntriesQuerySchema)) query: ListEntriesQuery) {
    return this.diaryService.list(query);
  }

  @Post()
  create(@Body(new ZodValidationPipe(createEntrySchema)) body: CreateEntryInput) {
    return this.diaryService.create(body);
  }

  // 注意：必须放在 :id 之前，避免 on-this-day 被当作 UUID 解析
  @Get('on-this-day')
  onThisDay(@Query(new ZodValidationPipe(onThisDayQuerySchema)) query: OnThisDayQuery) {
    return this.diaryService.onThisDay(query.date);
  }

  @Get(':id')
  getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.diaryService.getById(id);
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateEntrySchema)) body: UpdateEntryInput,
  ) {
    return this.diaryService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.diaryService.remove(id);
  }
}
