import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from 'dotenv';

const candidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../../.env'),
];

for (const path of candidates) {
  if (existsSync(path)) {
    config({ path, override: false, quiet: true });
  }
}

export function getOptionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value === '' ? undefined : value;
}

export function getEnv(name: string, fallback?: string): string {
  const value = getOptionalEnv(name);
  if (value !== undefined) return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`缺少必要的环境变量：${name}`);
}

export function getNumberEnv(name: string, fallback: number): number {
  const raw = getOptionalEnv(name);
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export function getCorsOrigins(): string[] {
  const raw = getOptionalEnv('CORS_ORIGIN') ?? 'http://localhost:5173,http://127.0.0.1:5173';
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
