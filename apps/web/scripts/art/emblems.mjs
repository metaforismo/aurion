// Renders the objects of `emblems.js` to `public/art/emblems/*.webp`.
//   node scripts/art/emblems.mjs [name …]      (from apps/web)
// Needs a Chromium that Playwright can start and Pillow for the encoding.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const here = import.meta.dirname;
const { chromium } = require('@playwright/test');
// Not a dependency of ours, but always there: Vite and tsx bring it along.
const { build } = require(resolve(here, '../../../../node_modules/.pnpm/node_modules/esbuild'));
const out = resolve(here, '../../public/art/emblems');
const tmp = mkdtempSync(join(tmpdir(), 'emblems-'));
mkdirSync(out, { recursive: true });

await build({
  entryPoints: [join(here, 'emblems.js')],
  bundle: true,
  format: 'iife',
  outfile: join(tmp, 'all.js'),
});
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.setContent('<canvas width=384 height=384></canvas>');
await page.addScriptTag({ path: join(tmp, 'all.js') });
const names =
  process.argv.length > 2 ? process.argv.slice(2) : await page.evaluate(() => window.names);
for (const name of names) {
  const url = await page.evaluate((n) => {
    window.draw(n, 384);
    return document.querySelector('canvas').toDataURL('image/png');
  }, name);
  writeFileSync(join(tmp, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
execFileSync('python3', [
  '-c',
  `
import sys, glob, os
from PIL import Image
for f in glob.glob(sys.argv[1] + '/*.png'):
    im = Image.open(f).convert('RGBA').resize((192, 192), Image.LANCZOS)
    im.save(os.path.join(sys.argv[2], os.path.basename(f)[:-4] + '.webp'), quality=88, method=6)
`,
  tmp,
  out,
]);
console.log(readdirSync(out).length, 'emblems');
