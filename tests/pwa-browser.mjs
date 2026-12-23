// Run against vite preview on localhost:5190 with the disposable QA Chrome harness.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(resolve(process.env.TEMP, 'anvix-exam-qa/package.json'))(
  'playwright-core',
);
const browser = await chromium.launchPersistentContext('', { channel: 'chrome' });
try {
  const page = await browser.newPage();
  const origin = 'http://localhost:5190';
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  await page.goto(origin + '/login');
  await page.waitForFunction(() => navigator.serviceWorker.controller, {}, { timeout: 15000 });
  const manifest = await cdp.send('Page.getAppManifest');
  assert.equal(JSON.parse(manifest.data).display, 'standalone');
  assert.equal(manifest.errors.filter((e) => e.critical).length, 0);
  console.log(
    'Installability issues',
    (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.map((e) => e.errorId),
  );
  const files = await page.evaluate(async () => {
    const c = await caches.open('anvix-shell-1');
    return (await c.keys()).map((r) => new URL(r.url).pathname).sort();
  });
  assert.deepEqual(files, ['/anvix-192.png', '/anvix-512.png', '/offline.html']);
  await page.context().setOffline(true);
  await page.goto(origin + '/practice');
  await page.getByRole('heading', { name: 'You’re offline' }).waitFor({ timeout: 8000 });
  assert.equal(
    await page.evaluate(() =>
      fetch('/api/v1/health').then(
        () => true,
        () => false,
      ),
    ),
    false,
  );
  await page.waitForLoadState('domcontentloaded');
  await page.context().setOffline(false);
  await page
    .waitForURL('**/login*', { timeout: 15000, waitUntil: 'domcontentloaded' })
    .catch(async (e) => {
      console.log(
        'Reconnect diagnostic',
        new URL(page.url()).pathname,
        await page.title(),
        await page.evaluate(() => navigator.onLine),
      );
      throw e;
    });
  console.log(
    'Manifest, worker, cache allowlist, offline navigation, API exclusion and reconnect PASS',
  );
} finally {
  await browser.close();
}
