import test from 'node:test';
import assert from 'node:assert/strict';
import { detailLabel, domains, levels } from '../src/pages/practice/profile.js';
import { client } from '../src/lib/api.js';
test('onboarding uses appropriate optional prompts and accepts unfamiliar disciplines', () => {
  assert.match(detailLabel('Law'), /legal/);
  assert.match(detailLabel('Engineering'), /semester/);
  assert.match(detailLabel('Public transport'), /Topics/);
  assert.ok(domains.includes('Computer Science / IT'));
  assert.equal(levels.length, 4);
});
test('shared request utility refuses an unconfigured endpoint', async () => {
  await assert.rejects(
    client(() => {
      throw Error('should not ask for secrets');
    })('/simulation/runs'),
    /Configure/,
  );
});
