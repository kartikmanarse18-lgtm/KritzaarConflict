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
const TOP = +process.env.KRITZAAR_AUDIO_STORIES || 10;       // stories to voice
const PER = +process.env.KRITZAAR_AUDIO_OUTLETS || 6;        // outlets per story
const BUDGET_MS = (+process.env.KRITZAAR_AUDIO_MINUTES || 7) * 60000;
const STUB = !!process.env.KRITZAAR_TTS_STUB;

// Keep these two wordings identical to the page (src/page.src.html: homeQueue, articleQueue, ownTag).
function ownTag(o) {
  const t = o || '';
  if (/aligned/i.test(t)) return 'State-Aligned';
  if (/state|government/i.test(t)) return 'State-Funded';
  if (/united nations|intergovernmental/i.test(t)) return 'Intergovernmental';
  if (/public/i.test(t)) return 'Public Broadcaster';
  if (/independent|non-profit|nonprofit|trust|collective|think tank/i.test(t)) return 'Independent';
  return 'Commercial Media';
}
const say = t => t.replace(/\s+/g, ' ').trim();
const introText = s => say(s.region + '. ' + s.headline + '. Reported by ' + s.outletCount + (s.outletCount > 1 ? ' outlets' : ' outlet') + ' across ' + s.groupCount + (s.groupCount > 1 ? ' viewpoint groups.' : ' viewpoint group.'));
const briefText = s => s.brief ? say('Briefing' + (s.briefFrom ? ' from ' + s.briefFrom : '') + ': ' + s.brief) : '';
const outletText = o => say(o.name + ', ' + ownTag(o.ownership) + ', reports: ' + o.headline + '.');
const keyOf = text => crypto.createHash('sha1').update(VOICE + '|' + text).digest('hex').slice(0, 16);

const errors = [];
const note = e => { const m = String((e && e.stack) || e).slice(0, 500); console.log('audio: problem:', m); if (errors.length < 5) errors.push(m); };
let made = 0, wanted = 0;

async function main() {
  const stories = JSON.parse(fs.readFileSync(path.join(OUT, 'stories.json'), 'utf8')).stories || [];
  fs.mkdirSync(DIR, { recursive: true });

  // 1. what we want to say
  const plan = []; // {sid, oid|null, text, file}
  for (const s of stories.slice(0, TOP)) {
    const t = introText(s);
    plan.push({ sid: s.id, oid: null, text: t, file: keyOf(t) + '.mp3' });
    const bt = briefText(s);
    if (bt) plan.push({ sid: s.id, oid: null, kind: 'b', text: bt, file: keyOf(bt) + '.mp3' });
    const flat = [];
    for (const g of s.perspectives) for (const o of g.outlets) flat.push(o);
    for (const o of flat.slice(0, PER)) {
      const x = outletText(o);
      plan.push({ sid: s.id, oid: o.id, text: x, file: keyOf(x) + '.mp3' });
    }
  }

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
        const { KokoroTTS } = await import('kokoro-js');
        const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
        console.log('audio: voice model ready in ' + Math.round((Date.now() - tl) / 1000) + 's');
        synth = async (text, wav) => { const a = await tts.generate(text, { voice: VOICE }); fs.writeFileSync(wav, Buffer.from(a.toWav())); };
      } catch (e) { note('model load: ' + e); }
    }
  }
  if (todo.length && synth) {
    const t0 = Date.now();
    for (const p of todo) {
      if (Date.now() - t0 > BUDGET_MS) { console.log('audio: time budget reached, the rest will be made next run'); break; }
      const wav = path.join(DIR, p.file + '.tmp.wav'), mp3 = path.join(DIR, p.file);
      try {
        await synth(p.text, wav);
        const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '24000', '-b:a', '40k', mp3]);
        if (r.status === 0) { made++; have.add(p.file); } else note('ffmpeg: ' + (r.stderr ? r.stderr.toString() : r.error));
      } catch (e) { note('clip: ' + e); }
      try { fs.unlinkSync(wav); } catch {}
    }
    console.log(`audio: made ${made} clips in ${Math.round((Date.now() - t0) / 1000)}s`);
  }

  // 3. manifest of clips that really exist, and remove clips no story uses any more
  const clips = {};
  const used = new Set();
  for (const p of plan) {
    if (!have.has(p.file) || !fs.existsSync(path.join(DIR, p.file))) continue;
    used.add(p.file);
    const c = clips[p.sid] = clips[p.sid] || { i: '', o: {} };
    if (p.kind === 'b') c.b = p.file; else if (p.oid === null) c.i = p.file; else c.o[p.oid] = p.file;
  }
  for (const f of fs.readdirSync(DIR)) if (!used.has(f)) { try { fs.unlinkSync(path.join(DIR, f)); } catch {} }
  fs.writeFileSync(path.join(OUT, 'audio.json'), JSON.stringify({ voice: VOICE, updated: Date.now(), wanted, made, errors, clips }));
  console.log(`audio: manifest has ${used.size} clips for ${Object.keys(clips).length} stories`);
}

main().catch(e => {
  console.error('audio step failed (news still publishes):', e);
  try { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'audio.json'), JSON.stringify({ voice: VOICE, updated: Date.now(), wanted, made, errors: [String(e && e.stack || e).slice(0, 500)], clips: {} })); } catch {}
  process.exit(0);
});
