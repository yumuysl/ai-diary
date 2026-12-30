import 'reflect-metadata';
import './env.js';
import { RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/http-exception.filter.js';
import { PinoLoggerService } from './common/logger.service.js';
import { getCorsOrigins, getEnv, getNumberEnv } from './env.js';

async function bootstrap(): Promise<void> {
  const adapter = new ExpressAdapter();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, adapter, {
    bufferLogs: true,
    bodyParser: false,
  });

  const logger = new PinoLoggerService();
  app.useLogger(logger);
  app.enableShutdownHooks();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.enableCors({
    origin: getCorsOrigins(),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type,Accept',
    credentials: false,
  });

  app.setGlobalPrefix('api/v1', {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });
  app.useGlobalFilters(new AllExceptionsFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('AI Diary API')
    .setDescription('AI 日记本服务端 REST API 文档')
    .setVersion('1.0.0')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const host = getEnv('HOST', '127.0.0.1');
  const port = getNumberEnv('PORT', 3000);
  await app.listen(port, host);

  logger.log(`API 已启动：http://${host}:${port}`, 'Bootstrap');
  logger.log(`OpenAPI 文档：http://${host}:${port}/api/docs`, 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  console.error('API 启动失败：', error);
  process.exit(1);
});
