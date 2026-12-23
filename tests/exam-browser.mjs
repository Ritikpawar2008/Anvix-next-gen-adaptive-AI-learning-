// Opt-in against a local QA build only. Never collect a trace or print auth headers.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(resolve(process.env.TEMP, 'anvix-exam-qa/package.json'))(
  'playwright-core',
);
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
assert(process.argv.includes('--disposable-user') && url.endsWith('.supabase.co') && key);
const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  .auth.admin;
const email = 'anvix-exam-' + randomUUID() + '@example.com',
  password = randomUUID() + 'Aa2!';
const base = 'http://localhost:5187',
  out = resolve(process.env.ANVIX_EVIDENCE || 'exam-evidence');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
const shot = async (name) =>
  page.screenshot({
    path: join(out, name + '.png'),
    fullPage: true,
    maskColor: '#192a37',
    mask: [page.getByText(email, { exact: true })],
  });
page.on('pageerror', (e) => console.log('page error', e.name));
page.on('response', (r) => {
  if (r.status() >= 400)
    console.log('HTTP', r.status(), new URL(r.url()).pathname.split('/').slice(0, 4).join('/'));
});
let id, cleanup;
try {
  const user = await auth.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: 'Capstone QA' },
  });
  id = user.data.user?.id;
  assert(id);
  await page.goto(base + '/dashboard');
  await page.waitForURL('**/login*');
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(password);
  await page.locator('button[type=submit]').first().click();
  await page.waitForURL('**/dashboard');
  const call = async (path, method = 'GET', body) =>
    page.evaluate(
      async (args) => {
        const { supabase } = await import('/src/lib/supabase.js');
        const { client } = await import('/src/lib/api.js');
        return client(async () => (await supabase.auth.getSession()).data.session.access_token)(
          ...args,
        );
      },
      [path, method, body],
    );
  if (process.argv.includes('--onboard')) {
    const dialog = page.getByRole('dialog', { name: 'Learning preferences' });
    await dialog.getByRole('button', { name: 'Science', exact: true }).click();
    await dialog.getByRole('button', { name: 'Develop practical skills' }).click();
    await dialog.getByLabel('School or college').fill('QA College');
    await dialog.getByLabel('Daily study minutes').fill('40');
    await dialog.getByLabel('Education level').fill('Diploma');
    await dialog.getByRole('button', { name: 'Save preferences' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('.day-plan').first().waitFor();
    const settings = await call('/auth/settings');
    assert.equal(settings.teaching.daily_minutes, 40);
    assert.equal(settings.personal.education_level, 'Diploma');
    assert.equal(settings.education.Science.institution, 'QA College');
    assert(!(await dialog.isVisible()));
    console.log('New account learning setup and reload PASS');
  } else
    await call('/auth/learning-profile', 'PUT', {
      domains: ['Science'],
      goals: ['Problem solving'],
      level: 'Beginner',
    });
  await page.goto(base + '/profile');
  await page.getByText('Learning preferences', { exact: true }).first().click();
  await page.getByText('Explanation language', { exact: false }).first().waitFor();
  await shot('preferences');
  console.log('Login, guard and preferences loaded');
  if (process.argv.includes('--voice')) {
    for (const [language, text] of Object.entries({
      English: 'Hello! Let us explore how forces change motion.',
      Hindi: 'नमस्ते! आज हम बल के बारे में सीखेंगे।',
      Hinglish: 'हेलो! आज हम force को एक simple example से समझेंगे।',
    })) {
      const result = await page.evaluate(
        async ({ language, text }) => {
          const { supabase } = await import('/src/lib/supabase.js');
          const r = await fetch('http://127.0.0.1:8017/api/v1/mentor/voice/speak-lesson', {
            method: 'POST',
            headers: {
              Authorization:
                'Bearer ' + (await supabase.auth.getSession()).data.session.access_token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ language, segments: [{ text }] }),
          });
          if (!r.ok) return { error: r.status };
          const audio = new Audio(URL.createObjectURL(await r.blob()));
          await audio.play();
          await new Promise((resolve) => setTimeout(resolve, 300));
          audio.pause();
          const paused = audio.paused && audio.currentTime > 0;
          await audio.play();
          await new Promise((resolve, reject) => {
            audio.onended = resolve;
            audio.onerror = reject;
          });
          URL.revokeObjectURL(audio.src);
          return {
            paused,
            seconds: audio.currentTime,
            ended: audio.ended,
            provider: r.headers.get('X-Mentor-Voice'),
          };
        },
        { language, text },
      );
      console.log(language, result);
      assert(result.ended && result.paused);
    }
  }
  if (process.argv.includes('--academic')) {
    await page.getByRole('button', { name: 'Academic syllabus' }).click();
    await page.getByText('Upload syllabus', { exact: true }).click();
    const file = page.locator('input[type=file]').last();
    const uploaded = page.waitForResponse(
      (r) => r.url().endsWith('/notes/upload') && r.status() === 201,
    );
    await file.setInputFiles({
      name: 'capstone.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'Semester 2. Science. Unit 1: Forces. Topics: inertia, mass and acceleration. Outcome: distinguish mass and acceleration.',
      ),
    });
    const doc = await (await uploaded).json();
    cleanup = async () => {
      const path = '/notes/' + doc.id;
      const { version } = await call(path);
      await call(path, 'DELETE', { version });
    };
    await page.getByText('Proposed outline only.', { exact: false }).waitFor({ timeout: 100000 });
    await shot('syllabus');
    page.once('dialog', (d) => d.accept());
    await page.getByText('Confirm reviewed syllabus').click();
    await page.getByText('Syllabus confirmed.', { exact: false }).waitFor();
    assert(
      (await call('/notes/academic/syllabi'))[0].outline.units.toLowerCase().includes('inertia'),
    );
    console.log('Syllabus upload, extraction, review, persistence PASS');
    if (process.argv.includes('--master')) {
      await page.goto(base + '/dashboard');
      const action = page.getByRole('button', { name: /Mark complete/ }).first();
      await action.waitFor();
      const offer = () =>
        page.evaluate(() =>
          window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })),
        );
      await offer();
      await page.getByRole('button', { name: 'Not now' }).click();
      await offer();
      assert.equal(await page.locator('.install-invite').count(), 0);
      await page.evaluate(() => {
        localStorage.removeItem('anvix.installAfter');
        dispatchEvent(new Event('appinstalled'));
      });
      await offer();
      assert.equal(await page.locator('.install-invite').count(), 0);
      console.log('Controlled install event dismissal and installed suppression PASS');
      await shot('plan');
      await action.click();
      await page.getByText('Finished today').waitFor();
      await page.reload();
      await page.getByText('Finished today').waitFor();
      const saved = await call('/twin/plan');
      assert(saved.done.length === 1 && saved.done[0].minutes <= saved.limit);
      await page.goto(base + '/profile?section=4');
      await page.getByText(/Scheduled browser delivery/).waitFor();
      await page.getByLabel('Daily reminder', { exact: true }).fill('09:10');
      await page.getByRole('switch', { name: 'Study reminders' }).check();
      await page.locator('button.ps-primary:not([type=button])').last().click();
      await page
        .getByText(/changes saved|saved successfully|settings saved|preferences saved/i)
        .first()
        .waitFor({ timeout: 6000 })
        .catch(() => {});
      assert.equal((await call('/auth/settings')).notifications.at, '09:10');
      await shot('reminders');
      console.log('Daily task, refresh and reminder preference persistence PASS');
    }
    await cleanup();
    cleanup = null;
  }
  if (process.argv.includes('--practice')) {
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().includes('/simulation/'))
        r.json()
          .then((d) =>
            console.log(
              'Practice issue',
              typeof d.detail === 'string' ? d.detail : 'Request rejected',
            ),
          )
          .catch(() => {});
    });
    await page.goto(base + '/practice');
    await page
      .locator('.scenario-picks button:has(small)')
      .first()
      .or(page.locator('.scenario-picks [role=alert]'))
      .waitFor({ timeout: 100000 });
    if (await page.locator('.scenario-picks [role=alert]').count()) {
      console.log('Suggestions', await page.locator('.scenario-picks [role=alert]').innerText());
      throw Error('Unavailable');
    }
    await shot('scenarios');
    await page.locator('.scenario-picks button:has(small)').first().click();
    await page.waitForURL('**/practice?run=*', { timeout: 100000 });
    await shot('simulation');
    console.log('Generated scenarios and started simulation');
    await page.goto(base + '/practice?tab=assessment');
    await page.getByText('Complete a Mentor lesson', { exact: false }).waitFor();
    await shot('weekly-empty');
  }
  if (process.argv.includes('--layouts')) {
    await page.goto(base + '/profile');
    await page.getByRole('button', { name: 'About us' }).click();
    await page.locator('.capstone-team li').last().waitFor();
    for (const width of [1366, 820, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await shot('team-' + width);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    for (const route of ['dashboard', 'mentor', 'notes', 'profile', 'practice?tab=assessment']) {
      await page.goto(base + '/' + route);
      await page
        .locator('#workspace-main h1')
        .first()
        .waitFor({ timeout: 10000 })
        .catch(() => {});
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      await shot(route.split('?')[0] + '-mobile');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      console.log(
        route,
        'mobile width',
        await page.evaluate(() => document.documentElement.scrollWidth),
      );
    }
  }
  if (process.argv.includes('--mentor')) {
    await page.setViewportSize({
      width: process.argv.includes('--mobile') ? 390 : 1366,
      height: 844,
    });
    await page.goto(base + '/mentor');
    const input = page.getByPlaceholder('Ask your mentor…');
    await input.waitFor();
    await page.waitForLoadState('networkidle');
    page.on('requestfailed', (r) =>
      console.log('Network failure', new URL(r.url()).pathname.split('/').slice(0, 4).join('/')),
    );
    page.on('request', (r) => {
      if (r.url().includes('/api/v1/mentor/'))
        console.log(
          'Mentor',
          r.method(),
          new URL(r.url()).pathname.split('/').slice(0, 5).join('/'),
        );
    });
    await input.fill(
      'Explain this graph from first principles in four short steps. Plot y = x^2 - 4',
    );
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/mentor/chat') && r.request().method() === 'POST',
      { timeout: 130000 },
    );
    await page.getByRole('button', { name: 'Send message' }).click();
    await page.waitForTimeout(3200);
    await shot('mentor-progress');
    const packets = (await (await response).text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    const row = packets.at(-1).lesson;
    assert(row);
    const teacher = row.messages.at(-1);
    console.log(
      'Live stream',
      packets.length,
      'diagram',
      teacher.diagram,
      'actions',
      teacher.commands.length,
    );
    assert(teacher.commands.length > 0);
    await page.waitForTimeout(40000);
    await shot(process.argv.includes('--mobile') ? 'mentor-graph-mobile' : 'mentor-graph');
    const restored = await call('/mentor/sessions/' + row.id);
    console.log(
      'Restored messages',
      restored.messages.length,
      'saved marks',
      restored.canvas.length,
    );
    assert(restored.canvas.length > 0);
    await page.reload();
    await page.getByText(/Section 1 \/ 1/).waitFor();
    await shot(process.argv.includes('--mobile') ? 'mentor-restored-mobile' : 'mentor-restored');
    console.log('Board section restored after refresh');
  }
  if (process.argv.includes('--reference')) {
    await page.goto(base + '/mentor');
    const input = page.getByPlaceholder('Ask your mentor…');
    await input.waitFor();
    await page.waitForLoadState('networkidle');
    await input.fill('Explain the graph y = x^2 + sin(x)');
    await page.getByRole('button', { name: 'Send message' }).click();
    const link = page.getByRole('link', { name: /Search Google/ });
    await link.waitFor({ timeout: 145000 });
    const href = new URL(await link.getAttribute('href'));
    assert.equal(href.hostname, 'www.google.com');
    assert(href.searchParams.get('q').endsWith(' labelled diagram'));
    await shot('diagram-reference');
    console.log('Unsupported graph suppressed, search offered');
  }
  if (process.argv.includes('--soak')) {
    const failures = [];
    page.on('pageerror', (e) => failures.push(e.name));
    for (let i = 0; i < 4; i++) {
      for (const name of ['Dashboard', 'AI Mentor', 'Notes & Study', 'Practice Lab', 'Profile']) {
        const link = page.locator('aside a').filter({ hasText: name }).first();
        await link.focus();
        await link.press('Enter');
        await page.locator('aside a[aria-current=page]').filter({ hasText: name }).waitFor();
        await page
          .locator('.mentor-canvas canvas.upper-canvas')
          .waitFor({ state: name === 'AI Mentor' ? 'visible' : 'detached' });
        const canvases = await page.locator('.mentor-canvas .canvas-container').count();
        console.log('Layout', name, canvases);
        assert.equal(canvases, name === 'AI Mentor' ? 1 : 0);
      }
    }
    assert.equal(failures.length, 0);
    console.log('20 keyboard transitions, canvas wrapper count and page errors OK');
  }
} catch (e) {
  console.log(
    'Check failed',
    e.name,
    e.stack
      ?.split('\n')
      .filter((l) => l.includes('exam-browser.mjs'))
      .at(-1),
    page.url().split('?')[0].split('#')[0],
  );
  process.exitCode = 1;
} finally {
  if (cleanup)
    await cleanup().catch(() => {
      console.log('File cleanup failed');
      process.exitCode = 1;
    });
  await browser.close();
  if (id) {
    const { error } = await auth.deleteUser(id);
    assert(!error);
    console.log('Disposable account removed');
  }
}
