// Packs what a player needs into a folder that can be served as it is (see pack.mjs).
//   node tools/site.mjs <out> [--old <folder of the release before>]
import { mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pack } from './pack.mjs';
const [out, , old] = process.argv.slice(2);
if (!out) { console.error('node tools/site.mjs <out>'); process.exit(2); }
if (existsSync(out) && readdirSync(out).length) { console.error(`${out} isn't empty`); process.exit(2); }
const { site, said } = pack(old); for (const [f, b] of site) { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), b); }
console.log(`${said}, in ${out}`);
