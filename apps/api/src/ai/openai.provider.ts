import { Injectable } from '@nestjs/common';
import OpenAI from 'openai';
import type { ResolvedChatConfig, ResolvedEmbeddingConfig } from '../settings/settings.service.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class AiProviderError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = 'AiProviderError';
    this.code = code;
    this.status = status;
  }
}

function redactSecret(message: string, apiKey: string): string {
  let result = message;
  if (apiKey) result = result.split(apiKey).join('[REDACTED]');
  result = result.replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-***');
  return result.length > 400 ? `${result.slice(0, 400)}…` : result;
}

function normalizeProviderError(error: unknown, apiKey: string, action: string): AiProviderError {
  if (error instanceof AiProviderError) return error;
  const candidate = error as {
    status?: number;
    code?: string;
    name?: string;
    message?: string;
    error?: { message?: string };
  };
  const status = typeof candidate?.status === 'number' ? candidate.status : undefined;
  const rawMessage = candidate?.error?.message ?? candidate?.message ?? '未知错误';
  const message = redactSecret(rawMessage, apiKey);
  const name = candidate?.name ?? '';
  const code = candidate?.code ?? '';

  if (status === 401 || status === 403) {
    return new AiProviderError('AI_AUTH_FAILED', 'AI 服务鉴权失败，请检查 API Key 是否正确', status);
  }
  if (status === 429) {
    return new AiProviderError('AI_RATE_LIMITED', 'AI 服务请求过于频繁或额度不足，请稍后重试', status);
  }
  if (status === 404) {
    return new AiProviderError(
      'AI_MODEL_NOT_FOUND',
      'AI 服务返回 404，请检查 Base URL 与模型名称是否正确',
      status,
    );
  }
  if (status !== undefined && status >= 500) {
    return new AiProviderError('AI_REQUEST_FAILED', `${action}失败：AI 服务暂时不可用（${status}）`, status);
  }
  if (name === 'APIConnectionTimeoutError' || code === 'ETIMEDOUT' || code === 'ECONNABORTED') {
    return new AiProviderError('AI_TIMEOUT', `${action}超时，请稍后重试`);
  }
  if (name === 'APIConnectionError' || code === 'ECONNREFUSED' || code === 'ENOTFOUND') {
    return new AiProviderError('AI_REQUEST_FAILED', `无法连接 AI 服务，请检查 Base URL 与网络：${message}`);
  }
  if (status !== undefined && status >= 400) {
    return new AiProviderError('AI_REQUEST_FAILED', `${action}失败：${message}`, status);
  }
  return new AiProviderError('AI_REQUEST_FAILED', `${action}失败：${message}`);
}

@Injectable()
export class OpenAiProvider {
  private createClient(baseUrl: string, apiKey: string): OpenAI {
    return new OpenAI({
      apiKey,
      baseURL: baseUrl,
      timeout: 30_000,
      maxRetries: 0,
    });
  }

  async chat(
    config: ResolvedChatConfig,
    messages: ChatMessage[],
    options: { temperature?: number } = {},
  ): Promise<string> {
    const client = this.createClient(config.baseUrl, config.apiKey);
    try {
      const completion = await client.chat.completions.create({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.5,
      });
      const content = completion.choices?.[0]?.message?.content;
      if (typeof content === 'string' && content.trim().length > 0) {
        return content.trim();
      }
      if (Array.isArray(content)) {
        const text = content
          .map((part) => (typeof part === 'object' && part !== null && 'text' in part ? String(part.text) : ''))
          .join('')
          .trim();
        if (text) return text;
      }
      throw new AiProviderError('AI_INVALID_RESPONSE', 'AI 服务返回了空内容，请稍后重试');
    } catch (error) {
      throw normalizeProviderError(error, config.apiKey, 'AI 对话');
    }
  }

  async embed(config: ResolvedEmbeddingConfig, inputs: string[]): Promise<number[][]> {
    if (inputs.length === 0) return [];
    const client = this.createClient(config.baseUrl, config.apiKey);
    try {
      const response = await client.embeddings.create({
        model: config.model,
        input: inputs,
      });
      const data = [...response.data].sort((a, b) => a.index - b.index);
      return data.map((item) => item.embedding as number[]);
    } catch (error) {
      throw normalizeProviderError(error, config.apiKey, 'Embedding 请求');
    }
  }
}
