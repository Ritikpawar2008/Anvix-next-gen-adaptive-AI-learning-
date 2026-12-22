import { client as api } from '../../lib/api.js';
export const client = (accessToken) => api(accessToken, '/notes');
export const fields = (row) => ({
  title: row.title,
  subject: row.subject || '',
  folder: row.metadata?.folder || '',
  tags: row.metadata?.tags || [],
  pinned: !!row.metadata?.pinned,
});
export function paragraphs(text = '') {
  return {
    type: 'doc',
    content: (text || '')
      .split('\n')
      .map((line) => ({
        type: 'paragraph',
        ...(line ? { content: [{ type: 'text', text: line }] } : {}),
      })),
  };
}
export const kind = (r) =>
  ['document', 'guide', 'deck'].includes(r.source_type) ? r.source_type : 'manual';
export const date = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function organize(rows, filters, sort, now) {
  return rows
    .filter((row) =>
      Object.entries(filters).every(([key, value]) => {
        if (!value) return true;
        if (key === 'tags') return row.tags?.includes(value);
        if (key === 'week') return Date.parse(row.updated_at) >= now - 7 * 86400000;
        return row[key] === value;
      }),
    )
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (sort === 'title' ? a.title.localeCompare(b.title) : b[sort].localeCompare(a[sort])),
    );
}
