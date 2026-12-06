'use strict';
// Translates the top stories into other languages and speaks them with Piper (open-source voices), all during the
// free GitHub run. Readers then get the translated text and natural-sounding audio instantly, with no model download.
// Writes out/tr/<lang>.json (translations) and adds a `lang` section to out/audio.json (clips).
// Needs: npm i --no-save kokoro-js@1.2.1 (brings transformers.js), python piper-tts (PIPER_PY), ffmpeg.
// Test mode: KRITZAAR_TR_STUB=1 (fake translations and tones, no downloads).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const T = require('./texts');

const OUT = process.env.KRITZAAR_OUT || path.join(__dirname, '..', 'out');
const AUDIO_DIR = path.join(OUT, 'audio');
const TR_DIR = path.join(OUT, 'tr');
const LANGS = (process.env.KRITZAAR_LANGS || 'hi,es,fr').split(',').map(s => s.trim()).filter(Boolean);
const TOP = +process.env.KRITZAAR_LANG_STORIES || 20;
const PER = +process.env.KRITZAAR_AUDIO_OUTLETS || 5;
const SUMN = +process.env.KRITZAAR_LANG_SUMMARY_STORIES || 10;
const BUDGET_MS = (+process.env.KRITZAAR_LANG_MINUTES || 22) * 60000;
const STUB = !!process.env.KRITZAAR_TR_STUB;
const PY = process.env.PIPER_PY || 'python3';
const VOICE_DIR = process.env.PIPER_DIR || path.join(require('os').tmpdir(), 'piper-voices');
const PREFERRED = { hi: 'hi_IN-pratham-medium', es: 'es_ES-davefx-medium', fr: 'fr_FR-siwis-medium', de: 'de_DE-thorsten-medium', ru: 'ru_RU-denis-medium', zh: 'zh_CN-huayan-medium', ar: 'ar_JO-kareem-medium' };

const errors = [];
const note = e => { const m = String((e && e.stack) || e).slice(0, 400); console.log('lang: problem:', m); if (errors.length < 8) errors.push(m); };
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

function pickVoice(lang) {
  if (STUB) return PREFERRED[lang] || lang + '_XX-stub-medium';
  const r = spawnSync(PY, ['-m', 'piper.download_voices'], { encoding: 'utf8', timeout: 120000 });
  const list = (String(r.stdout || '') + String(r.stderr || '')).match(/[a-z]{2}_[A-Z]{2}-[A-Za-z0-9_]+-(?:x_low|low|medium|high)/g) || [];
  const mine = [...new Set(list)].filter(v => v.startsWith(lang + '_'));
  if (mine.includes(PREFERRED[lang])) return PREFERRED[lang];
  return mine.find(v => v.endsWith('-medium')) || mine[0] || PREFERRED[lang];
}

async function main() {
  const stories = (readJSON(path.join(OUT, 'stories.json'), {}).stories) || [];
  if (!stories.length) { console.log('lang: no stories'); return; }
  fs.mkdirSync(AUDIO_DIR, { recursive: true }); fs.mkdirSync(TR_DIR, { recursive: true });

  // 1. English texts the page shows (all stories) and speaks (top stories)
  const show = new Set(), clips = [];
  for (const s of stories) {
    show.add(s.headline);
    if (s.brief) { show.add(s.brief); const s2 = T.sentences(s.brief, 2); if (s2) show.add(s2); }
  }
  stories.slice(0, TOP).forEach((s, si) => {
    clips.push({ sid: s.id, kind: 'i', text: T.introText(s) });
    if (s.brief) clips.push({ sid: s.id, kind: 'b', text: T.briefText(s) });
    for (const o of T.flatOutlets(s)) { show.add(o.headline); if (o.summary && o.summary !== o.headline) show.add(o.summary); }
    for (const o of T.flatOutlets(s).slice(0, PER)) { clips.push({ sid: s.id, kind: 'o', oid: o.id, text: T.outletText(o) }); const y = si < SUMN ? T.summaryText(o) : ''; if (y && y.length > 70) clips.push({ sid: s.id, kind: 's', oid: o.id, text: y }); }
  });
  const need = new Set([...clips.filter(c => c.kind !== 'o').map(c => c.text), ...clips.map(c => c.text), ...show].filter(Boolean));

  const audioJson = readJSON(path.join(OUT, 'audio.json'), { voice: '', clips: {} });
  const prevLang = audioJson.lang || {};
  const liveIds = new Set(stories.map(s => s.id));
  audioJson.lang = {};
  for (const [L, v] of Object.entries(prevLang)) { // start from what exists so a short run never empties a language
    const clips = {}; for (const [sid, c] of Object.entries(v.clips || {})) if (liveIds.has(sid)) clips[sid] = c;
    audioJson.lang[L] = { voice: v.voice, clips };
  }
  const t0 = Date.now();
  const left = () => BUDGET_MS - (Date.now() - t0);

  let hf = null;
  for (const lang of LANGS) {
    if (left() < 30000) { console.log('lang: time budget reached before', lang); break; }
    // 2. translations (kept between runs, only new texts are translated)
    const trFile = path.join(TR_DIR, lang + '.json');
    const old = readJSON(trFile, {});
    const map = {};
    const byKey = new Map([...need].map(t => [T.tkey(t), t]));
    for (const [k] of byKey) if (old[k]) map[k] = old[k];
    const missing = [...byKey].filter(([k]) => !map[k]);
    console.log(`lang ${lang}: ${byKey.size} texts, ${missing.length} to translate`);
    if (missing.length) {
      try {
        let tr;
        if (STUB) tr = async t => '[' + lang + '] ' + t;
        else {
          if (!hf) { hf = await import('@huggingface/transformers'); if (process.env.HF_CACHE_DIR) hf.env.cacheDir = process.env.HF_CACHE_DIR; }
          const pl = await hf.pipeline('translation', 'Xenova/opus-mt-en-' + lang, { dtype: 'q8' });
          tr = async t => {
            const parts = t.split(/(?<=[.!?])\s+/).filter(Boolean), out = [];
            for (const c of parts) { const r = await pl(c, { max_new_tokens: 256 }); out.push(r[0].translation_text); }
            return out.join(' ');
          };
        }
        for (const [k, text] of missing) {
          if (left() < 20000) { console.log('lang: translation budget reached'); break; }
          try { map[k] = await tr(text); } catch (e) { note(lang + ' translate: ' + e); }
        }
      } catch (e) { note(lang + ' translation model: ' + e); }
    }
    fs.writeFileSync(trFile, JSON.stringify(map));

    // 3. speech with Piper
    const voice = pickVoice(lang);
    const manifest = { voice, clips: JSON.parse(JSON.stringify((audioJson.lang[lang] && audioJson.lang[lang].voice === voice && audioJson.lang[lang].clips) || {})) };
    let ready = STUB;
    if (!STUB) {
      try {
        const d = spawnSync(PY, ['-m', 'piper.download_voices', voice, '--data-dir', VOICE_DIR], { encoding: 'utf8', timeout: 300000 });
        ready = d.status === 0;
        if (!ready) note(lang + ' voice download (' + voice + '): ' + (d.stderr || d.error || '').toString().slice(0, 200));
      } catch (e) { note(lang + ' voice: ' + e); }
    }
    let made = 0;
    // 3a. decide what to speak, 3b. speak all new lines with one model load, 3c. encode to mp3 (4 at a time)
    const jobs = [];
    for (const c of clips) {
      const tt = map[T.tkey(c.text)];
      if (!tt) continue;
      const file = hash(lang + '|' + voice + '|' + tt) + '.mp3', mp3 = path.join(AUDIO_DIR, file);
      c.file = file; c.mp3 = mp3;
      if (!fs.existsSync(mp3) && ready && !jobs.some(j => j.file === file)) jobs.push({ file, mp3, text: tt, out: mp3 + '.tmp.wav' });
    }
    if (jobs.length) {
      if (STUB) { for (const j of jobs) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=0.3', j.out]); }
      else {
        const jf = path.join(OUT, 'piper-jobs-' + lang + '.json');
        fs.writeFileSync(jf, JSON.stringify(jobs.map(j => ({ text: j.text, out: j.out }))));
        const r = spawnSync(PY, [path.join(__dirname, 'piper_batch.py'), voice, VOICE_DIR, jf], { encoding: 'utf8', timeout: Math.max(60000, left() - 10000) });
        if (r.status !== 0) note(lang + ' piper batch: ' + (r.stderr || r.error || '').toString().slice(0, 300));
        try { fs.unlinkSync(jf); } catch {}
        // anything the batch could not do is retried one by one
        for (const j of jobs) if (!fs.existsSync(j.out) && left() > 15000) {
          const r2 = spawnSync(PY, ['-m', 'piper', '--data-dir', VOICE_DIR, '-m', voice, '-f', j.out, '--', j.text], { encoding: 'utf8', timeout: 120000 });
          if (r2.status !== 0) note(lang + ' speak: ' + (r2.stderr || r2.error || '').toString().slice(0, 200));
        }
      }
      const { spawn } = require('child_process');
      const encode = j => new Promise(res => {
        if (!fs.existsSync(j.out)) return res();
        const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', j.out, '-ac', '1', '-ar', '22050', '-b:a', '40k', j.mp3]);
        let err = ''; p.stderr.on('data', d => { err += d; });
        p.on('error', e => { note(lang + ' ffmpeg: ' + e); res(); });
        p.on('close', code => { if (code === 0) made++; else note(lang + ' ffmpeg: ' + err.slice(0, 200)); try { fs.unlinkSync(j.out); } catch {} res(); });
      });
      let k = 0;
      await Promise.all([0, 1, 2, 3].map(async () => { while (k < jobs.length) await encode(jobs[k++]); }));
    }
    for (const c of clips) {
      if (!c.mp3 || !fs.existsSync(c.mp3)) continue;
      const m = manifest.clips[c.sid] = manifest.clips[c.sid] || { i: '', o: {} };
      if (c.kind === 'i') m.i = c.file; else if (c.kind === 'b') m.b = c.file; else if (c.kind === 's') (m.s = m.s || {})[c.oid] = c.file; else m.o[c.oid] = c.file;
    }
    audioJson.lang[lang] = manifest;
    console.log(`lang ${lang}: voice ${voice}, made ${made} new clips, ${Object.keys(manifest.clips).length} stories covered`);
  }

  // 4. remove files nothing refers to any more, then save the manifest
  const used = new Set();
  const add = m => { for (const c of Object.values(m || {})) { if (c.i) used.add(c.i); if (c.b) used.add(c.b); for (const f of Object.values(c.o || {})) used.add(f); for (const f of Object.values(c.s || {})) used.add(f); } };
  add(audioJson.clips); for (const L of Object.values(audioJson.lang)) add(L.clips);
  for (const f of fs.readdirSync(AUDIO_DIR)) if (!used.has(f)) { try { fs.unlinkSync(path.join(AUDIO_DIR, f)); } catch {} }
  for (const f of fs.readdirSync(TR_DIR)) if (!LANGS.includes(f.replace(/\.json$/, ''))) { try { fs.unlinkSync(path.join(TR_DIR, f)); } catch {} }
  audioJson.langErrors = errors;
  audioJson.langStats = { seconds: Math.round((Date.now() - t0) / 1000), langs: LANGS.length };
  fs.writeFileSync(path.join(OUT, 'audio.json'), JSON.stringify(audioJson));
}

main().catch(e => {
  console.error('lang step failed (news and English audio still publish):', e);
  try { const f = path.join(OUT, 'audio.json'); const a = readJSON(f, null); if (a) { a.langErrors = [String(e && e.stack || e).slice(0, 400)]; fs.writeFileSync(f, JSON.stringify(a)); } } catch {}
  process.exit(0);
});
