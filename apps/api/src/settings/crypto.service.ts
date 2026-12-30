import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { getOptionalEnv } from '../env.js';

const VERSION = 'v1';
const SALT = 'ai-diary-settings-salt-v1';

@Injectable()
export class CryptoService {
  private readonly key: Buffer;

  constructor() {
    const secret = getOptionalEnv('APP_SECRET');
    if (!secret || secret.length < 16) {
      throw new Error('APP_SECRET 未配置或长度不足 16 个字符，无法安全保存 AI API Key');
    }
    this.key = scryptSync(secret, SALT, 32);
  }

  encrypt(plainText: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      VERSION,
      iv.toString('base64url'),
      tag.toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }

  decrypt(payload: string): string {
    const parts = payload.split('.');
    if (parts.length !== 4 || parts[0] !== VERSION) {
      throw new Error('无效的密文格式');
    }
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const encrypted = Buffer.from(parts[3], 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  }

  tryDecrypt(payload: string | null | undefined): string | null {
    if (!payload) return null;
    try {
      return this.decrypt(payload);
    } catch {
      return null;
    }
  }

  maskApiKey(apiKey: string | null | undefined): string | null {
    if (!apiKey) return null;
    const trimmed = apiKey.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length <= 4) return '****';
    const prefix = trimmed.length >= 10 ? trimmed.slice(0, 3) : '';
    return `${prefix}****${trimmed.slice(-4)}`;
  }
}
