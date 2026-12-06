'use strict';
// Kritzaar core: parse feeds, group the same story across outlets. No dependencies, Node 18+.
const fs = require('fs');
const path = require('path');

const SOURCES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sources.json'), 'utf8'));
const MAX_AGE_MS = 7 * 24 * 3600 * 1000; // keep a week of conflict stories so the page stays full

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
const httpsify = u => u.replace(/^http:\/\/(?!localhost|127\.)/i, 'https://');
const attrs = s => {
  const o = {};
  for (const m of s.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)) o[m[1].toLowerCase()] = m[2];
  return o;
};
const brief = (t, max = 260) => {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > 80 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '\u2026';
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
    const descRaw = rawTag(b, 'description') || rawTag(b, 'summary') || rawTag(b, 'media:description') || rawTag(b, 'content:encoded');
    const summary = brief(toText(descRaw));
    let image = '', audio = '', video = '';
    for (const m of b.matchAll(/<(enclosure|media:content|media:thumbnail)\b([^>]*)>/gi)) {
      const a = attrs(m[2]);
      const url = httpsify(safeUrl(a.url));
      if (!url) continue;
      const type = (a.type || '').toLowerCase();
      const medium = (a.medium || '').toLowerCase();
      if (/^audio\//.test(type) || medium === 'audio') audio = audio || url;
      else if (/^video\//.test(type) || medium === 'video') video = video || url;
      else if (m[1].toLowerCase() === 'media:thumbnail' || /^image\//.test(type) || medium === 'image' || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url)) image = image || url;
    }
    const yt = toText(rawTag(b, 'yt:videoId'));
    if (/^[\w-]{6,}$/.test(yt)) video = video || 'https://www.youtube-nocookie.com/embed/' + yt;
    if (!image) {
      const m = decode(unCdata(descRaw)).match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
      if (m) image = httpsify(safeUrl(m[1]));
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
      if (Math.abs(c.items[0].time - it.time) > 36 * 3600e3) continue;
      // compare against each report already in the story, so differently-worded accounts still join
      for (const m of c.sets) {
        let shared = 0;
        tk.forEach(w => { if (m.has(w)) shared++; });
        const jac = shared / (tk.size + m.size - shared || 1);
        const ok = shared >= 3 || jac >= 0.3 || (shared >= 2 && jac >= 0.15);
        if (ok && jac >= bestScore) { best = c; bestScore = jac; }
      }
    }
    if (best) { best.items.push(it); best.sets.push(tk); }
    else clusters.push({ region: it.region, sets: [tk], items: [it] });
  }

  const stories = clusters.map(c => {
    // one entry per outlet; a video feed from the same outlet adds its video to that outlet instead of counting twice
    const byOutlet = new Map();
    for (const i of c.items) {
      const k = i.name.replace(/ \(video\)$/, '');
      const prev = byOutlet.get(k);
      if (!prev) byOutlet.set(k, { ...i, name: k });
      else for (const f of ['video', 'image', 'audio']) if (!prev[f] && i[f]) prev[f] = i[f];
    }
    const items = [...byOutlet.values()];
    const lead = items.find(i => i.image) || items[0];
    const briefItem = items.slice().sort((a, b) => b.summary.length - a.summary.length)[0];
    const groups = new Map();
    items.forEach(i => {
      if (!groups.has(i.group)) groups.set(i.group, []);
      groups.get(i.group).push({ id: i.src, name: i.name, ownership: i.ownership, headline: i.title, summary: i.summary, url: i.url, time: i.time, firstSeen: i.firstSeen, image: i.image || '', audio: i.audio || '', video: i.video || '' });
    });
    const pick = k => { const m = items.find(i => i[k]); return m ? { url: m[k], from: m.name, page: m.url } : null; };
    const outletCount = items.length;
    const time = Math.max(...items.map(i => i.time));
    return {
      id: Buffer.from(lead.url).toString('base64url').slice(-14),
      region: c.region,
      headline: lead.title,
      brief: briefItem.summary,
      briefFrom: briefItem.name,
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
  return stories.sort((a, b) => b.score - a.score).slice(0, 100);
}


// ---- Live monitoring: conditional GETs, rolling store, change detection ----
const feedCache = new Map(); // src.id -> { etag, lastModified, items, fails, nextTry }

async function fetchFeed(src, now = Date.now()) {
  const c = feedCache.get(src.id) || { items: [], fails: 0, nextTry: 0 };
  if (now < c.nextTry) return { ok: c.fails === 0, items: c.items, error: c.error || null, skipped: true };
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 6000);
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
    store[it.url] = old
      ? { ...it, firstSeen: old.firstSeen, ogTried: old.ogTried, image: it.image || old.image, audio: it.audio || old.audio, video: it.video || old.video, summary: it.summary || old.summary }
      : { ...it, firstSeen: now };
  }
  for (const k of Object.keys(store)) if (now - (store[k].time || store[k].firstSeen) > MAX_AGE_MS) delete store[k];
  return store;
}


// ---- Embedded proof: read each article's own preview (og:image / og:video / og:audio) once ----
const metaOf = (html, names) => {
  for (const n of names) {
    const a = html.match(new RegExp('<meta[^>]+(?:property|name)=["\']' + n + '["\'][^>]*content=["\']([^"\']+)["\']', 'i'));
    const b = html.match(new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name)=["\']' + n + '["\']', 'i'));
    const m = a || b;
    if (m) return decode(m[1]).trim();
  }
  return '';
};
async function enrichItem(it) {
  it.ogTried = true;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 4000);
  try {
    const r = await fetch(it.url, { signal: ac.signal, redirect: 'follow', headers: { 'user-agent': 'KritzaarBot/1.0 (link preview; links to originals)', accept: 'text/html' } });
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || 'html')) return;
    const html = (await r.text()).slice(0, 400000);
    const abs = u => { try { return httpsify(new URL(u, r.url || it.url).href); } catch { return ''; } };
    if (!it.image) { const u = metaOf(html, ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']); if (u) it.image = abs(u); }
    if (!it.video) {
      const v = abs(metaOf(html, ['og:video:secure_url', 'og:video', 'twitter:player:stream']));
      const yt = /youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/.exec(v);
      if (yt) it.video = 'https://www.youtube-nocookie.com/embed/' + yt[1];
      else if (/\.(mp4|webm)(\?|$)/i.test(v)) it.video = v;
    }
    if (!it.audio) { const a = abs(metaOf(html, ['og:audio:secure_url', 'og:audio'])); if (/\.(mp3|m4a|ogg|aac)(\?|$)/i.test(a)) it.audio = a; }
    if (!it.summary || it.summary.length < 40) { const d = toText(metaOf(html, ['og:description', 'description', 'twitter:description'])); if (d) it.summary = brief(d); }
  } catch { /* leave as is; the card still links to the original */ } finally { clearTimeout(t); }
}
async function enrichStore(store, now = Date.now(), cap = 20, workers = 10) {
  const todo = Object.values(store)
    .filter(i => !i.ogTried && !i.video && (!i.image || !i.summary || i.summary.length < 40))
    .filter(i => CONFLICT.test(i.title + ' ' + (i.summary || '')) && now - (i.time || now) <= MAX_AGE_MS)
    .sort((a, b) => b.time - a.time).slice(0, cap);
  let k = 0;
  await Promise.all(Array.from({ length: workers }, async () => { while (k < todo.length) await enrichItem(todo[k++]); }));
  return todo.length;
}

async function pollAll(store, now = Date.now()) {
  const results = await Promise.all(SOURCES.map(s => fetchFeed(s, now)));
  const fresh = [];
  const status = results.map((r, i) => {
    fresh.push(...r.items);
    return { id: SOURCES[i].id, name: SOURCES[i].name, group: SOURCES[i].group, ownership: SOURCES[i].ownership, ok: r.ok, count: r.items.length, error: r.error || null };
  });
  mergeStore(store, fresh, now);
  await enrichStore(store, now);
  const stories = buildStories(Object.values(store), now);
  const signature = stories.map(s => s.id + ':' + s.outletCount).join('|');
  return { stories, status, updated: now, signature };
}


// ---- Structured feed (one entry per conflict story, outlets listed with verbatim headlines) ----
function toFeed(state, now = Date.now()) {
  const iso = t => new Date(t).toISOString();
  return state.stories.map(s => {
    const outs = [];
    s.perspectives.forEach(g => g.outlets.forEach(o => outs.push({ o, group: g.group })));
    outs.sort((a, b) => a.o.time - b.o.time);
    const first = outs.length ? outs[0].o.time : s.time;
    const status = now - first < 3 * 3600e3 ? 'Breaking' : now - s.time < 12 * 3600e3 ? 'Developing' : 'Earlier';
    return {
      id: s.id,
      title: s.headline,
      region: s.region,
      status,
      lastUpdated: iso(s.lastUpdate || s.time),
      contextSummary: s.brief ? s.brief + (s.briefFrom ? ' (summary from ' + s.briefFrom + ')' : '') : '',
      perspectives: s.groupCount,
      outlets: outs.map((x, i) => {
        let domain = '';
        try { domain = new URL(x.o.url).hostname.replace(/^www\./, ''); } catch {}
        return { name: x.o.name, domain, group: x.group, ownership: x.o.ownership, headline: x.o.headline, publishedAt: iso(x.o.time), isFirstReport: i === 0, proofUrl: x.o.url };
      })
    };
  });
}

module.exports = { toFeed, SOURCES, parseFeed, buildStories, pollAll, mergeStore, enrichStore, enrichItem };
