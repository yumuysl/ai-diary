import { createApiClient } from '@ai-diary/api-client';

const baseURL = import.meta.env.VITE_API_BASE_URL ?? '';

export const api = createApiClient({ baseURL });
