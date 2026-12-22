// Manually invoked only, with explicit permission for temporary Supabase users.
// Node --env-file=backend/.env tests/mentor-live.mjs --disposable-users
import { createClient } from '@supabase/supabase-js';
import { randomUUID, randomBytes } from 'node:crypto';
import { createAuthService } from '../src/auth/service.js';
import { createInterface } from 'node:readline';
const { SUPABASE_URL: url, SUPABASE_ANON_KEY: pub, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (
  !process.argv.includes('--disposable-users') ||
  !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
  !pub ||
  !key
)
  throw Error('Live test not enabled');
const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}).auth.admin;
const created = [];
const output = (check, pass) => console.log(check, pass ? 'PASS' : 'FAIL');
function safeCode(e) {
  return /^[A-Za-z0-9_]{1,32}$/.test(e?.code) ? e.code : 'request_failed';
}
function expect(v, label) {
  if (!v) throw Object.assign(new Error(), { code: label });
}
async function account(first) {
  const email = 'anvix-qa-' + randomUUID() + '@example.com';
  const password = randomBytes(30).toString('base64url') + 'aA1!';
  const storage = new Map();
  const fresh = () =>
    createClient(url, pub, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: true,
        storage: {
          getItem: (k) => storage.get(k) ?? null,
          setItem: (k, v) => storage.set(k, v),
          removeItem: (k) => storage.delete(k),
        },
      },
    });
  const client = fresh(),
    service = createAuthService(client, '', 'http://127.0.0.1:5173');
  let user;
  if (first) {
    try {
      const signup = await service.signUp('ANVIX QA', email, password);
      user = signup.user;
      output('Public signup', !!user);
    } catch (e) {
      console.log('Public signup', safeCode(e));
    }
  }
  if (!user) {
    const response = await admin.generateLink({
      type: 'signup',
      email,
      password,
      options: { data: { full_name: 'ANVIX QA' } },
    });
    if (response.error) throw response.error;
    user = response.data.user;
    output('Signup link created without mail', !!user);
  }
  expect(user?.email === email && user.id, 'signup_mismatch');
  created.push({ email, id: user.id });
  const confirm = await admin.updateUserById(user.id, { email_confirm: true });
  if (confirm.error) throw confirm.error;
  await service.signIn(email, password);
  const restored = fresh();
  const current = await restored.auth.getUser();
  expect(current.data.user?.id === user.id, 'auth_restore');
  output('Login and fresh client restoration', true);
  const profile = await restored.from('profiles').select('id,full_name').eq('id', user.id).maybeSingle();
  output('Automatic profile', profile.data?.full_name === 'ANVIX QA');
  console.log('Profile row exists', !!profile.data);
  return {
    client: restored,
    id: user.id,
    service: createAuthService(restored, '', 'http://127.0.0.1:5173'),
  };
}
let a, b;
async function api(path, method = 'GET', body, who = a, expected = 200) {
  const token = (await who.client.auth.getSession()).data.session.access_token;
  const r = await fetch(
    'http://127.0.0.1:' + Number(process.env.BACKEND_PORT || 8000) + '/api/v1/' + path,
    {
      method,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(150000),
    },
  );
  console.log(method, path.replace(/[a-f0-9-]{32,}/g, '[id]'), r.status);
  if (r.status !== expected) {
    const err = await r.json().catch(() => ({}));
    if (typeof err.detail === 'string' && /^[a-z .,:0-9_-]{1,140}$/i.test(err.detail))
      console.log(err.detail);
    throw Object.assign(new Error(), { code: 'unexpected_http_status' });
  }
  if (r.headers.get('content-type').includes('ndjson')) {
    let count = 0,
      final;
    for (const line of (await r.text()).trim().split('\n')) {
      const part = JSON.parse(line);
      if (part.delta) count++;
      if (part.lesson) final = part.lesson;
      if (part.error) console.log('Stream failure', part.status);
    }
    console.log('Streamed text chunks', count);
    expect(final, 'stream_incomplete');
    return final;
  }
  return r.json();
}
async function scenario() {
  const dash = await api('dashboard');
  console.log('Dashboard', dash.overview.topics, 'topics', dash.activity.length, 'sessions');
  output('Profile name', dash.profile.full_name === 'ANVIX QA');
  const base = 'mentor/sessions';
  const lesson = await api(base, 'POST', { topic: 'Squares', mode: 'Learn', canvas: [] }, a, 201);
  const path = base + '/' + lesson.id;
  await api(path, 'GET', undefined, b, 404);
  const item = {
    id: 'note',
    op: 'add_text',
    owner: 'student',
    text: 'Student work',
    x: 5,
    y: 5,
    w: 300,
    h: 50,
  };
  const saved = await api(path + '/canvas', 'PUT', { revision: 0, canvas: [item] });
  output('Canvas restored', (await api(path + '/canvas')).canvas[0].text === 'Student work');
  const first = await api('mentor/chat', 'POST', {
    session_id: lesson.id,
    mode: 'Learn',
    revision: saved.revision,
    stream: true,
    question:
      'Briefly explain a square. Draw one large square with id square and ask me how many sides it has as an explicit check.',
  });
  const after = await api(path);
  output(
    'Teacher response in database',
    after.messages.length === 2 && after.messages[1].text === first.messages[1].text,
  );
  output(
    'AI drawing preserved student object',
    after.canvas.some((i) => i.owner === 'ai') && after.canvas.some((i) => i.id === 'note'),
  );
  const next = await api('mentor/chat', 'POST', {
    session_id: lesson.id,
    mode: 'Practice',
    revision: after.revision,
    stream: true,
    question: 'It has four equal sides. Evaluate this answer and highlight the existing square.',
  });
  output(
    'Highlight',
    next.canvas.some((i) => i.marked),
  );
  const events = await api(path + '/events');
  console.log('Events', events.length, 'last evaluation', events.at(-1)?.evaluation);
  const revised = await api('dashboard');
  console.log('Updated dashboard', revised.overview);
  for (const table of [
    'profiles',
    'mentor_sessions',
    'mentor_messages',
    'mentor_canvas_states',
    'mentor_session_events',
    'twin_concept_states',
  ]) {
    const col = table === 'profiles' ? 'id' : 'user_id';
    const own = await a.client.from(table).select('id').eq(col, a.id);
    const other = await b.client.from(table).select('id').eq(col, a.id);
    output(table + ' RLS', !!own.data?.length && other.data?.length === 0);
  }
  const blocked = await b.client
    .from('mentor_sessions')
    .update({ title: 'denied' })
    .eq('id', lesson.id)
    .select('id');
  output('Foreign update blocked', !!blocked.error || blocked.data?.length === 0);
  await api(path, 'PATCH', { title: 'QA renamed' });
  await api(path, 'DELETE');
  await api(path, 'GET', undefined, a, 404);
}
const rl = createInterface({ input: process.stdin, terminal: false });
try {
  a = await account(true);
  b = await account(false);
  console.log('Disposable users ready. Enter run or finish.');
  const timer = setTimeout(() => rl.close(), 25 * 60 * 1000);
  for await (const line of rl) {
    if (line.trim() === 'finish') break;
    if (line.trim() === 'permissions') {
      const session = await a.client
        .from('mentor_sessions')
        .insert({ user_id: a.id, topic: 'QA', teaching_mode: 'learn' })
        .select('id')
        .single();
      if (session.error) {
        console.log('Session creation', safeCode(session.error));
        continue;
      }
      const sid = session.data.id;
      for (const [table, payload] of Object.entries({
        mentor_canvas_states: { canvas_json: { revision: 0, canvas: [] } },
        mentor_messages: { role: 'assistant', content: 'test' },
        mentor_session_events: { event_type: 'question' },
      })) {
        const sample = { ...payload, user_id: a.id, session_id: sid };
        const own = await a.client.from(table).insert(sample).select('id').single();
        console.log(table, own.error ? safeCode(own.error) : 'insert ok');
        if (own.data) {
          const changed = await a.client.from(table).update(payload).eq('id', own.data.id).select('id');
          console.log('update', changed.error ? safeCode(changed.error) : changed.data.length);
        }
        const foreign = await b.client
          .from(table)
          .insert({ ...sample, user_id: b.id })
          .select('id');
        console.log('Foreign session insert blocked', !!foreign.error);
      }
      await a.client.from('mentor_sessions').delete().eq('id', sid);
    }
    if (line.trim() === 'run') {
      try {
        await scenario();
      } catch (e) {
        console.log('Scenario', safeCode(e));
      }
      console.log('Scenario finished.');
    }
  }
  clearTimeout(timer);
} catch (e) {
  console.log('Setup', safeCode(e), Number(e.status) || 0);
} finally {
  rl.close();
  for (const u of [a, b].filter(Boolean)) {
    try {
      await u.service.signOut();
      output('Logout', !(await u.client.auth.getSession()).data.session);
    } catch {
      output('Logout', false);
    }
  }
  for (const row of created) {
    try {
      const current = await admin.getUserById(row.id);
      if (current.data.user?.email !== row.email) throw Error();
      const removal = await admin.deleteUser(row.id);
      output('Temporary user removed', !removal.error);
    } catch {
      output('Temporary user removed', false);
    }
  }
}
