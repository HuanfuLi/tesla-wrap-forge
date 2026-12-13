// Claude Code reads skills only from .claude/skills, the other agents from .agents/skills. The skill is edited in
// .agents/skills/tesla-wrap-forge; this copies it to .claude/skills/tesla-wrap-forge so both hold the same files
// (a full copy, not a symlink or a pointer: symlinks break on Windows, and a pointer makes Claude read the workflow
// as file content instead of as its skill).
// usage: node tools/sync-skill.mjs           copy .agents -> .claude
//        node tools/sync-skill.mjs --check   exit 1 if the two differ
import fs from 'fs'; import path from 'path';
const SRC = '.agents/skills/tesla-wrap-forge', DST = '.claude/skills/tesla-wrap-forge', check = process.argv.includes('--check');
const list = d => fs.readdirSync(d, { recursive: true }).filter(f => fs.statSync(path.join(d, f)).isFile()).map(f => f.split(path.sep).join('/')).sort();
const read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : null;
const src = list(SRC), dst = fs.existsSync(DST) ? list(DST) : [];
const stale = dst.filter(f => !src.includes(f)), diff = src.filter(f => read(path.join(SRC, f)) !== read(path.join(DST, f)));
if (check) {
  if (stale.length || diff.length) { console.error(`skill copies differ (${[...diff, ...stale].join(', ')}): run node tools/sync-skill.mjs`); process.exit(1); }
  console.log('skill copies identical'); process.exit(0);
}
for (const f of stale) fs.rmSync(path.join(DST, f));
for (const f of diff) { fs.mkdirSync(path.dirname(path.join(DST, f)), { recursive: true }); fs.copyFileSync(path.join(SRC, f), path.join(DST, f)); }
console.log(`synced ${diff.length} file(s), removed ${stale.length}`);
