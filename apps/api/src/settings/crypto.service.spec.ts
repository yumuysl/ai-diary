import { describe, expect, it } from 'vitest';
import { CryptoService } from './crypto.service.js';

describe('CryptoService', () => {
  const crypto = new CryptoService();

  it('encrypts and decrypts a secret with AES-256-GCM', () => {
    const plain = 'sk-test-0123456789abcdef';
    const encrypted = crypto.encrypt(plain);
    expect(encrypted).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(encrypted).not.toContain(plain);
    expect(crypto.decrypt(encrypted)).toBe(plain);
  });

  it('uses a random IV for each encryption', () => {
    const first = crypto.encrypt('same-secret');
    const second = crypto.encrypt('same-secret');
    expect(first).not.toBe(second);
    expect(crypto.decrypt(first)).toBe('same-secret');
    expect(crypto.decrypt(second)).toBe('same-secret');
  });

  it('rejects tampered ciphertext', () => {
    const encrypted = crypto.encrypt('secret-value');
    const tampered = `${encrypted.slice(0, -2)}aa`;
    expect(() => crypto.decrypt(tampered)).toThrow();
    expect(crypto.tryDecrypt(tampered)).toBeNull();
  });

  it('masks API keys without leaking the middle part', () => {
    expect(crypto.maskApiKey('sk-test-0123456789abcdef')).toBe('sk-****cdef');
    expect(crypto.maskApiKey('1234')).toBe('****');
    expect(crypto.maskApiKey('')).toBeNull();
    expect(crypto.maskApiKey('abcdefgh')).toBe('****efgh');
  });
});
