'use strict';
// Trending searches by country (Google Trends public RSS), with the news links Google lists for each.
// Output: <out>/trends.json. Usage: node scripts/trends.js <outDir>
const fs = require('fs'), path = require('path');
const out = process.argv[2] || 'out';
const GEOS = [['India', 'IN'], ['United States', 'US'], ['United Kingdom', 'GB'], ['Pakistan', 'PK'], ['Bangladesh', 'BD'], ['Australia', 'AU'], ['Canada', 'CA'], ['South Africa', 'ZA'], ['Nigeria', 'NG'], ['Philippines', 'PH'], ['Israel', 'IL'], ['Turkey', 'TR']];
const unesc = t => String(t || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
const tag = (x, n) => { const m = new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>', 'i').exec(x); return m ? unesc(m[1]) : ''; };
const safe = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
async function get(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000);
  try { const r = await fetch(url, { signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; KritzaarBot/1.0)', accept: 'application/rss+xml, text/xml, */*' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } finally { clearTimeout(t); }
}
function parse(xml) {
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(it => {
    const q = tag(it, 'title'); if (!q) return null;
    const news = (it.match(/<ht:news_item>[\s\S]*?<\/ht:news_item>/g) || []).map(n => ({ t: tag(n, 'ht:news_item_title'), u: safe(tag(n, 'ht:news_item_url')), s: tag(n, 'ht:news_item_source') })).filter(n => n.t && n.u).slice(0, 3);
    return { q, traffic: tag(it, 'ht:approx_traffic'), time: Date.parse(tag(it, 'pubDate')) || Date.now(), pic: safe(tag(it, 'ht:picture')), news };
  }).filter(Boolean);
}
(async () => {
  const geos = {}, status = [];
  await Promise.all(GEOS.map(async ([name, gl]) => {
    const st = { name, ok: false };
    for (const url of ['https://trends.google.com/trending/rss?geo=' + gl, 'https://trends.google.com/trends/trendingsearches/daily/rss?geo=' + gl]) {
      try { const items = parse(await get(url)).slice(0, 14); if (items.length) { geos[name] = items; st.ok = true; st.count = items.length; break; } } catch (e) { st.error = String(e.message || e); }
    }
    status.push(st);
  }));
  if (!Object.keys(geos).length) { console.log('trends: nothing fetched, keeping the previous file', JSON.stringify(status)); return; }
  fs.writeFileSync(path.join(out, 'trends.json'), JSON.stringify({ updated: Date.now(), geos, status }));
  console.log('trends:', Object.keys(geos).length, 'countries');
})().catch(e => console.log('trends skipped:', e.message));
