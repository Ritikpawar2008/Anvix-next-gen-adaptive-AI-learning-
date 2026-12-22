import test from 'node:test';
import assert from 'node:assert/strict';
import { readNdjsonStream } from '../src/pages/mentor/api.js';
import { LessonPlayer } from '../src/pages/mentor/player.js';
import { applyPlan, validateScene } from '../src/pages/mentor/scene.js';
import {
  MENTOR_STATUS,
  UNAVAILABLE_MESSAGE,
  createSubmitGuard,
  resolveStatusLabel,
  sanitizeErrorMessage,
} from '../src/pages/mentor/status.js';

test('status labels cover every student-facing reliability state', () => {
  assert.equal(resolveStatusLabel('preparing'), 'Preparing lesson...');
  assert.equal(resolveStatusLabel('generating'), 'Generating explanation...');
  assert.equal(resolveStatusLabel('whiteboard'), 'Preparing whiteboard...');
  assert.equal(resolveStatusLabel('narrating'), 'Starting narration...');
  assert.equal(resolveStatusLabel('retrying'), 'Temporarily busy, retrying...');
  assert.equal(resolveStatusLabel('switching'), 'Switching to verified fallback...');
  assert.equal(resolveStatusLabel('ready'), 'Lesson ready.');
  assert.equal(resolveStatusLabel('unknown-stage'), MENTOR_STATUS.preparing);
  assert.equal(UNAVAILABLE_MESSAGE, 'Unable to connect; your question is saved.');
});

test('raw technical provider errors are never shown to students', () => {
  assert.equal(
    sanitizeErrorMessage('Gemini is busy or rate limited. Please retry shortly.'),
    UNAVAILABLE_MESSAGE,
  );
  assert.equal(
    sanitizeErrorMessage('429 RESOURCE_EXHAUSTED: generativelanguage.googleapis.com quota exceeded'),
    UNAVAILABLE_MESSAGE,
  );
  assert.equal(sanitizeErrorMessage('API_KEY_INVALID: AIzaSySecretValue'), UNAVAILABLE_MESSAGE);
  assert.equal(sanitizeErrorMessage('<html>502 Bad Gateway</html>'), UNAVAILABLE_MESSAGE);
  assert.equal(sanitizeErrorMessage('{"error":{"code":503}}'), UNAVAILABLE_MESSAGE);
  assert.equal(sanitizeErrorMessage(''), UNAVAILABLE_MESSAGE);
  assert.equal(
    sanitizeErrorMessage('A response for this lesson is already in progress. Please wait a moment.'),
    'A response for this lesson is already in progress. Please wait a moment.',
  );
});

test('submit guard blocks synchronous duplicate submissions and resets cleanly', () => {
  const guard = createSubmitGuard();
  assert.equal(guard.isActive(), false);
  assert.equal(guard.tryEnter(), true);
  assert.equal(guard.isActive(), true);
  assert.equal(guard.tryEnter(), false);
  guard.exit();
  assert.equal(guard.isActive(), false);
  assert.equal(guard.tryEnter(), true);
});

test('NDJSON stream handler surfaces status updates, resets, deltas and final lesson', async () => {
  const lines =
    [
      JSON.stringify({ status: 'preparing' }),
      JSON.stringify({ status: 'retrying' }),
      JSON.stringify({ status: 'switching' }),
      JSON.stringify({ reset: true }),
      JSON.stringify({ status: 'generating' }),
      JSON.stringify({ delta: 'Photosynthesis ' }),
      JSON.stringify({ delta: 'uses light.' }),
      JSON.stringify({ status: 'whiteboard' }),
      JSON.stringify({ status: 'ready' }),
      JSON.stringify({ lesson: { id: 's1', revision: 1, messages: [] } }),
    ].join('\n') + '\n';

  const statuses = [];
  let resets = 0;
  let text = '';
  const response = new Response(new Blob([lines]), {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson' },
  });

  const lesson = await readNdjsonStream(
    response,
    undefined,
    (d) => {
      text += d;
    },
    (s) => {
      statuses.push(s);
    },
    () => {
      resets++;
      text = '';
    },
  );
  assert.deepEqual(statuses, ['preparing', 'retrying', 'switching', 'generating', 'whiteboard', 'ready']);
  assert.equal(resets, 1);
  assert.equal(text, 'Photosynthesis uses light.');
  assert.equal(lesson.revision, 1);
});

test('NDJSON stream handler sanitizes raw provider error packets and early disconnects', async () => {
  const errorResponse = new Response(
    new Blob([JSON.stringify({ error: 'Gemini 429 RESOURCE_EXHAUSTED raw detail', status: 503 }) + '\n']),
    { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } },
  );
  await assert.rejects(
    () => readNdjsonStream(errorResponse, undefined, () => {}, () => {}),
    (err) => err.message === UNAVAILABLE_MESSAGE,
  );

  const truncatedResponse = new Response(new Blob([JSON.stringify({ status: 'preparing' }) + '\n']), {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson' },
  });
  await assert.rejects(
    () => readNdjsonStream(truncatedResponse, undefined, () => {}, () => {}),
    (err) => err.message === UNAVAILABLE_MESSAGE,
  );
});

test('continuous LessonPlayer sync advances segments seamlessly without replaying marks', () => {
  let scene = [];
  const board = {
    read: () => scene,
    plan: (next) => {
      scene = next;
    },
    animate: () => {},
    cancelPreview: () => {},
  };
  const updates = [];
  const player = new LessonPlayer({
    request: async () => new Blob(),
    update: (u) => updates.push(u),
    error: assert.fail,
    status: () => {},
  });
  player.connect(() => board, () => {});
  const msgs = [
    {},
    {
      role: 'teacher',
      lesson_title: 'Heart',
      commands: [
        { x: 10, y: 10, w: 100, h: 100, color: 'ink', text: 'heart', points: [], marked: false, id: 'v1', op: 'add_figure' },
        { x: 20, y: 20, w: 100, h: 40, color: 'ink', text: 'Right Atrium', points: [], marked: false, id: 'v2', op: 'add_text' },
      ],
      segments: [
        { narration: 'First part.', subtitle: 'First part.', expected_seconds: 3, start: 0, count: 1 },
        { narration: 'Second part.', subtitle: 'Second part.', expected_seconds: 3, start: 1, count: 1 },
      ],
    },
  ];
  player.load(msgs, { current: { message: 1, segment: 0, revealed: 0, fraction: 0 }, suspended: [] });
  player.timeline = [
    { start: 0.0, end: 2.0 },
    { start: 2.22, end: 4.5 },
  ];
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    player._syncTimeline(2.3);
    assert.equal(player.cursor.segment, 1);
    assert.deepEqual(scene.map((o) => o.id), ['v1']);
    player._syncTimeline(4.45);
    assert.deepEqual(scene.map((o) => o.id), ['v1', 'v2']);
    assert.equal(updates.at(-1).subtitle, 'Second part.');
  } finally {
    delete globalThis.window;
  }
});

test('scene validator accepts valid add_image and rejects unsafe URLs or bad asset IDs', () => {
  const validId = '0123456789abcdef0123456789abcdef';
  const good = {
    id: 'v1',
    op: 'add_image',
    x: 45,
    y: 76,
    w: 820,
    h: 770,
    color: 'ink',
    text: 'Motherboard diagram',
    points: [],
    marked: false,
    note: 'Motherboard · Wikimedia Commons',
    asset_id: validId,
    attribution: 'Wikimedia Commons · CC BY-SA 4.0',
    source_url: 'https://commons.wikimedia.org/wiki/File:Motherboard.png',
  };
  const { scene } = applyPlan([], [good]);
  assert.equal(scene.length, 1);
  assert.equal(scene[0].asset_id, validId);
  assert.doesNotThrow(() => validateScene(scene));

  assert.throws(() => applyPlan([], [{ ...good, asset_id: 'not-hex' }]), /Invalid drawing instruction/);
  assert.throws(() => applyPlan([], [{ ...good, asset_id: '../etc/passwd' }]), /Invalid drawing instruction/);
  assert.throws(
    () => applyPlan([], [{ ...good, source_url: 'javascript:alert(1)' }]),
    /Invalid drawing instruction/,
  );
  assert.throws(
    () => applyPlan([], [{ ...good, source_url: 'http://commons.wikimedia.org/wiki/File:A.png' }]),
    /Invalid drawing instruction/,
  );
});

test('LessonPlayer tracks visual completion, spotlight sync, failed draws, and voice fallback notes', async () => {
  const highlights = [];
  const errors = [];
  const updates = [];
  let scene = [];
  let shouldDrop = false;
  const board = {
    read: () => scene,
    plan: (next) => {
      if (!shouldDrop) scene = next;
    },
    hasObject: (id) => scene.some((o) => o.id === id),
    highlight: (ids) => highlights.push(ids),
    animate: () => {},
    cancelPreview: () => {},
    prepare: async () => {},
  };
  const player = new LessonPlayer({
    request: async () => ({
      clip: new Blob([new Uint8Array(64)], { type: 'audio/wav' }),
      voice: 'windows-en-IN',
      voiceNote: 'Primary natural voice is temporarily busy. Using local Indian English backup voice (Windows Heera).',
      timeline: [{ start: 0, end: 2 }],
    }),
    update: (u) => updates.push(u),
    error: (msg) => errors.push(msg),
    status: () => {},
  });
  player.connect(() => board, () => {});

  // 1. Legacy lesson with zero commands sets visualState='failed' on load.
  const emptyLesson = [
    {},
    {
      role: 'teacher',
      lesson_title: 'Blank Legacy',
      diagram: 'hydroelectric power plant',
      commands: [],
      segments: [
        { narration: 'First sentence.', subtitle: 'First sentence.', expected_seconds: 2, start: 0, count: 0 },
        { narration: 'Second sentence.', subtitle: 'Second sentence.', expected_seconds: 2, start: 0, count: 0 },
      ],
    },
  ];
  player.load(emptyLesson, { current: { message: 1, segment: 0, revealed: 0, fraction: 0 }, suspended: [] });
  assert.equal(updates.at(-1).visualState, 'failed');

  // 2. Normal lesson transitions preparing/rendered -> annotated and spotlights newly revealed marks.
  const realLesson = [
    {},
    {
      role: 'teacher',
      lesson_title: 'Hydro',
      diagram: 'annotated',
      commands: [
        { id: 'v1', op: 'add_figure', x: 10, y: 10, w: 100, h: 100, color: 'ink', text: 'hydroelectric', points: [], marked: false },
        { id: 'v2', op: 'add_text', x: 120, y: 10, w: 100, h: 40, color: 'ink', text: 'Reservoir', points: [], marked: false },
      ],
      segments: [
        { narration: 'Look at the reservoir.', subtitle: 'Look at the reservoir.', expected_seconds: 2, start: 0, count: 2 },
      ],
    },
  ];
  player.load(realLesson, { current: { message: 1, segment: 0, revealed: 0, fraction: 0 }, suspended: [] });
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    player.advance(1);
    assert.equal(player.cursor.revealed, 2);
    assert.equal(player.visualState, 'annotated');
    assert.deepEqual(highlights.at(-1), ['v2']);

    // 3. When board fails to materialize an object, revealed must NOT advance silently.
    scene = [];
    shouldDrop = true;
    player.load(realLesson, { current: { message: 1, segment: 0, revealed: 0, fraction: 0 }, suspended: [] });
    player.advance(1);
    assert.equal(player.cursor.revealed, 0);
    assert.equal(player.visualState, 'failed');
    assert.ok(errors.length >= 1);
  } finally {
    delete globalThis.window;
  }
});
