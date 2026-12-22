import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { validateConfig, validateForm, authErrorMessage, safeReturnPath } from '../src/auth/validation.js';
import { createAuthService } from '../src/auth/service.js';
import { isSignedIn, observeSession } from '../src/auth/observeSession.js';

test('only a session with both a Supabase subject and bearer token opens the workspace', () => {
  assert.equal(isSignedIn(null), false);
  assert.equal(isSignedIn({ user: { email: 'preview@example.invalid' }, access_token: '' }), false);
  assert.equal(isSignedIn({ user: { id: 'learner' }, access_token: ' ' }), false);
  assert.equal(isSignedIn({ access_token: 'token' }), false);
  assert.equal(isSignedIn({ user: { id: 'learner' }, access_token: 'token' }), true);
});

const valid = { fullName: 'Ada Learner', email: ' ada@example.com ', password: 'Learning42!', confirmPassword: 'Learning42!' };
test('validation covers empty fields, email, weak passwords, mismatch and name limits', () => {
  assert.deepEqual(validateForm('signup', valid), {});
  assert.equal(Object.keys(validateForm('signup', { fullName: '', email: '', password: '', confirmPassword: '' })).length, 3);
  assert.ok(validateForm('signup', { ...valid, fullName: 'x'.repeat(101) }).fullName);
  assert.ok(validateForm('login', { ...valid, email: 'bad@' }).email);
  assert.ok(validateForm('signup', { ...valid, password: 'short' }).password);
  assert.ok(validateForm('signup', { ...valid, password: 'lowercase42!' }).password);
  assert.ok(validateForm('signup', { ...valid, confirmPassword: 'different' }).confirmPassword);
  assert.deepEqual(validateForm('login', { ...valid, password: 'legacy' }), {});
  assert.ok(validateForm('login', { ...valid, password: '' }).password);
});

test('session events win restoration races and cleanup prevents updates', async () => {
  let emit;
  let restore;
  let unsubscribed = false;
  const changes = [];
  const client = { auth: {
    onAuthStateChange: callback => { emit = callback; return { data: { subscription: { unsubscribe: () => { unsubscribed = true; } } } }; },
    getSession: () => new Promise(resolve => { restore = resolve; }),
  } };
  const stop = observeSession(client, state => changes.push(state));
  emit('SIGNED_OUT', null);
  restore({ data: { session: { user: { id: 'old-session' } } }, error: null });
  await Promise.resolve();
  assert.equal(changes.length, 1);
  assert.equal(changes[0].session, null);
  stop();
  emit('SIGNED_IN', {});
  assert.equal(changes.length, 1);
  assert.ok(unsubscribed);
});

test('restoration failures settle loading with a recoverable message', async () => {
  const changes = [];
  const client = { auth: {
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    getSession: () => Promise.reject(new TypeError('offline')),
  } };
  const stop = observeSession(client, state => changes.push(state));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(changes[0].session, null);
  assert.match(changes[0].error, /connection/);
  stop();
});
test('missing, placeholder, malformed and private credentials are rejected', () => {
  assert.ok(validateConfig('', ''));
  assert.ok(validateConfig('https://your-project-ref.supabase.co', 'your-supabase-anon-key'));
  assert.ok(validateConfig('invalid', 'key'));
  assert.ok(validateConfig('http://example.com', 'sb_publishable_test'));
  assert.ok(validateConfig('https://example.com', 'sb_secret_test'));
  const token = `e30.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.test`;
  assert.ok(validateConfig('https://example.com', token));
  assert.equal(validateConfig('https://example.supabase.co', 'sb_publishable_test'), '');
});
test('return routes cannot escape the protected app', () => {
  for (const path of ['//evil.com', 'https://evil.com', '/signup', '/dashboardevil', null]) assert.equal(safeReturnPath(path), '/dashboard');
  assert.equal(safeReturnPath('/dashboard/settings?tab=profile'), '/dashboard/settings?tab=profile');
});
test('configuration and provider errors are honest and safe', async () => {
  assert.throws(() => createAuthService(null, 'Setup required').signIn('a', 'b'), { code: 'configuration_required' });
  assert.doesNotMatch(authErrorMessage({ code: 'email_not_confirmed' }), /inbox|spam/i);
  assert.match(authErrorMessage({ code: 'email_not_confirmed' }), /Email Confirmation/);
  assert.match(authErrorMessage({ code: 'over_email_send_rate_limit' }), /email rate limit.*Email Confirmation/i);
  assert.match(authErrorMessage({ message: 'email rate limit exceeded', status: 429 }), /email rate limit/i);
  assert.match(authErrorMessage({ status: 429, message: 'rate limit' }), /Too many authentication requests/i);
  assert.match(authErrorMessage({ message: 'Email not confirmed' }), /not confirmed/i);
  assert.match(authErrorMessage({ message: 'Database error saving new user' }), /profile trigger/i);
  assert.doesNotMatch(authErrorMessage({ code: 'email_address_invalid' }), /confirmation link/i);
  assert.doesNotMatch(authErrorMessage({ code: 'user_already_exists' }), /reset/i);
  assert.match(authErrorMessage({ code: 'invalid_credentials' }), /incorrect/);
  assert.doesNotMatch(authErrorMessage({ code: 'unexpected_failure', message: 'internal boom' }), /incorrect/i);
  assert.match(authErrorMessage(new TypeError('network')), /connection/);
  assert.doesNotMatch(authErrorMessage(new Error('private upstream detail')), /private/);
  const service = createAuthService({ auth: { signInWithPassword: async () => ({ error: { code: 'invalid_credentials' } }) } }, '');
  await assert.rejects(service.signIn('a', 'b'), { code: 'invalid_credentials' });
});

test('concurrent signup and login calls are deduplicated into one request', async () => {
  let signUpCalls = 0;
  let signInCalls = 0;
  let releaseSignUp;
  let releaseSignIn;
  const service = createAuthService({
    auth: {
      signUp: () => { signUpCalls += 1; return new Promise(resolve => { releaseSignUp = () => resolve({ data: { session: null, user: { id: 'u1' } }, error: null }); }); },
      signInWithPassword: () => { signInCalls += 1; return new Promise(resolve => { releaseSignIn = () => resolve({ data: { session: { access_token: 't', user: { id: 'u1' } } }, error: null }); }); },
    },
  }, '');
  const p1 = service.signUp('Ada', 'ada@example.com', 'Learning42!');
  const p2 = service.signUp('Ada', 'ada@example.com', 'Learning42!');
  assert.equal(signUpCalls, 1);
  releaseSignUp();
  await Promise.all([p1, p2]);
  const s1 = service.signIn('ada@example.com', 'Learning42!');
  const s2 = service.signIn('ada@example.com', 'Learning42!');
  assert.equal(signInCalls, 1);
  releaseSignIn();
  await Promise.all([s1, s2]);
  // After settlement, a subsequent call is allowed again.
  const s3 = service.signIn('ada@example.com', 'Learning42!');
  assert.equal(signInCalls, 2);
  releaseSignIn();
  await s3;
});

test('real Supabase SDK: signup (immediate session), login, persistence, refresh, logout (mock transport)', async () => {
  const requests = [];
  const storage = new Map();
  const storageAdapter = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  const user = { id: 'b9cd28a6-efdd-4c99-a34a-3e4d7e1f1234', email: 'ada@example.com', aud: 'authenticated', role: 'authenticated', user_metadata: { full_name: 'Ada Learner' }, identities: [{ id: 'test' }] };
  const jwt = `e30.${Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test`;
  const session = { access_token: jwt, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, user };
  const mockFetch = async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ url: String(url), body, method: options.method });
    let payload = {};
    if (String(url).includes('/token')) payload = session;
    else if (String(url).includes('/signup')) payload = session;
    else if (String(url).includes('/user')) payload = user;
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const options = { auth: { storage: storageAdapter, autoRefreshToken: false, persistSession: true, detectSessionInUrl: false }, global: { fetch: mockFetch } };
  const client = createClient('https://auth-test.supabase.co', 'sb_publishable_test', options);
  const events = [];
  const { data: { subscription } } = client.auth.onAuthStateChange(event => events.push(event));
  const service = createAuthService(client, '');
  const signupResult = await service.signUp(valid.fullName, valid.email, valid.password);
  const signup = requests.find(item => item.url.includes('/signup'));
  assert.equal(signup.body.data.full_name, valid.fullName);
  assert.equal(signup.body.email, 'ada@example.com');
  assert.equal(signup.url.includes('redirect_to='), false);
  assert.equal(signupResult.session.user.id, user.id);
  assert.ok(events.includes('SIGNED_IN'));
  assert.equal((await client.auth.getSession()).data.session.user.id, user.id);
  await service.signOut();
  assert.equal((await client.auth.getSession()).data.session, null);
  await service.signIn(valid.email, valid.password);
  assert.equal((await client.auth.getSession()).data.session.user.id, user.id);
  assert.ok(storage.size > 0);
  const restored = createClient('https://auth-test.supabase.co', 'sb_publishable_test', options);
  assert.equal((await restored.auth.getSession()).data.session.user.id, user.id);
  await client.auth.refreshSession();
  assert.ok(events.includes('TOKEN_REFRESHED'));
  await service.signOut();
  assert.equal((await client.auth.getSession()).data.session, null);
  assert.ok(events.includes('SIGNED_OUT'));
  subscription.unsubscribe();
});
