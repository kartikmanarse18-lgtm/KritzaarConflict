'use strict';
// "War of words": real, attributed political exchanges and community posts, from public feeds, by country.
// Nothing is written by Kritzaar. Output: <out>/politics.json. Usage: node scripts/politics.js <outDir>
const fs = require('fs'), path = require('path');
const { parseFeed } = require('../core');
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
const MEMES = [['r/PoliticalHumor', 'United States', 'PoliticalHumor'], ['r/indiameme', 'India', 'indiameme']];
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
        if (add({ ...it, title }, { kind: 'news', country: name, title, outlet, url: it.url, summary: '', image: it.image || '', video: it.video || '' })) n++;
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
  if (!items.length) { console.log('politics: nothing fetched, keeping the previous file', JSON.stringify(status)); process.exit(0); }
  fs.writeFileSync(path.join(out, 'politics.json'), JSON.stringify({ updated: now, items, status }));
  console.log('politics:', items.length, 'items', status.filter(s => s.ok).length + '/' + status.length, 'sources ok');
})().catch(e => console.log('politics skipped:', e.message));
