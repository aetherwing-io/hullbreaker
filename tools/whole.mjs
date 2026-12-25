// Run this after a commit: is every file the committed game imports in the commit?
// A new file that was never added works here and is missing everywhere else.
//   node tools/whole.mjs
import { execSync } from 'node:child_process'; import { posix as P } from 'node:path';
const sh = c => execSync(c, { maxBuffer: 1 << 28 }).toString(), files = new Set(sh('git ls-tree -r --name-only HEAD .').trim().split('\n')); let bad = 0, n = 0;
for (const f of files) if (/^(src|tools)\/.*\.m?js$/.test(f)) for (const m of sh(`git show HEAD:./${f}`).matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) { n++; const t = P.join(P.dirname(f), m[1]); if (!files.has(t)) { bad++; console.log('MISSING', t, 'needed by', f); } }
console.log(`${n} imports in the commit, ${bad} missing`); process.exit(bad ? 1 : 0);
