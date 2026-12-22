/**
 * Resolve the backend API origin.
 * - Uses VITE_API_BASE_URL when explicitly set (e.g. split-origin local dev).
 * - Falls back to same-origin ('') in browser environments such as Vercel Services
 *   and `vercel dev`, where `/api/*` is rewritten directly to the FastAPI backend.
 * - Returns null outside browsers when unconfigured so non-browser tests fail closed.
 */
export function getApiBase() {
  const configured = import.meta.env?.VITE_API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (typeof window !== 'undefined') return '';
  return null;
}
