'use strict';
// "War of words": real, attributed political exchanges and community posts, from public feeds, by country.
// Nothing is written by Kritzaar. Output: <out>/politics.json. Usage: node scripts/politics.js <outDir>
const fs = require('fs'), path = require('path');
const { parseFeed, enrichItem } = require('../core');
const out = process.argv[2] || 'out';
const CAP_NEWS = 10, CAP_MEME = 8, MAX_AGE = 3 * 864e5;
const WORDS = '(slams OR "hits out" OR mocks OR jibe OR taunts OR roasts OR "takes a dig" OR swipe OR blasts OR "hits back")';
const GN = (q, hl, gl, ceid) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:3d') + '&hl=' + hl + '&gl=' + gl + '&ceid=' + ceid;
const COUNTRIES = [
  ['India', 'IN', 'en-IN', 'IN:en', '(opposition OR Congress OR BJP OR Modi OR Rahul)'],
  ['United States', 'US', 'en-US', 'US:en', '(Democrats OR Republicans OR Trump OR Congress)'],
  ['United Kingdom', 'GB', 'en-GB', 'GB:en', '(Labour OR Conservatives OR Starmer OR opposition)'],
  ['Pakistan', 'PK', 'en-PK', 'PK:en', '(PTI OR PML-N OR opposition OR government)'],
  ['Bangladesh', 'BD', 'en-BD', 'BD:en', '(BNP OR "Awami League" OR opposition)'],
  ['Australia', 'AU', 'en-AU', 'AU:en', '(Labor OR Liberal OR Albanese OR opposition)'],
  ['Canada', 'CA', 'en-CA', 'CA:en', '(Liberals OR Conservatives OR opposition)'],
  ['South Africa', 'ZA', 'en-ZA', 'ZA:en', '(ANC OR DA OR EFF OR opposition)'],
  ['Nigeria', 'NG', 'en-NG', 'NG:en', '(APC OR PDP OR opposition)'],
  ['Philippines', 'PH', 'en-PH', 'PH:en', '(Marcos OR Duterte OR opposition)'],
  ['Israel', 'IL', 'en-IL', 'IL:en', '(Knesset OR opposition OR coalition)'],
  ['Turkey', 'TR', 'en-TR', 'TR:en', '(AKP OR CHP OR opposition)']
];
// Direct political-news feeds: links go straight to the publisher, so the real picture and text can be read from the original page.
const DIRECT = [
  ['BBC News', 'United Kingdom', 'https://feeds.bbci.co.uk/news/politics/rss.xml'],
  ['The Guardian', 'United Kingdom', 'https://www.theguardian.com/politics/rss'],
  ['The Guardian', 'United States', 'https://www.theguardian.com/us-news/us-politics/rss'],
  ['NPR', 'United States', 'https://feeds.npr.org/1014/rss.xml'],
  ['Politico', 'United States', 'https://rss.politico.com/politics-news.xml'],
  ['NDTV', 'India', 'https://feeds.feedburner.com/ndtvnews-india-news'],
  ['The Hindu', 'India', 'https://www.thehindu.com/news/national/feeder/default.rss'],
  ['Hindustan Times', 'India', 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml'],
  ['The Indian Express', 'India', 'https://indianexpress.com/section/political-pulse/feed/'],
  ['Dawn', 'Pakistan', 'https://www.dawn.com/feeds/home'],
  ['ABC News (Australia)', 'Australia', 'https://www.abc.net.au/news/feed/51120/rss.xml'],
  ['CBC News', 'Canada', 'https://www.cbc.ca/webfeed/rss/rss-politics'],
  ['Daily Maverick', 'South Africa', 'https://www.dailymaverick.co.za/dmrss/']
];
const JAB = /\b(slams|slammed|hits out|hit out|mocks|mocked|jibes?|taunts|taunted|roasts|roasted|takes a dig|took a dig|swipes? at|swiped at|blasts|blasted|hits back|hit back|lashes out|lashed out)\b/i;
const POLI = /(congress|bjp|\baap\b|party|opposition|government|govt|minister|\bpm\b|prime minister|president|senator|senate|parliament|lok sabha|labour|tor(y|ies)|conservative|democrat|republican|\bgop\b|trump|biden|modi|rahul|kejriwal|starmer|leader|\bmps?\b|\bmla\b|\bcm\b|chief minister|rival|\bpti\b|pml|bnp|awami|\banc\b|\beff\b|\bapc\b|\bpdp\b|knesset|\bakp\b|\bchp\b|coalition|cabinet|speaker|netanyahu|erdogan|marcos|duterte)/i;
const CKW = [
  ['India', /(modi|rahul|\bbjp\b|kejriwal|\baap\b|lok sabha|rajya sabha|tamil nadu|kerala|omar abdullah|mamata|\btmc\b|india bloc|\bnda\b|bihar|uttar pradesh|shiv sena|\bncp\b|congress party|delimitation|stalin|yogi|owaisi)/i],
  ['Pakistan', /(\bpti\b|imran khan|pml-?n|shehbaz|bilawal|\bppp\b|islamabad|nawaz|asim munir)/i],
  ['Bangladesh', /(\bbnp\b|awami|hasina|yunus|dhaka)/i],
  ['United Kingdom', /(starmer|\blabour\b|\btory\b|\btories\b|reform uk|farage|sunak|badenoch|downing street|lib dem|reeves)/i],
  ['United States', /(trump|biden|vance|democrats?|republicans?|\bgop\b|white house|pelosi|schumer|\bmaga\b|capitol hill|newsom|senate)/i],
  ['Australia', /(albanese|dutton|ley\b|canberra|liberal party|labor party)/i],
  ['Canada', /(carney|poilievre|trudeau|\bndp\b|ottawa|bloc qu)/i],
  ['South Africa', /(\banc\b|ramaphosa|malema|\beff\b|steenhuisen|maimane)/i],
  ['Nigeria', /(tinubu|\bapc\b|\bpdp\b|atiku|abuja|peter obi)/i],
  ['Philippines', /(marcos|duterte|manila)/i],
  ['Israel', /(netanyahu|knesset|lapid|bennett|likud)/i],
  ['Turkey', /(erdo[gğ]an|\bakp\b|\bchp\b|imamoglu|ankara)/i]
];
const countryOf = (t, fallback) => { for (const [c, re] of CKW) if (re.test(t)) return c; return fallback; };
const MEMES = [['r/PoliticalHumor', 'United States', 'PoliticalHumor'], ['r/indiameme', 'India', 'indiameme']];
// Google News links are wrapped. Older ones carry the publisher address inside; decode it when possible.
function unwrap(u) {
  try {
    const x = new URL(u); if (!/(^|\.)news\.google\.com$/.test(x.hostname)) return u;
    const id = (x.pathname.split('/articles/')[1] || '').split('?')[0];
    const bin = Buffer.from(id.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('latin1');
    const m = bin.match(/https?:\/\/[\x21-\x7e]+/);
    return m ? m[0].replace(/[^\w\/%#?&=.~:+-]+$/, '') : u;
  } catch { return u; }
}
async function resolveGoogle(u) {
  try {
    const x = new URL(u); if (x.hostname !== 'news.google.com') return u;
    const id = (x.pathname.split('/articles/')[1] || '').split('?')[0]; if (!id) return u;
    const page = await get('https://news.google.com/articles/' + id + '?hl=en-US&gl=US&ceid=US:en');
    const sg = /data-n-a-sg="([^"]+)"/.exec(page), ts = /data-n-a-ts="([^"]+)"/.exec(page); if (!sg || !ts) return u;
    const inner = '["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],"X","X",1,[1,1,1],1,1,null,0,0,null,0],"' + id + '",' + ts[1] + ',"' + sg[1] + '"]';
    const body = 'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', inner, null, 'generic']]]));
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    try {
      const r = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'user-agent': 'Mozilla/5.0' }, body });
      const m = /garturlres\\",\\"(https?:[^"\\]+)/.exec(await r.text());
      return m ? m[1].replace(/\\u0026/g, '&').replace(/\\u003d/g, '=') : u;
    } finally { clearTimeout(t); }
  } catch { return u; }
}
const goodImg = u => u && !/(news\.google|googleusercontent|gstatic|google\.com\/images)/i.test(u);
const okeyOf = t => String(t).replace(/[^a-zA-Z0-9]/g, '');
const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
async function get(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'user-agent': 'KritzaarBot/1.0 (news aggregator; links to originals)', accept: 'application/rss+xml, application/xml, text/xml, */*' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}
(async () => {
  const now = Date.now(), items = [], status = [], seen = new Set();
  const add = (it, extra) => {
    const key = it.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 70);
    if (seen.has(key) || (it.time && now - it.time > MAX_AGE)) return false;
    seen.add(key); items.push(Object.assign({ id: Buffer.from(it.url).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 24), time: it.time || now }, extra)); return true;
  };
  await Promise.all(COUNTRIES.map(async ([name, gl, hl, ceid, who]) => {
    const st = { id: 'news-' + gl, name, ok: false };
    try {
      const xml = await get(GN(WORDS + ' ' + who, hl, gl, ceid));
      const parsed = parseFeed(xml, { id: 'gn-' + gl, name: 'Google News', group: name, ownership: '' });
      let n = 0;
      for (const it of parsed.sort((a, b) => b.time - a.time)) {
        if (n >= CAP_NEWS) break;
        const m = it.title.match(/^(.*) - ([^-]{2,60})$/);
        const title = clean(m ? m[1] : it.title), outlet = m ? clean(m[2]) : 'News outlet';
        if (!JAB.test(title) || !POLI.test(title)) continue;
        const ctry = countryOf(title, null); if (!ctry) continue;
        if (add({ ...it, title }, { kind: 'news', country: ctry, title, outlet, url: it.url, summary: '', image: it.image || '', video: it.video || '' })) n++;
      }
      st.ok = true; st.count = n;
    } catch (e) { st.error = String(e.message || e); }
    status.push(st);
  }));
  await Promise.all(DIRECT.map(async ([name, country, feed]) => {
    const st = { id: 'direct-' + okeyOf(name + country), name: name + ' (' + country + ')', ok: false };
    try {
      const parsed = parseFeed(await get(feed), { id: 'd-' + st.id, name, group: country, ownership: '' });
      let n = 0;
      for (const it of parsed.sort((a, b) => b.time - a.time)) {
        if (n >= 4) break;
        if (!JAB.test(it.title) || !POLI.test(it.title)) continue;
        if (add(it, { kind: 'news', country: countryOf(it.title, country), title: clean(it.title), outlet: name, url: it.url, summary: it.summary || '', image: it.image || '', video: it.video || '' })) n++;
      }
      st.ok = true; st.count = n;
    } catch (e) { st.error = String(e.message || e); }
    status.push(st);
  }));
  await Promise.all(MEMES.map(async ([label, country, sub]) => {
    const st = { id: 'meme-' + sub, name: label, ok: false };
    try {
      const xml = await get('https://www.reddit.com/r/' + sub + '/top/.rss?t=day');
      const parsed = parseFeed(xml, { id: 'rd-' + sub, name: label, group: country, ownership: '' }).filter(i => /^https?:\/\/(www\.)?reddit\.com\/r\/[^/]+\/comments\//i.test(i.url));
      let n = 0;
      for (const it of parsed) { if (n >= CAP_MEME) break; if (add(it, { kind: 'meme', country, title: clean(it.title), outlet: label + ' (community post, unverified)', url: it.url, summary: '', image: '', video: '' })) n++; }
      st.ok = true; st.count = n;
    } catch (e) { st.error = String(e.message || e); }
    status.push(st);
  }));
  items.sort((a, b) => b.time - a.time);
  // read the real picture, video and text from each original page (best effort, time limited)
  for (const it of items) if (it.kind === 'news') it.url = unwrap(it.url);
  { const gq = items.filter(i => i.kind === 'news' && /news\.google\.com/.test(i.url)).slice(0, 40); let ok = 0;
    await Promise.all(Array.from({ length: 6 }, async () => { while (gq.length) { const it = gq.shift(); const u = await resolveGoogle(it.url); if (u !== it.url) { it.url = u; ok++; } } }));
    console.log('politics: resolved', ok, 'wrapped Google links to the publisher'); }
  const queue = items.filter(i => i.kind === 'news' && !/news\.google\.com/.test(i.url) && (!i.image || !i.summary || i.summary.length < 40)).slice(0, 45);
  let enriched = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) { const it = queue.shift(); const had = !!it.image; await enrichItem(it); if (!had && it.image) enriched++; } }));
  for (const it of items) { delete it.ogTried; if (!goodImg(it.image)) it.image = ''; if (it.summary) it.summary = it.summary.slice(0, 320); }
  console.log('politics: pictures found for', items.filter(i => i.image).length, 'of', items.length, 'items');
  if (!items.length) { console.log('politics: nothing fetched, keeping the previous file', JSON.stringify(status)); process.exit(0); }
  fs.writeFileSync(path.join(out, 'politics.json'), JSON.stringify({ updated: now, items, status }));
  console.log('politics:', items.length, 'items', status.filter(s => s.ok).length + '/' + status.length, 'sources ok');
})().catch(e => console.log('politics skipped:', e.message));
