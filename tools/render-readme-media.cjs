// Run with playwright-core, a Chromium browser, and Python with Pillow.
// BROWSER_PATH overrides the Playwright-managed Chromium executable.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const media = path.join(root, 'docs', 'media');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'pps-rcm-frames-'));
fs.mkdirSync(media, { recursive: true });

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 940 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(root, 'RCM视角分析仪.html')).href);
    await page.waitForFunction(() => document.querySelectorAll('#part-list option').length === 26);
    const paint = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const click = selector => page.locator(selector).evaluate(el => el.click());
    const slider = (id, value) => page.evaluate(([id, value]) => {
      const input = document.getElementById(id);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, [id, value]);
    await paint();
    await page.screenshot({ path: path.join(media, 'viewer.png'), fullPage: true });

    // Export the same interactive scene without the surrounding controls.
    await page.setViewportSize({ width: 840, height: 510 });
    await page.addStyleTag({ content: `
      header,.intro,.tabs,aside,footer,.scene-foot{display:none!important}
      main,.workbench{padding:0;margin:0;display:block;max-width:none}
      .scene{height:100vh;min-height:0;border-radius:0;border:0}
      .scene-head{padding:15px 20px}.scene-head #pose{font:600 17px Consolas,monospace}
      .scene-title{font-size:17px}.source-credit{position:absolute;left:20px;bottom:12px;
      color:#c2d4c9;font:13px Consolas,monospace;letter-spacing:.03em;z-index:2}
    ` });
    await page.locator('.scene').evaluate(scene => {
      const credit = document.createElement('span');
      credit.className = 'source-credit';
      credit.textContent = 'PPS RCM ViewAngle V3.17  /  @handpaperkun';
      scene.append(credit);
    });
    const snap = file => page.screenshot({ path: file });
    await click('[data-mode="motion"]');
    await click('[data-view="iso"]');
    await paint();
    await snap(path.join(media, 'mechanism.png'));
    // Keep the camera fixed while the two axes move, including the RCM marker.
    await page.locator('#stage').dispatchEvent('wheel', { deltaY: 285 });
    const motion = [];
    for (let i = 0; i < 80; i++) {
      const phase = 2 * Math.PI * i / 80;
      await slider('polar', Math.round(60 * (1 - Math.cos(phase))) / 2);
      await slider('azimuth', Math.round(90 * Math.sin(phase)));
      await paint();
      const file = path.join(scratch, 'motion-' + String(i).padStart(3, '0') + '.png');
      await snap(file); motion.push(file);
    }
    await slider('polar', 24); await slider('azimuth', 0);
    await click('[data-mode="explode"]');
    const explosion = [];
    for (let i = 0; i <= 24; i++) {
      await slider('explosion', Math.round(50 * (1 - Math.cos(Math.PI * i / 24))));
      await paint();
      const file = path.join(scratch, 'exploded-' + String(i).padStart(3, '0') + '.png');
      await snap(file); explosion.push(file);
    }
    assert.deepEqual(errors, []);
    const jobs = [
      { name: 'two-axis-motion', frames: motion, delay: 100 },
      { name: 'exploded-assembly', frames: [...explosion, ...explosion.slice(1,-1).reverse()], delay: 90 }
    ];
    const encoder = `
import json, sys
from pathlib import Path
from PIL import Image
for job in json.load(sys.stdin):
    frames = []
    for filename in job['frames']:
        with Image.open(filename) as image:
            frames.append(image.convert('RGB'))
    # One shared palette avoids colour changes between consecutive CAD frames.
    samples = [frame.resize((210, 128)) for frame in frames[::5]]
    strip = Image.new('RGB', (210, 128 * len(samples)))
    for index, sample in enumerate(samples):
        strip.paste(sample, (0, 128 * index))
    palette = strip.quantize(256, method=Image.Quantize.MEDIANCUT)
    indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
    target = Path(sys.argv[1]) / (job['name'] + '.gif')
    indexed[0].save(target, save_all=True, append_images=indexed[1:], duration=job['delay'],
                    loop=0, disposal=1, optimize=True)
    with Image.open(target) as check:
        assert check.n_frames >= len(indexed) - 4, (target, check.n_frames)
        print(target.name, check.n_frames, 'frames,', target.stat().st_size, 'bytes')
`;
    execFileSync(process.env.PYTHON || 'python', ['-c', encoder, media],
      { input: JSON.stringify(jobs), stdio: ['pipe','inherit','inherit'] });
  } finally {
    await browser.close();
  }
}
run().finally(() => fs.rmSync(scratch, { recursive: true, force: true }))
  .catch(error => { console.error(error); process.exitCode = 1; });
