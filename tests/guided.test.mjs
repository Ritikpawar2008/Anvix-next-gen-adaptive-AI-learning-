import test from 'node:test';
import assert from 'node:assert/strict';
import { LessonPlayer, validatePlayback } from '../src/pages/mentor/player.js';
import { blank } from '../src/pages/mentor/scene.js';
import { wave } from '../src/pages/mentor/recording.js';

test('microphone audio uses a bounded mono PCM recording', async () => {
  const clip = wave(new Float32Array([-2, 0, 1]), 16000);
  const bytes = new DataView(await clip.arrayBuffer());
  assert.equal(clip.type, 'audio/wav');
  assert.equal(bytes.getUint32(24, true), 16000);
  assert.equal(bytes.getUint32(40, true), 6);
  assert.equal(bytes.getInt16(44, true), -32767);
  assert.equal(bytes.getInt16(48, true), 32767);
  assert.throws(() => wave(new Float32Array(62 * 16000), 16000));
});

const cursor = { message: 1, segment: 0, revealed: 0, fraction: 0 };
const commands = ['x', 'y'].map((id) => ({ ...blank, id, op: 'add_rectangle' }));
const step = { narration: 'Step', subtitle: 'Step', expected_seconds: 4, start: 0, count: 2 };
const messages = [{}, { role: 'teacher', commands, segments: [step] }];

test('checkpoint rejects invalid captions, cursor ranges and offsets', () => {
  for (const changed of [{ message: 0 }, { fraction: 2 }, { revealed: -1 }, { segment: 1 }]) {
    assert.throws(() => validatePlayback(messages, { current: { ...cursor, ...changed } }));
  }
  for (const changed of [{ start: 1 }, { subtitle: 'Mismatch' }, { count: 1 }]) {
    assert.throws(() =>
      validatePlayback([{}, { ...messages[1], segments: [{ ...step, ...changed }] }], {
        current: cursor,
      }),
    );
  }
});

test('pausing a stroke keeps one mark, and replay does not duplicate it', () => {
  let scene = [],
    previews = 0;
  const board = {
    read: () => scene,
    plan: (next) => {
      scene = next;
    },
    animate: () => previews++,
    cancelPreview() {},
  };
  const player = new LessonPlayer({ update() {}, error: assert.fail });
  player.connect(
    () => board,
    () => {},
  );
  player.load(messages, { current: cursor });
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    player.playing = true;
    player.advance(0.15);
    assert.equal(previews, 1);
    assert.equal(scene.length, 0);
    player.pause();
    assert.equal(scene.length, 1);
    const checkpoint = player.snapshot();
    player.load(messages, checkpoint);
    player.advance(0.8);
    assert.equal(scene.length, 1);
    player.advance(1);
    assert.deepEqual(
      scene.map((c) => c.id),
      ['x', 'y'],
    );
    player.advance(1);
    assert.equal(scene.length, 2);
  } finally {
    delete globalThis.window;
  }
});

test('cancelled narration cannot take over the next lesson', async () => {
  let resolve;
  const request = () =>
    new Promise((done) => {
      resolve = done;
    });
  const player = new LessonPlayer({ request, update() {}, error: assert.fail });
  player.connect(
    () => ({ cancelPreview() {} }),
    () => {},
  );
  player.load(messages, { current: cursor });
  const pending = player.play();
  player.load([], null);
  resolve(new Blob());
  await pending;
  assert.equal(player.playing, false);
  assert.equal(player.snapshot().current, null);
  assert.equal(player.cache.size, 0);
});
