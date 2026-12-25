// The browser our tools drive. Playwright isn't a dependency of the game: we use one
// that's here already. Set PLAYWRIGHT_CORE to its folder, `npm i --no-save playwright-core`,
// or have it in any project next to this one.
import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
const need = createRequire(import.meta.url), here = dirname(fileURLToPath(import.meta.url));
function find() {
  if (process.env.PLAYWRIGHT_CORE) return process.env.PLAYWRIGHT_CORE;
  try { return dirname(need.resolve('playwright-core/package.json')); } catch {}
  for (const dir of [join(here, '../../..'), join(homedir(), 'projects')]) if (existsSync(dir)) for (const d of readdirSync(dir)) { const p = join(dir, d, 'node_modules/playwright-core'); if (existsSync(p)) return p; }
  return null;
}
const at = find();
export const chromium = at ? need(at).chromium : null;
export const webkit = at ? need(at).webkit : null;
if (!at && !process.argv[1]?.endsWith('check.mjs')) { console.error('No playwright-core found: see tools/browser.mjs'); process.exit(2); }
