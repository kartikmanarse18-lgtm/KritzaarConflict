'use strict';
// Speaks the top headlines with Kokoro-82M (open source, Apache-2.0) during the free GitHub run and
// saves small mp3 files next to stories.json. Readers just stream them: nothing to download or install.
// Usage: node scripts/audio.js            (needs: npm i --no-save kokoro-js@1.2.1, and ffmpeg)
//        KRITZAAR_TTS_STUB=1 node scripts/audio.js   (test mode: tiny tones instead of speech)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const OUT = process.env.KRITZAAR_OUT || path.join(__dirname, '..', 'out');
const DIR = path.join(OUT, 'audio');
const VOICE = process.env.KRITZAAR_VOICE || 'af_heart';
const TOP = +process.env.KRITZAAR_AUDIO_STORIES || 100;       // stories to voice
const PER = +process.env.KRITZAAR_AUDIO_OUTLETS || 5;
const SUMN = +process.env.KRITZAAR_SUMMARY_STORIES || 30;   // outlet summaries are voiced for the top stories only        // outlets per story
const BUDGET_MS = (+process.env.KRITZAAR_AUDIO_MINUTES || 14) * 60000;
const STUB = !!process.env.KRITZAAR_TTS_STUB;

const { say, ownTag, introText, briefText, warText, outletText, summaryText, flatOutlets } = require('./texts');
const keyOf = text => crypto.createHash('sha1').update(VOICE + '|' + text).digest('hex').slice(0, 16);

const errors = [];
const note = e => { const m = String((e && e.stack) || e).slice(0, 500); console.log('audio: problem:', m); if (errors.length < 5) errors.push(m); };
let made = 0, wanted = 0, spent = 0;

async function main() {
  let oldLang = {};
  try { oldLang = JSON.parse(fs.readFileSync(path.join(OUT, 'audio.json'), 'utf8')).lang || {}; } catch {}
  const stories = JSON.parse(fs.readFileSync(path.join(OUT, 'stories.json'), 'utf8')).stories || [];
  fs.mkdirSync(DIR, { recursive: true });

  // 1. what we want to say
  const plan = []; // {sid, oid|null, text, file}
  const later = [], later2 = [];
  for (const [si, s] of stories.slice(0, TOP).entries()) {
    const t = introText(s);
    plan.push({ sid: s.id, oid: null, text: t, file: keyOf(t) + '.mp3' });
    const bt = briefText(s);
    if (bt) plan.push({ sid: s.id, oid: null, kind: 'b', text: bt, file: keyOf(bt) + '.mp3' });
    for (const o of flatOutlets(s).slice(0, PER)) {
      const x = outletText(o); later.push({ sid: s.id, oid: o.id, text: x, file: keyOf(x) + '.mp3' });
      const y = si < SUMN ? summaryText(o) : ''; if (y && y.length > 70) later2.push({ sid: s.id, oid: o.id, kind: 's', text: y, file: keyOf(y) + '.mp3' });
    }
  }
  // War of words: the newest attributed news items, spoken as short headlines (English)
  try {
    const pol = JSON.parse(fs.readFileSync(path.join(OUT, 'politics.json'), 'utf8')).items || [];
    for (const it of pol.filter(x => x.kind === 'news').slice(0, 12)) { const t = warText(it); plan.push({ sid: 'war' + it.id, oid: null, text: t, file: keyOf(t) + '.mp3' }); }
  } catch {}
  plan.push(...later, ...later2); // every story gets its headline and briefing first, outlet lines after

  // 2. make what is missing (the same sentence is only ever spoken once)
  const have = new Set(fs.readdirSync(DIR));
  const todo = [...new Map(plan.filter(p => !have.has(p.file)).map(p => [p.file, p])).values()];
  console.log(`audio: ${plan.length} clips wanted, ${todo.length} to make`);
  wanted = todo.length;
  let synth = null;
  if (todo.length) {
    if (STUB) {
      synth = async (text, wav) => { spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.3', wav]); };
    } else {
      try {
        const tl = Date.now();
        if (process.env.HF_CACHE_DIR) { try { (await import('@huggingface/transformers')).env.cacheDir = process.env.HF_CACHE_DIR; } catch {} }
        const { KokoroTTS } = await import('kokoro-js');
        const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
        console.log('audio: voice model ready in ' + Math.round((Date.now() - tl) / 1000) + 's');
        synth = async (text, wav) => { const a = await tts.generate(text, { voice: VOICE }); fs.writeFileSync(wav, Buffer.from(a.toWav())); };
      } catch (e) { note('model load: ' + e); }
    }
  }
  if (todo.length && synth) {
    const t0 = Date.now();
    // speak clip N+1 while ffmpeg encodes clip N (encoding overlaps with synthesis, so the run finishes sooner)
    const { spawn } = require('child_process');
    const enc = (wav, mp3, p) => new Promise(res => {
      const c = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '24000', '-b:a', '40k', mp3]);
      let err = ''; c.stderr.on('data', d => { err += d; });
      c.on('error', e => { note('ffmpeg: ' + e); res(); });
      c.on('close', code => { if (code === 0) { made++; have.add(p.file); } else note('ffmpeg: ' + err); try { fs.unlinkSync(wav); } catch {} res(); });
    });
    const encoding = [];
    for (const p of todo) {
      if (Date.now() - t0 > BUDGET_MS) { console.log('audio: time budget reached, the rest will be made next run'); break; }
      const wav = path.join(DIR, p.file + '.tmp.wav'), mp3 = path.join(DIR, p.file);
      try { await synth(p.text, wav); encoding.push(enc(wav, mp3, p)); } catch (e) { note('clip: ' + e); try { fs.unlinkSync(wav); } catch {} }
    }
    await Promise.all(encoding);
    spent = Date.now() - t0;
    console.log(`audio: made ${made} clips in ${Math.round((Date.now() - t0) / 1000)}s`);
  }

  // 3. manifest of clips that really exist, and remove clips no story uses any more
  const clips = {};
  const used = new Set();
  for (const L of Object.values(oldLang)) for (const c of Object.values(L.clips || {})) { if (c.i) used.add(c.i); if (c.b) used.add(c.b); for (const f of Object.values(c.o || {})) used.add(f); for (const f of Object.values(c.s || {})) used.add(f); }
  for (const p of plan) {
    if (!have.has(p.file) || !fs.existsSync(path.join(DIR, p.file))) continue;
    used.add(p.file);
    const c = clips[p.sid] = clips[p.sid] || { i: '', o: {} };
    if (p.kind === 'b') c.b = p.file; else if (p.kind === 's') (c.s = c.s || {})[p.oid] = p.file; else if (p.oid === null) c.i = p.file; else c.o[p.oid] = p.file;
  }
  for (const f of fs.readdirSync(DIR)) if (!used.has(f)) { try { fs.unlinkSync(path.join(DIR, f)); } catch {} }
  fs.writeFileSync(path.join(OUT, 'audio.json'), JSON.stringify({ voice: VOICE, updated: Date.now(), wanted, made, errors, stats: { secondsForNew: Math.round(spent / 1000), perClipSeconds: made ? +(spent / 1000 / made).toFixed(1) : 0, totalClips: used.size }, clips, lang: oldLang }));
  console.log(`audio: manifest has ${used.size} clips for ${Object.keys(clips).length} stories`);
}

main().catch(e => {
  console.error('audio step failed (news still publishes):', e);
  try {
    // keep the previous manifest and clips: a failed run must never wipe what already exists
    const f = path.join(OUT, 'audio.json'); let prev = null;
    try { prev = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ ...(prev || { voice: VOICE, clips: {}, lang: {} }), updated: Date.now(), errors: [String(e && e.stack || e).slice(0, 500)] }));
  } catch {}
  process.exit(0);
});
