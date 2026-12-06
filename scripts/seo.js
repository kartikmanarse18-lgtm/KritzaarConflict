'use strict';
// Search-engine pages. Reads the latest stories.json and writes plain, crawlable HTML into site/:
//   site/s/<id>/index.html   one page per story (real URL, headline, brief, every outlet's headline with its link)
//   site/stories/index.html  an index of all of them
//   site/sitemap.xml
// Usage: node scripts/seo.js <stories.json> [siteDir]
const fs = require('fs'), path = require('path');
const { ownTag, flatOutlets } = require('./texts');
const file = process.argv[2], site = process.argv[3] || path.join(__dirname, '..', 'site'), trendFile = process.argv[4];
const ORIGIN = 'https://conflict.kritzaar.online';
const MAX = 60;
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sid = s => String(s.id).replace(/[^a-zA-Z0-9]/g, 'x');
const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const iso = t => new Date(t || Date.now()).toISOString();
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const stories = (data.stories || []).slice().sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, MAX);
if (!stories.length) { console.log('seo: no stories, nothing written'); process.exit(0); }
const CSS = 'body{margin:0;background:#0b0d10;color:#e8eaee;font:16px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}main{max-width:760px;margin:0 auto;padding:24px 18px 60px}a{color:#22d3ee}h1{font-size:28px;line-height:1.25;margin:.4em 0}h2{font-size:20px;margin:1.6em 0 .4em}.k{color:#22d3ee;font-size:13px;letter-spacing:.08em;text-transform:uppercase}.o{border:1px solid #232830;border-radius:12px;padding:12px 14px;margin:10px 0;background:#12151a}.o b{display:block}.o small{color:#9aa3b2}.btn{display:inline-block;background:#22d3ee;color:#08222a;font-weight:700;padding:12px 20px;border-radius:24px;text-decoration:none;margin:14px 0}nav a{margin-right:14px}';
const shell = (o) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(o.title) + '</title><meta name="description" content="' + esc(o.desc) + '"><link rel="canonical" href="' + o.url + '"><meta name="robots" content="index,follow,max-image-preview:large"><meta name="theme-color" content="#0B0D10"><meta property="og:type" content="article"><meta property="og:site_name" content="Kritzaar Conflict"><meta property="og:title" content="' + esc(o.title) + '"><meta property="og:description" content="' + esc(o.desc) + '"><meta property="og:url" content="' + o.url + '"><meta property="og:image" content="' + ORIGIN + '/og-image.png"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/icon-192.png"><script type="application/ld+json">' + JSON.stringify(o.ld).replace(/</g, '\\u003c') + '</script><style>' + CSS + '</style></head><body><main>' + o.body + '</main></body></html>';
const dir = path.join(site, 's');
fs.rmSync(dir, { recursive: true, force: true });
const urls = [];
for (const s of stories) {
  const id = sid(s), url = ORIGIN + '/s/' + id + '/', flat = flatOutlets(s);
  const first = flat.reduce((a, o) => (o.time && (!a || o.time < a.time) ? o : a), null);
  const title = cut(s.headline, 62) + ' | Kritzaar';
  const desc = cut((s.brief || s.headline) + ' Reported by ' + s.outletCount + ' outlets across ' + s.groupCount + ' viewpoint groups, each in its own words.', 158);
  let body = '<nav><a href="/">Kritzaar Conflict</a><a href="/stories/">All stories</a><a href="/#tool-war">War of words</a></nav><p class="k">' + esc(s.region) + '</p><h1>' + esc(s.headline) + '</h1>';
  if (s.brief) body += '<p>' + esc(s.brief) + (s.briefFrom ? ' <small>(Summary from ' + esc(s.briefFrom) + ')</small>' : '') + '</p>';
  body += '<p>' + s.outletCount + ' outlets in ' + s.groupCount + ' viewpoint groups reported this' + (first ? '; ' + esc(first.name) + ' was first' : '') + '. Updated ' + esc(iso(s.lastUpdate || s.time)) + '.</p><a class="btn" href="/#story-' + id + '">Open the full side-by-side comparison</a><h2>How each outlet reported it</h2>';
  const items = [];
  for (const g of s.perspectives || []) for (const o of g.outlets) {
    body += '<div class="o"><b>' + esc(o.name) + '</b><small>' + esc(ownTag(o.ownership)[0]) + ' · ' + esc(g.group) + '</small><p>' + esc(o.headline) + '</p><a href="' + esc(o.url) + '" rel="noopener nofollow">Read the original</a></div>';
    items.push({ '@type': 'ListItem', position: items.length + 1, url: o.url, name: o.name + ': ' + o.headline });
  }
  body += '<p><small>Kritzaar shows each outlet’s own wording and labels who funds it. It does not rewrite or judge. Always check the original.</small></p>';
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: s.headline, description: desc, url, inLanguage: 'en', dateModified: iso(s.lastUpdate || s.time), isPartOf: { '@type': 'WebSite', name: 'Kritzaar Conflict', url: ORIGIN + '/' }, about: s.region, mainEntity: { '@type': 'ItemList', name: 'Outlets reporting this story', numberOfItems: items.length, itemListElement: items.slice(0, 40) } };
  fs.mkdirSync(path.join(dir, id), { recursive: true });
  fs.writeFileSync(path.join(dir, id, 'index.html'), shell({ title, desc, url, ld, body }));
  urls.push({ url, mod: iso(s.lastUpdate || s.time), headline: s.headline, region: s.region, n: s.outletCount });
}

// Topic hub pages: the searches people actually type (war names, "latest news"), each listing the current stories.
const HUBS = {
  'Gaza & Israel': ['gaza-israel-war', 'Israel Gaza War: Latest News From Every Side', 'Israel Gaza war live updates and latest news', 'Latest news on the Israel Gaza war, Hamas, Hezbollah, Lebanon and the West Bank, reported by many outlets side by side with ownership labels and links to the originals.'],
  'Ukraine & Russia': ['ukraine-russia-war', 'Ukraine Russia War: Latest News From Every Side', 'Ukraine war latest news and live updates', 'The latest on the war in Ukraine, from Ukrainian, Russian, Western and independent outlets, each in its own words, so you can see where the coverage differs.'],
  'Iran & Gulf': ['iran-gulf-news', 'Iran and Gulf News Today: Compared Across Outlets', 'Iran news today and Gulf conflict updates', 'Today’s Iran and Gulf headlines, including strikes, sanctions and regional tension, compared across state-funded and independent outlets.'],
  'Sudan': ['sudan-war', 'Sudan War: Latest News From Every Side', 'Sudan war latest news', 'The latest news on the war in Sudan, Darfur and the RSF and army fighting, from regional, international and independent outlets.'],
  'Myanmar': ['myanmar-conflict', 'Myanmar Conflict: Latest News From Every Side', 'Myanmar conflict and civil war news', 'Latest reports on Myanmar’s conflict, the junta and resistance forces, from local exile media and international outlets.'],
  'South Asia': ['south-asia-conflict-news', 'South Asia Conflict News: India, Pakistan, Afghanistan', 'India Pakistan Afghanistan conflict news', 'Conflict and security news from India, Pakistan, Afghanistan and the wider region, side by side from outlets in each country.'],
  'Africa': ['africa-conflict-news', 'Africa Conflict News Today: Compared Across Outlets', 'Africa conflict news today', 'Conflict news from across Africa, from local and international outlets, with ownership labels.'],
  'Americas': ['americas-conflict-news', 'Americas Conflict and Security News', 'Americas conflict and security news', 'Conflict and security headlines from the Americas, compared across outlets.'],
  'Asia-Pacific': ['asia-pacific-conflict-news', 'Asia-Pacific Conflict and Security News', 'Asia-Pacific conflict and security news', 'Conflict and security headlines from the Asia-Pacific region, compared across outlets.'],
  'Other conflicts': ['world-conflict-news', 'World Conflict News Today: Every Side Compared', 'world conflict news today', 'Conflict news from around the world, with each outlet’s own headline, who funds it, and a link to the original.']
};
const allStories = (data.stories || []).slice().sort((a, b) => (b.score || 0) - (a.score || 0));
const hubLinks = [];
for (const [region, [slug, title, h1, intro]] of Object.entries(HUBS)) {
  const list = allStories.filter(x => x.region === region).slice(0, 40);
  if (!list.length) continue;
  hubLinks.push({ slug, title: h1, region });
  const body = '<nav><a href="/">Kritzaar Conflict</a><a href="/stories/">All stories</a></nav><p class="k">' + esc(region) + '</p><h1>' + esc(title) + '</h1><p>' + esc(intro) + ' Updated every two hours from more than 70 public news feeds.</p><h2>Latest stories</h2><ul>' + list.map(x => '<li><a href="/s/' + sid(x) + '/">' + esc(x.headline) + '</a> <small>(' + x.outletCount + ' outlets)</small></li>').join('') + '</ul><a class="btn" href="/">Open the live comparison</a><h2>More topics</h2><p>' + Object.values(HUBS).filter(h => h[0] !== slug).map(h => '<a href="/' + h[0] + '/">' + esc(h[2]) + '</a>').join(' · ') + '</p>';
  const url = ORIGIN + '/' + slug + '/';
  fs.mkdirSync(path.join(site, slug), { recursive: true });
  fs.writeFileSync(path.join(site, slug, 'index.html'), shell({ title: title + ' | Kritzaar', desc: cut(intro, 158), url, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description: intro, url, isPartOf: { '@type': 'WebSite', name: 'Kritzaar Conflict', url: ORIGIN + '/' }, mainEntity: { '@type': 'ItemList', itemListElement: list.slice(0, 20).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: ORIGIN + '/s/' + sid(x) + '/', name: x.headline })) } }, body }));
}

// Topic pages for the words people are reading and searching right now: our own hot names plus Google's trending searches,
// but only when we really have several stories about them (no empty "doorway" pages).
const STOP = new Set('The A An In On At For With After Before Why How What Who When Where Is Are Was Were As By From To Of And But Says Say Said New Over Amid Live Watch Video Photos Opinion Analysis Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Its His Her Their This That These Those Not No Yes More Most Two Three Four Five One Killed Kills Dies Dead Updates Update News Report Reports Day Year Years Week Now Today Latest Breaking Photo Explained Exclusive Full Top'.split(' '));
const ADJ = new Set('Ukrainian Israeli Russian Iranian Syrian Palestinian American British Chinese Saudi Indian Pakistani Turkish Lebanese Yemeni Afghan Sudanese Korean Japanese German French Polish Syrians Houthis'.split(' '));
const hay = x => (x.headline + ' ' + (x.brief || '') + ' ' + flatOutlets(x).map(o => o.headline).join(' ')).toLowerCase();
const hays = allStories.map(x => ({ x, h: hay(x) }));
const slug = t => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
const cand = new Map();
const addCand = (term, from) => { const k = slug(term); if (k.length < 3) return; const c = cand.get(k) || { term, from: new Set() }; if (from) c.from.add(from); cand.set(k, c); };
{ // hot names in our headlines
  const cnt = {};
  for (const x of allStories) {
    const seen = new Set();
    for (const h of [x.headline, ...flatOutlets(x).map(o => o.headline)]) for (let t of (h.match(/[A-Z][\w'’-]+(?:\s+(?:of|al|el|de|bin|the)\s+[A-Z][\w'’-]+|\s+[A-Z][\w'’-]+)*/g) || [])) {
      t = t.replace(/[’']s$/, ''); let w = t.split(/\s+/);
      if (w.length === 1 && (STOP.has(t) || ADJ.has(t) || t.length < 3)) continue;
      if (STOP.has(w[0]) && w.length > 1) { w.shift(); t = w.join(' '); if (w.length === 1 && (STOP.has(t) || ADJ.has(t) || t.length < 3)) continue; }
      seen.add(t);
    }
    seen.forEach(t => (cnt[t] = (cnt[t] || 0) + 1));
  }
  Object.keys(cnt).filter(t => cnt[t] >= 3).forEach(t => addCand(t, null));
}
const trendsBy = {};
try {
  const tj = JSON.parse(fs.readFileSync(trendFile, 'utf8'));
  for (const [geo, list] of Object.entries(tj.geos || {})) for (const t of list) { addCand(t.q, geo); (trendsBy[slug(t.q)] = trendsBy[slug(t.q)] || new Set()).add(geo); }
} catch {}
const outletNames = new Set(allStories.flatMap(x => flatOutlets(x).map(o => slug(o.name))));
const hubSlugs = new Set(Object.values(HUBS).map(h => h[0]));
const topics = [];
for (const [k, c] of cand) {
  if (/-news$/.test(k) || hubSlugs.has(k) || outletNames.has(k) || cand.has(k.replace(/s$/, '')) && k.endsWith('s')) continue;
  const re = new RegExp('(^|[^a-z0-9])' + c.term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)');
  const list = hays.filter(o => re.test(o.h)).map(o => o.x);
  const need = c.from.size ? 2 : 3;
  if (list.length >= need) topics.push({ k, term: c.term, list, trending: [...(trendsBy[k] || [])] });
}
topics.sort((a, b) => b.list.length - a.list.length);
const topTopics = topics.slice(0, 30);
fs.rmSync(path.join(site, 'topic'), { recursive: true, force: true });
for (const t of topTopics) {
  const url = ORIGIN + '/topic/' + t.k + '/', n = t.list.length;
  const title = cut(t.term + ' news today: ' + n + ' stories compared', 58) + ' | Kritzaar';
  const regions = [...new Set(t.list.map(x => x.region))];
  const intro = 'Latest stories mentioning ' + t.term + ', each reported by several outlets and shown side by side in their own words, with who funds each outlet. Covers ' + regions.join(', ') + '.';
  const body = '<nav><a href="/">Kritzaar Conflict</a><a href="/stories/">All stories</a></nav><p class="k">Topic</p><h1>' + esc(t.term) + ': latest news and how outlets report it</h1><p>' + esc(intro) + '</p>' + (t.trending.length ? '<p><small>Currently a trending search in ' + esc(t.trending.join(', ')) + '.</small></p>' : '') + '<h2>' + n + ' stories</h2><ul>' + t.list.slice(0, 30).map(x => '<li><a href="/s/' + sid(x) + '/">' + esc(x.headline) + '</a> <small>(' + esc(x.region) + ', ' + x.outletCount + ' outlets)</small></li>').join('') + '</ul><a class="btn" href="/">Open the live comparison</a><h2>Related topics</h2><p>' + topTopics.filter(o => o.k !== t.k).slice(0, 12).map(o => '<a href="/topic/' + o.k + '/">' + esc(o.term) + '</a>').join(' · ') + '</p>';
  fs.mkdirSync(path.join(site, 'topic', t.k), { recursive: true });
  fs.writeFileSync(path.join(site, 'topic', t.k, 'index.html'), shell({ title, desc: cut(intro, 158), url, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.term + ' news', description: intro, url, isPartOf: { '@type': 'WebSite', name: 'Kritzaar Conflict', url: ORIGIN + '/' }, mainEntity: { '@type': 'ItemList', itemListElement: t.list.slice(0, 20).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: ORIGIN + '/s/' + sid(x) + '/', name: x.headline })) } }, body }));
}
// index page
let ib = '<nav><a href="/">Kritzaar Conflict</a><a href="/#tool-war">War of words</a></nav><h1>Latest world conflict stories, side by side</h1><p>Every story below is reported by several outlets. Open one to see each outlet’s own headline, who funds it, and a link to the original.</p>';
ib += '<p>' + hubLinks.map(h => '<a href="/' + h.slug + '/">' + esc(h.title) + '</a>').join(' \u00B7 ') + '</p>';
ib += '<h2>Topics people are reading and searching</h2><p>' + topTopics.map(t => '<a href="/topic/' + t.k + '/">' + esc(t.term) + '</a>').join(' \u00B7 ') + '</p>';
const byRegion = {};
urls.forEach(u => (byRegion[u.region] = byRegion[u.region] || []).push(u));
for (const r of Object.keys(byRegion)) { ib += '<h2>' + esc(r) + '</h2><ul>' + byRegion[r].map(u => '<li><a href="' + u.url.replace(ORIGIN, '') + '">' + esc(u.headline) + '</a> <small>(' + u.n + ' outlets)</small></li>').join('') + '</ul>'; }
fs.mkdirSync(path.join(site, 'stories'), { recursive: true });
fs.writeFileSync(path.join(site, 'stories', 'index.html'), shell({ title: 'All world conflict stories, compared across outlets | Kritzaar', desc: 'Every current conflict story from many outlets, side by side: Ukraine, Gaza, Sudan, Myanmar, South Asia and more, with ownership labels and links to the originals.', url: ORIGIN + '/stories/', ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Kritzaar Conflict stories', url: ORIGIN + '/stories/' }, body: ib }));
// sitemap
const today = new Date().toISOString().slice(0, 10);
let sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
sm += '<url><loc>' + ORIGIN + '/</loc><lastmod>' + today + '</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>\n';
sm += '<url><loc>' + ORIGIN + '/stories/</loc><lastmod>' + today + '</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n';
for (const h of hubLinks) sm += '<url><loc>' + ORIGIN + '/' + h.slug + '/</loc><lastmod>' + today + '</lastmod><changefreq>hourly</changefreq><priority>0.9</priority></url>\n';
for (const t of topTopics) sm += '<url><loc>' + ORIGIN + '/topic/' + t.k + '/</loc><lastmod>' + today + '</lastmod><changefreq>daily</changefreq><priority>0.7</priority></url>\n';
for (const u of urls) sm += '<url><loc>' + u.url + '</loc><lastmod>' + u.mod.slice(0, 10) + '</lastmod><changefreq>daily</changefreq><priority>0.6</priority></url>\n';
fs.writeFileSync(path.join(site, 'sitemap.xml'), sm + '</urlset>\n');
console.log('seo: wrote', urls.length, 'story pages,', topTopics.length, 'topic pages, the index and the sitemap');
