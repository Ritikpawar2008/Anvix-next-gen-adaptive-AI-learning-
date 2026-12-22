import { test } from 'node:test';
import assert from 'node:assert/strict';
import { organize, fields, paragraphs } from '../src/pages/study/api.js';
test('study filters respect pins, folders, subjects, tags, periods and types', () => {
  const now = Date.now();
  const a = {
    title: 'Z',
    tags: ['forces'],
    subject: 'Science',
    folder: 'Year 1',
    ext: 'pdf',
    status: 'ready',
    updated_at: new Date(now).toISOString(),
    pinned: true,
  };
  const b = { ...a, title: 'A', pinned: false, updated_at: '2025-01-01' };
  assert.deepEqual(organize([b, a], {}, 'title', now), [a, b]);
  assert.deepEqual(
    organize(
      [a, b],
      { tags: 'forces', subject: 'Science', week: true, folder: 'Year 1', ext: 'pdf', status: 'ready' },
      'updated_at',
      now,
    ),
    [a],
  );
  assert.deepEqual(organize([a, b], { pinned: true }, 'title', now), [a]);
  assert.deepEqual(organize([a, b], { tags: 'force' }, 'title', now), []);
});
test('editor text stays text and writes exclude ownership', () => {
  assert.equal(paragraphs('a\n<script>').content[1].content[0].text, '<script>');
  assert.equal(fields({ user_id: 'test' }).user_id, undefined);
});
