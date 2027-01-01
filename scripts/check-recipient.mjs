// Optional test of a VITE_API_URL=/api build. Intercept all requests and use
// Chromium's synthetic devices. No server, account or physical hardware needed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const browser = await chromium.launch({
  timeout: 120_000,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const base = 'http://localhost:4198';
const dist = fileURLToPath(new URL('../dist/', import.meta.url));

async function exercise(scenario) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, serviceWorkers: 'block',
  });
  page.setDefaultTimeout(120_000);
  const claims = [];
  const uploads = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin !== base) return route.abort();
    if (pathname === '/m/link') return route.fulfill({ path: dist + 'index.html' });
    if (/^\/assets\/[\w.-]+$/.test(pathname)) return route.fulfill({ path: dist + pathname.slice(1) });
    if (pathname === '/api/profile/me') return route.fulfill({ status: 401, json: {} });
    if (pathname === '/api/messages/view/link') return route.fulfill({
      json: { id: 'msg', onetime: true, content: 'Surprise!', mediaType: null, reactionLength: 2 },
    });
    if (pathname === '/api/reactions/init/msg') {
      claims.push(request.postDataJSON());
      if (scenario === 'interrupted') {
        // End capture while the server's acknowledgement is still in flight.
        await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      }
      return route.fulfill({ json: { reactionId: 'take' } });
    }
    if (pathname === '/api/reactions/take/video') {
      const body = request.postDataBuffer();
      uploads.push(body.subarray(body.indexOf('\r\n\r\n') + 4, body.lastIndexOf('\r\n--')));
      if (uploads.length === 1) return route.abort();
      return route.fulfill({ json: { success: true } });
    }
    if (pathname.startsWith('/api/')) errors.push('Unexpected API route ' + pathname);
    return route.fulfill({ status: 404, json: {} });
  });
  // Record order in the page. A slow test runner can miss a short countdown
  // entirely, so never rely on catching its text at one instant.
  await page.addInitScript(fail => {
    const start = MediaRecorder.prototype.start;
    const send = XMLHttpRequest.prototype.send;
    const events = window.recorderEvents = [];
    let attempts = 0;
    MediaRecorder.prototype.start = function (...args) {
      const attempt = ++attempts;
      events.push('attempt ' + attempt);
      if (attempt === 2 && fail) throw new Error('Synthetic start failure after successful probe');
      this.addEventListener('start', () => events.push('start ' + attempt));
      this.addEventListener('stop', () => events.push('stop ' + attempt));
      this.addEventListener('dataavailable', e => events.push('bytes ' + e.data.size));
      return start.apply(this, args);
    };
    XMLHttpRequest.prototype.send = function (data) {
      if (typeof data === 'string' && data.includes('recordingReady')) events.push('claim');
      return send.call(this, data);
    };
  }, scenario === 'start failure');
  try {
    await page.goto(base + '/m/link');
    await page.getByText('Enable camera and mic').click();
    await page.getByLabel('Say hello with your name').fill('Test');
    const start = page.getByText('Start Reaction', { exact: true });
    assert.equal(await start.isDisabled(), true);
    await page.getByRole('checkbox').check();
    await start.click();
    if (scenario === 'start failure') {
      await page.getByText(/couldn’t check your camera/).waitFor();
      assert.deepEqual(await page.evaluate(() => window.recorderEvents.filter(e => !e.startsWith('bytes'))),
        ['attempt 1', 'start 1', 'stop 1', 'attempt 2']);
      assert.equal(claims.length, 0);
      assert.equal(uploads.length, 0);
      assert.equal(await page.getByText('Surprise!', { exact: true }).count(), 0);
    } else if (scenario === 'interrupted') {
      await page.getByText('Recording interrupted', { exact: true }).waitFor();
      assert.equal(claims.length, 1);
      assert.equal(uploads.length, 0);
      assert.equal(await page.getByText('Surprise!', { exact: true }).count(), 0);
      assert.equal(await start.count(), 0);
    } else {
      await page.getByText('Surprise!', { exact: true }).waitFor();
      await page.getByText('Retry upload').click();
      await page.getByText('Reaction uploaded', { exact: true }).waitFor();
      assert.equal(await page.getByText(/Network error/i).count(), 0);
      assert.deepEqual(await page.evaluate(() => window.recorderEvents.filter(e => !e.startsWith('bytes'))),
        ['attempt 1', 'start 1', 'stop 1', 'attempt 2', 'start 2', 'claim', 'stop 2']);
      assert.equal(claims.length, 1);
      assert.equal(claims[0].recordingReady, true);
      assert.equal(claims[0].oneTake, true);
      assert.equal(uploads.length, 2);
      assert(uploads[0].length > 0 && uploads[0].equals(uploads[1]));
      assert.equal(await start.count(), 0);
    }
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await page.locator('body').innerText(), errors, await page.evaluate(() => window.recorderEvents));
    throw error;
  } finally {
    await page.close();
  }
}

try {
  console.log('Testing fake camera and mic in Chromium', browser.version());
  await exercise('start failure');
  await exercise('interrupted');
  await exercise('success');
  console.log('No claim on start failure. No reveal or upload after interruption. One claim and identical upload retry on success.');
} finally {
  await browser.close();
}
