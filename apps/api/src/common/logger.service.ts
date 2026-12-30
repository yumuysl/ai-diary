import type { LoggerService } from '@nestjs/common';
import pino, { type Logger } from 'pino';
import { getOptionalEnv } from '../env.js';

type LogLevel = 'info' | 'error' | 'warn' | 'debug';

export class PinoLoggerService implements LoggerService {
  private readonly logger: Logger;

  constructor() {
    this.logger = pino({
      level: getOptionalEnv('LOG_LEVEL') ?? 'info',
      redact: {
        paths: [
          'req.headers.authorization',
          'apiKey',
          'chatApiKey',
          'embeddingApiKey',
          '*.apiKey',
          '*.chatApiKey',
          '*.embeddingApiKey',
          'password',
        ],
        censor: '[REDACTED]',
      },
    });
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('info', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  private write(level: LogLevel, message: unknown, params: unknown[]): void {
    const rest = [...params];
    let context: string | undefined;
    if (rest.length > 0 && typeof rest[rest.length - 1] === 'string') {
      context = rest.pop() as string;
    }

    if (message instanceof Error) {
      const meta = { ...(context ? { context } : {}), err: { message: message.message, stack: message.stack } };
      this.emit(level, meta, message.message);
      return;
    }
    if (typeof message === 'object' && message !== null) {
      const meta = { ...(message as Record<string, unknown>), ...(context ? { context } : {}) };
      this.emit(level, meta, context ?? 'Nest');
      return;
    }
    const meta = context ? { context } : {};
    const text = rest.length > 0 ? `${String(message)} ${rest.map((item) => String(item)).join(' ')}` : String(message);
    this.emit(level, meta, text);
  }

  private emit(level: LogLevel, meta: Record<string, unknown>, text: string): void {
    switch (level) {
      case 'error':
        this.logger.error(meta, text);
        break;
      case 'warn':
        this.logger.warn(meta, text);
        break;
      case 'debug':
        this.logger.debug(meta, text);
        break;
      default:
        this.logger.info(meta, text);
    }
  }
}
