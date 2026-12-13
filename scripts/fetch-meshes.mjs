// Fetch the Tesla car meshes (UV1 == the official wrap template) from starbadboy/tesla, pinned to one commit, into
// assets/meshes/. Needs only git. The meshes are not committed: they are Tesla's own visualization assets; use them
// personally and don't redistribute them.
// usage: node scripts/fetch-meshes.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';

const PIN = 'e0267110ecb049488b7102fb4b62129cc72212ce', REPO = 'https://github.com/starbadboy/tesla.git';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'meshes-')), src = path.join(tmp, 'src');
const git = (...a) => execFileSync('git', a, { stdio: ['ignore', 'ignore', 'inherit'] });
try {
  git('clone', '-q', '--filter=blob:none', '--sparse', REPO, src);
  git('-C', src, 'checkout', '-q', PIN);
  git('-C', src, 'sparse-checkout', 'set', 'public/models');
  const dest = path.join(root, 'assets', 'meshes');
  fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(path.join(src, 'public', 'models'), dest, { recursive: true });
  let bytes = 0; const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else bytes += fs.statSync(p).size; } };
  walk(dest); console.log(`${dest}: ${(bytes / 1048576).toFixed(0)} MB`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
