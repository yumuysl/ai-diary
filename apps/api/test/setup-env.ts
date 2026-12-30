import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from 'dotenv';

for (const path of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')]) {
  if (existsSync(path)) {
    config({ path, override: false, quiet: true });
  }
}

process.env.NODE_ENV = 'test';
process.env.DISABLE_BACKGROUND_INDEXING = 'true';

if (process.env.TEST_DATABASE_URL) {
  // 所有集成测试只允许操作独立的测试数据库
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  process.env.DATABASE_URL = 'postgresql://invalid:invalid@127.0.0.1:5432/ai_diary_missing_test_db';
}

process.env.APP_SECRET ||= 'test-secret-for-vitest-0123456789abcdef';
process.env.APP_TIMEZONE ||= 'Asia/Shanghai';
