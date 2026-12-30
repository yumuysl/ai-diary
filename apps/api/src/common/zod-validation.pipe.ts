import { Injectable, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { badRequest } from './errors.js';

@Injectable()
export class ZodValidationPipe<TSchema extends z.ZodType>
  implements PipeTransform<unknown, z.output<TSchema>>
{
  constructor(private readonly schema: TSchema) {}

  transform(value: unknown): z.output<TSchema> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      const firstMessage = issues[0]?.message ?? '格式错误';
      throw badRequest('VALIDATION_ERROR', `请求参数校验失败：${firstMessage}`, issues);
    }
    return result.data;
  }
}
