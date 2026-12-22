import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/auth/service.js';
import { validateNewPassword } from '../src/auth/validation.js';

test('account changes and password recovery use Auth and the correct return route', async () => {
  const calls = [];
  const auth = Object.fromEntries(
    ['resetPasswordForEmail', 'updateUser', 'signOut'].map((method) => [
      method,
      async (...args) => {
        calls.push([method, ...args]);
        return { data: {}, error: null };
      },
    ]),
  );
  const service = createAuthService({ auth });
  const saved = globalThis.location;
  globalThis.location = { origin: 'https://testing.invalid' };
  try {
    await service.resetPassword(' a@example.com ');
    await service.changeEmail(' b@example.com ');
    await service.changePassword('new', 'current');
    await service.changePassword('after-recovery');
    await service.signOut();
    await service.signOutAll();
  } finally {
    if (saved) globalThis.location = saved;
    else delete globalThis.location;
  }
  assert.deepEqual(calls, [
    [
      'resetPasswordForEmail',
      'a@example.com',
      { redirectTo: 'https://testing.invalid/reset-password' },
    ],
    [
      'updateUser',
      { email: 'b@example.com' },
      { emailRedirectTo: 'https://testing.invalid/profile' },
    ],
    ['updateUser', { password: 'new', current_password: 'current' }],
    ['updateUser', { password: 'after-recovery' }],
    ['signOut', { scope: 'local' }],
    ['signOut', { scope: 'global' }],
  ]);
});
test('password forms reject a weak or mismatched confirmation', () => {
  assert.ok(validateNewPassword({ password: 'weak', confirmPassword: 'weak' }).password);
  assert.ok(validateNewPassword({ password: 'DemoPhrase1', confirmPassword: '' }).confirmPassword);
  assert.deepEqual(
    validateNewPassword({ password: 'DemoPhrase1', confirmPassword: 'DemoPhrase1' }),
    {},
  );
});
test('a rejected email change is never reported as saved', async () => {
  const service = createAuthService({
    auth: { updateUser: async () => ({ error: { code: 'email_exists' } }) },
  });
  const old = globalThis.location;
  globalThis.location = { origin: 'https://testing.invalid' };
  try {
    await assert.rejects(service.changeEmail('used@example.com'), { code: 'email_exists' });
  } finally {
    if (old) globalThis.location = old;
    else delete globalThis.location;
  }
});
