// A server of our own, for one tool. The system picks a free port, so two tools can
// never end up looking at each other's copy of the game; and it goes when we go.
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export async function own() {
  const srv = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'serve.mjs'), '0', 'owned'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const port = await new Promise((yes, no) => { let s = ''; srv.stdout.on('data', d => { s += d; const m = /127\.0\.0\.1:(\d+)/.exec(s); if (m) yes(+m[1]); }); srv.once('exit', c => no(new Error('the server ended: ' + c))); });
  return { port, srv };
}
