'use strict';
// Combines the English-audio job and the languages job into one data folder before publishing.
// Usage: node scripts/merge.js <out> <enDir> <langDir>   (either job folder may be missing: its old data is kept)
const fs = require('fs');
const path = require('path');
const [OUT, EN, LANG] = process.argv.slice(2);
const rj = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const copyDir = (from, to) => { if (!fs.existsSync(from)) return 0; fs.mkdirSync(to, { recursive: true }); let n = 0; for (const f of fs.readdirSync(from)) { fs.copyFileSync(path.join(from, f), path.join(to, f)); n++; } return n; };

const old = rj(path.join(OUT, 'audio.json'), { voice: '', clips: {}, lang: {} });
const en = rj(path.join(EN, 'audio.json'), null);
const lg = rj(path.join(LANG, 'audio.json'), null);
console.log('merge: english job', en ? 'ok' : 'missing', '| languages job', lg ? 'ok' : 'missing');
console.log('merge: copied', copyDir(path.join(EN, 'audio'), path.join(OUT, 'audio')), 'english files,', copyDir(path.join(LANG, 'audio'), path.join(OUT, 'audio')), 'language files');
if (lg && fs.existsSync(path.join(LANG, 'tr'))) { fs.rmSync(path.join(OUT, 'tr'), { recursive: true, force: true }); copyDir(path.join(LANG, 'tr'), path.join(OUT, 'tr')); }

const base = en || old;
const final = { ...base, lang: lg ? (lg.lang || {}) : (old.lang || {}), langErrors: lg ? (lg.langErrors || []) : (old.langErrors || []), langStats: lg ? lg.langStats : old.langStats };
// size guard: if the clips ever pass the cap, drop summaries and then outlet lines of the lowest-ranked stories first
const CAP = (+process.env.KRITZAAR_AUDIO_CAP_MB || 150) * 1048576;
const dir0 = path.join(OUT, 'audio');
const sizeOf = () => fs.existsSync(dir0) ? fs.readdirSync(dir0).reduce((n, f) => n + fs.statSync(path.join(dir0, f)).size, 0) : 0;
const order = (rj(path.join(OUT, 'stories.json'), {}).stories || []).map(s => s.id).reverse();
const manifests = () => [final.clips, ...Object.values(final.lang).map(l => l.clips)];
let guard = 0;
while (sizeOf() > CAP && guard++ < 400) {
  let cut = false;
  for (const kind of ['s', 'o']) {
    for (const sid of order) for (const cl of manifests()) { const c = cl && cl[sid]; if (c && c[kind] && Object.keys(c[kind]).length) { for (const f of Object.values(c[kind])) try { fs.unlinkSync(path.join(dir0, f)); } catch {} delete c[kind]; if (kind === 'o') c.o = {}; cut = true; break; } if (cut) break; }
    if (cut) break;
  }
  if (!cut) break;
}
const used = new Set();
const add = m => { for (const c of Object.values(m || {})) { if (c.i) used.add(c.i); if (c.b) used.add(c.b); for (const f of Object.values(c.o || {})) used.add(f); for (const f of Object.values(c.s || {})) used.add(f); } };
add(final.clips); for (const L of Object.values(final.lang)) add(L.clips);
const dir = path.join(OUT, 'audio');
let removed = 0;
if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (!used.has(f)) { try { fs.unlinkSync(path.join(dir, f)); removed++; } catch {} }
fs.writeFileSync(path.join(OUT, 'audio.json'), JSON.stringify(final));
console.log('merge: manifest uses', used.size, 'clips, removed', removed, 'unused files');
