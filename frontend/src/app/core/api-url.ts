declare global {
  interface Window { __NETPULSE__?: { apiUrl?: string } }
}

/**
 * Where the API lives. Empty means "the same website", which is how the dev server and Docker work.
 * On Netlify, config.js is written at build time with the address of the backend on Render.
 */
export function apiBase(): string {
  const value = (typeof window === 'undefined' ? '' : window.__NETPULSE__?.apiUrl ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(value) ? value : '';
}

export function apiUrl(path: string): string {
  return apiBase() + path;
}
