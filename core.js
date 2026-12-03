'use strict';
// Kritzaar core: parse feeds, group the same story across outlets. No dependencies, Node 18+.
const fs = require('fs');
const path = require('path');

const SOURCES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sources.json'), 'utf8'));
const MAX_AGE_MS = 72 * 3600 * 1000;

const CONFLICT = /\b(war|attacks?|strikes?|airstrikes?|missiles?|drones?|shelling|ceasefire|truce|troops|militia|rebels?|insurgen\w*|killed|casualt\w*|bomb\w*|siege|offensive|invasion|hostages?|militants?|clashes|conflict|army|military|frontline|genocide|famine)\b/i;
const REGIONS = [
  ['Ukraine & Russia', /ukrain|russia|kyiv|kremlin|donbas|crimea|moscow|zelensk/i],
  ['Gaza & Israel', /gaza|israel|hamas|west bank|hezbollah|lebanon|\bidf\b/i],
  ['Sudan', /sudan|khartoum|darfur|\brsf\b/i],
  ['Iran & Gulf', /\biran|tehran|houthi|yemen|red sea/i],
  ['Myanmar', /myanmar|burma/i],
  ['Africa', /sahel|\bmali\b|\bniger\b|burkina|congo|ethiopia|tigray|somalia|nigeria|mozambique|cameroon/i],
  ['South Asia', /pakistan|kashmir|afghan|taliban/i],
  ['Asia-Pacific', /taiwan|south china sea|north korea|philippines/i],
  ['Americas', /venezuela|haiti|colombia/i]
];
const STOP = new Set('the a an and or of in on at to for with from by as is are was were be been after over into amid says say said new its it this that his her their has have had will would not but than more most us about up out against'.split(' '));

const decode = s => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const unCdata = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const toText = raw => decode(decode(unCdata(raw)).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const rawTag = (b, name) => {
  const m = b.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? m[1] : '';
};
const safeUrl = u => {
  try {
    const x = new URL(decode(unCdata(u || '')).trim());
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : '';
  } catch { return ''; }
};
const attrs = s => {
  const o = {};
  for (const m of s.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)) o[m[1].toLowerCase()] = m[2];
  return o;
};
const brief = (t, max = 260) => {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > 80 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
};

function parseFeed(xml, src) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map(b => {
    const title = toText(rawTag(b, 'title'));
    let link = toText(rawTag(b, 'link'));
    if (!link) {
      const m = b.match(/<link\b[^>]*href=["']([^"']+)["']/i);
      link = m ? m[1] : '';
    }
    link = safeUrl(link);
    const dateStr = toText(rawTag(b, 'pubDate') || rawTag(b, 'published') || rawTag(b, 'updated') || rawTag(b, 'dc:date'));
    const time = Date.parse(dateStr) || 0;
    const descRaw = rawTag(b, 'description') || rawTag(b, 'summary') || rawTag(b, 'content:encoded');
    const summary = brief(toText(descRaw));
    let image = '', audio = '', video = '';
    for (const m of b.matchAll(/<(enclosure|media:content|media:thumbnail)\b([^>]*)>/gi)) {
      const a = attrs(m[2]);
      const url = safeUrl(a.url);
      if (!url) continue;
      const type = (a.type || '').toLowerCase();
      const medium = (a.medium || '').toLowerCase();
      if (/^audio\//.test(type) || medium === 'audio') audio = audio || url;
      else if (/^video\//.test(type) || medium === 'video') video = video || url;
      else if (m[1].toLowerCase() === 'media:thumbnail' || /^image\//.test(type) || medium === 'image' || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url)) image = image || url;
    }
    if (!image) {
      const m = decode(unCdata(descRaw)).match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
      if (m) image = safeUrl(m[1]);
    }
    return { src: src.id, name: src.name, group: src.group, ownership: src.ownership, title, url: link, time, summary, image, audio, video };
  }).filter(i => i.title && i.url);
}

const regionOf = i => {
  const hay = i.title + ' ' + i.summary;
  for (const [name, re] of REGIONS) if (re.test(hay)) return name;
  return 'Other conflicts';
};
const stem = w => w.replace(/ians?$/, 'ia').replace(/(ing|ed|es|s)$/, '').replace(/e$/, '');
const tokens = t => new Set(t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w)).map(stem));

function buildStories(items, now = Date.now()) {
  const live = items
    .filter(i => CONFLICT.test(i.title + ' ' + i.summary))
    .filter(i => !i.time || now - i.time <= MAX_AGE_MS)
    .map(i => ({ ...i, time: i.time || now, firstSeen: i.firstSeen || now, region: null }))
    .sort((a, b) => b.time - a.time);
  live.forEach(i => { i.region = regionOf(i); });

  const clusters = [];
  for (const it of live) {
    const tk = tokens(it.title);
    let best = null, bestScore = 0;
    for (const c of clusters) {
      if (c.region !== it.region) continue;
      let shared = 0;
      tk.forEach(w => { if (c.tokens.has(w)) shared++; });
      const jac = shared / (tk.size + c.tokens.size - shared || 1);
      if ((shared >= 3 || jac >= 0.3) && jac >= bestScore) { best = c; bestScore = jac; }
    }
    if (best) { best.items.push(it); tk.forEach(w => best.tokens.add(w)); }
    else clusters.push({ region: it.region, tokens: new Set(tk), items: [it] });
  }

  const stories = clusters.map(c => {
    const seen = new Set();
    const items = c.items.filter(i => (seen.has(i.src) ? false : seen.add(i.src)));
    const lead = items.find(i => i.image) || items[0];
    const briefItem = items.slice().sort((a, b) => b.summary.length - a.summary.length)[0];
    const groups = new Map();
    items.forEach(i => {
      if (!groups.has(i.group)) groups.set(i.group, []);
      groups.get(i.group).push({ id: i.src, name: i.name, ownership: i.ownership, headline: i.title, summary: i.summary, url: i.url, time: i.time, firstSeen: i.firstSeen });
    });
    const pick = k => { const m = items.find(i => i[k]); return m ? { url: m[k], from: m.name, page: m.url } : null; };
    const outletCount = items.length;
    const time = Math.max(...items.map(i => i.time));
    return {
      id: Buffer.from(lead.url).toString('base64url').slice(-14),
      region: c.region,
      headline: lead.title,
      brief: briefItem.summary,
      time,
      outletCount,
      firstSeen: Math.min(...items.map(i => i.firstSeen)),
      lastUpdate: Math.max(...items.map(i => i.firstSeen)),
      groupCount: groups.size,
      media: { image: pick('image'), audio: pick('audio'), video: pick('video') },
      perspectives: [...groups].map(([group, outlets]) => ({ group, outlets })),
      score: outletCount * 100 + groups.size * 50 - (now - time) / 3600000
    };
  });
  return stories.sort((a, b) => b.score - a.score).slice(0, 30);
}


// ---- Live monitoring: conditional GETs, rolling store, change detection ----
const feedCache = new Map(); // src.id -> { etag, lastModified, items, fails, nextTry }

async function fetchFeed(src, now = Date.now()) {
  const c = feedCache.get(src.id) || { items: [], fails: 0, nextTry: 0 };
  if (now < c.nextTry) return { ok: c.fails === 0, items: c.items, error: c.error || null, skipped: true };
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 9000);
  const headers = { 'user-agent': 'KritzaarBot/1.0 (news aggregator; links to originals)', accept: 'application/rss+xml, application/xml, text/xml, */*' };
  if (c.etag) headers['if-none-match'] = c.etag;
  if (c.lastModified) headers['if-modified-since'] = c.lastModified;
  try {
    const r = await fetch(src.feed, { signal: ac.signal, headers });
    if (r.status === 304) { c.fails = 0; c.error = null; feedCache.set(src.id, c); return { ok: true, items: c.items }; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    c.items = parseFeed(await r.text(), src);
    c.etag = r.headers.get('etag') || undefined;
    c.lastModified = r.headers.get('last-modified') || undefined;
    c.fails = 0; c.error = null; c.nextTry = 0;
    feedCache.set(src.id, c);
    return { ok: true, items: c.items };
  } catch (e) {
    c.fails++; c.error = String(e.message || e);
    c.nextTry = now + Math.min(30 * 60e3, 30e3 * 2 ** Math.min(c.fails, 6)); // back off, never hammer a failing feed
    feedCache.set(src.id, c);
    return { ok: false, items: c.items, error: c.error };
  } finally { clearTimeout(t); }
}

// store: url -> item with firstSeen. Survives restarts when persisted by the caller.
function mergeStore(store, items, now = Date.now()) {
  for (const it of items) {
    const old = store[it.url];
    store[it.url] = old ? { ...it, firstSeen: old.firstSeen } : { ...it, firstSeen: now };
  }
  for (const k of Object.keys(store)) if (now - (store[k].time || store[k].firstSeen) > MAX_AGE_MS) delete store[k];
  return store;
}

async function pollAll(store, now = Date.now()) {
  const results = await Promise.all(SOURCES.map(s => fetchFeed(s, now)));
  const fresh = [];
  const status = results.map((r, i) => {
    fresh.push(...r.items);
    return { id: SOURCES[i].id, name: SOURCES[i].name, ok: r.ok, count: r.items.length, error: r.error || null };
  });
  mergeStore(store, fresh, now);
  const stories = buildStories(Object.values(store), now);
  const signature = stories.map(s => s.id + ':' + s.outletCount).join('|');
  return { stories, status, updated: now, signature };
}

module.exports = { SOURCES, parseFeed, buildStories, pollAll, mergeStore };
