// smoke.mjs — one interaction test for the whole page, run in real Chrome.
//
//   npm test
//   node tests/smoke.mjs --screenshot docs/evergreen.png
//
// Starts the zero-dependency static server on a free port, opens the page with
// the installed Google Chrome, then checks the scene is alive and that every
// control does what it says: orbit, zoom, pan, pause rotation, hide snow,
// reset the view, update the hint line, and the three keyboard shortcuts.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const screenshotIndex = process.argv.indexOf('--screenshot');
const screenshotPath = screenshotIndex > 0 ? process.argv[screenshotIndex + 1] : null;

let failures = 0;
let checks = 0;
function check(name, ok, detail = '') {
  checks += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['serve.mjs'], {
      cwd: root,
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let buffer = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('server did not start in 10 s'));
    }, 10000);
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/http:\/\/localhost:\d+/);
      if (match) {
        clearTimeout(timer);
        resolve({ child, url: match[0] });
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early with code ${code}`));
    });
  });
}

const server = await startServer();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

  await page.goto(server.url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 30000 });

  // 1. The page and its copy are in English and in place.
  check('title is Evergreen', (await page.title()).startsWith('Evergreen'));
  check('heading reads Evergreen', (await page.locator('h1').textContent()) === 'Evergreen');
  check('loader is hidden', await page.locator('#loading').evaluate((el) => el.classList.contains('is-hidden')));

  // 2. Stats are computed from the live scene, not typed in the HTML.
  const statsOk = await page.evaluate(() => {
    const e = window.__evergreen;
    const expected = `${e.TREE.boughs.toLocaleString('en-US')} boughs · ${e.counts.baubles} baubles · ${e.counts.lights} lights · ${e.counts.gifts} gifts · ${e.counts.flakes.toLocaleString('en-US')} snowflakes`;
    return { actual: document.getElementById('stats').textContent, expected };
  });
  check('stats line matches the scene counts', statsOk.actual === statsOk.expected, `${statsOk.actual} vs ${statsOk.expected}`);

  // 3. The render loop is running.
  const frameA = await page.evaluate(() => window.__evergreen.frame);
  await page.waitForTimeout(300);
  const frameB = await page.evaluate(() => window.__evergreen.frame);
  check('render loop advances', frameB > frameA + 5, `${frameA} -> ${frameB}`);

  // 4. Pause rotation first, so the camera only moves when the test moves it.
  await page.locator('#toggle-rotation').click();
  const paused = await page.evaluate(() => ({
    state: window.__evergreen.state.rotate,
    autoRotate: window.__evergreen.controls.autoRotate,
    pressed: document.getElementById('toggle-rotation').getAttribute('aria-pressed'),
    label: document.querySelector('#toggle-rotation [data-label]').textContent,
  }));
  check('Pause rotation stops the turntable', paused.state === false && paused.autoRotate === false && paused.pressed === 'false' && paused.label === 'Resume rotation', JSON.stringify(paused));

  // 5. Orbit: left-drag changes the azimuth.
  const azimuth0 = await page.evaluate(() => window.__evergreen.controls.getAzimuthalAngle());
  await page.mouse.move(900, 420);
  await page.mouse.down();
  await page.mouse.move(1140, 450, { steps: 14 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const azimuth1 = await page.evaluate(() => window.__evergreen.controls.getAzimuthalAngle());
  check('left-drag orbits the camera', Math.abs(azimuth1 - azimuth0) > 0.2, `azimuth ${azimuth0.toFixed(3)} -> ${azimuth1.toFixed(3)}`);

  // 6. Zoom: the wheel changes the distance to the pivot.
  const distance = () => page.evaluate(() => window.__evergreen.camera.position.distanceTo(window.__evergreen.controls.target));
  const dist0 = await distance();
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, -600);
  await page.waitForTimeout(400);
  const dist1 = await distance();
  check('wheel zooms in', dist1 < dist0 - 0.5, `distance ${dist0.toFixed(2)} -> ${dist1.toFixed(2)}`);

  // 7. Pan: right-drag moves the pivot.
  const target0 = await page.evaluate(() => window.__evergreen.controls.target.toArray());
  await page.mouse.move(720, 450);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(860, 520, { steps: 12 });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(350);
  const target1 = await page.evaluate(() => window.__evergreen.controls.target.toArray());
  const panDelta = Math.hypot(target1[0] - target0[0], target1[1] - target0[1], target1[2] - target0[2]);
  check('right-drag pans the pivot', panDelta > 0.2, `pivot moved ${panDelta.toFixed(3)}`);

  // 8. The other buttons: rotation resumes and pauses, snow hides and returns, view resets.
  await page.locator('#toggle-rotation').click();
  const rotationOn = await page.evaluate(() => ({
    state: window.__evergreen.state.rotate,
    autoRotate: window.__evergreen.controls.autoRotate,
    pressed: document.getElementById('toggle-rotation').getAttribute('aria-pressed'),
    label: document.querySelector('#toggle-rotation [data-label]').textContent,
  }));
  check('Resume rotation restarts the turntable', rotationOn.state === true && rotationOn.autoRotate === true && rotationOn.pressed === 'true' && rotationOn.label === 'Pause rotation', JSON.stringify(rotationOn));
  await page.locator('#toggle-rotation').click();

  await page.locator('#toggle-snow').click();
  const snowOff = await page.evaluate(() => ({
    visible: window.__evergreen.ornaments.snowfall.points.visible,
    pressed: document.getElementById('toggle-snow').getAttribute('aria-pressed'),
    label: document.querySelector('#toggle-snow [data-label]').textContent,
  }));
  check('Hide snow hides the snowfall', snowOff.visible === false && snowOff.pressed === 'false' && snowOff.label === 'Show snow', JSON.stringify(snowOff));
  await page.locator('#toggle-snow').click();
  check('Show snow brings it back', await page.evaluate(() => window.__evergreen.ornaments.snowfall.points.visible === true));

  await page.locator('#reset-view').click();
  await page.waitForTimeout(900);
  const home = await page.evaluate(() => {
    const e = window.__evergreen;
    const dPos = e.camera.position.distanceTo(new e.THREE.Vector3(...e.home.position));
    const dTarget = e.controls.target.distanceTo(new e.THREE.Vector3(...e.home.target));
    return { dPos, dTarget };
  });
  check('Reset view returns to the opening camera', home.dPos < 0.05 && home.dTarget < 0.05, JSON.stringify(home));

  // 9. Hint line follows hover and focus, and clears when the pointer leaves.
  const hint = () => page.locator('#hint').textContent();
  const idleHint = 'Drag to orbit · scroll to zoom · right-drag to pan.';
  await page.mouse.move(760, 280);
  await page.waitForTimeout(100);
  check('hint starts with the idle instructions', (await hint()) === idleHint);
  await page.locator('#toggle-rotation').hover();
  check('hover writes the rotation hint', (await hint()).includes('turntable'));
  await page.mouse.move(700, 300);
  check('leaving the buttons restores the idle hint', (await hint()) === idleHint);
  await page.focus('#toggle-snow');
  check('focus writes the snow hint', (await hint()).includes('falling snow'));
  await page.locator('#toggle-snow').evaluate((el) => el.blur());
  check('blur restores the idle hint', (await hint()) === idleHint);

  // 10. Keyboard shortcuts, with focus on the page body.
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  const rotateBefore = await page.evaluate(() => window.__evergreen.state.rotate);
  await page.keyboard.press('Space');
  const rotateAfter = await page.evaluate(() => window.__evergreen.state.rotate);
  check('Space toggles rotation', rotateAfter === !rotateBefore);
  await page.keyboard.press('Space');

  const snowBefore = await page.evaluate(() => window.__evergreen.state.snow);
  await page.keyboard.press('KeyS');
  const snowAfter = await page.evaluate(() => window.__evergreen.state.snow);
  check('S toggles snow', snowAfter === !snowBefore);
  await page.keyboard.press('KeyS');

  await page.evaluate(() => {
    const e = window.__evergreen;
    e.camera.position.set(0, 12, 4);
    e.controls.update();
  });
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(200);
  const resetByKey = await page.evaluate(() => {
    const e = window.__evergreen;
    return e.camera.position.distanceTo(new e.THREE.Vector3(...e.home.position));
  });
  check('R resets the view', resetByKey < 0.05, `distance from home ${resetByKey.toFixed(3)}`);

  // 11. No console errors along the way.
  check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));

  // Optional: settle on the opening view, with the default button labels and the pointer off the controls.
  await page.locator('#reset-view').click();
  if (await page.evaluate(() => !window.__evergreen.state.rotate)) await page.locator('#toggle-rotation').click();
  await page.mouse.move(760, 280);
  await page.waitForTimeout(450);
  if (screenshotPath) {
    const out = path.resolve(root, screenshotPath);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out });
    console.log(`screenshot: ${path.relative(root, out)}`);
  }
} finally {
  await browser.close();
  server.child.kill();
}

console.log(`\n${checks} checks, ${failures} failed`);
process.exit(failures ? 1 : 0);
