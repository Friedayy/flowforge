import { createAuthClient } from 'better-auth/react';
export const api = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000';
export const authClient = createAuthClient({
  baseURL: api,
  fetchOptions: { credentials: 'include' },
});
