'use strict';
// Builds the deployable page from src/page.src.html (readable unicode source).
//   public/index.html  ASCII-only fragment (used by server.js and the artifact)
//   site/index.html    full document that Cloudflare serves
// Usage: node scripts/make-site.js [dataUrl]
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const dataUrl = process.argv[2] !== undefined ? process.argv[2] : 'https://raw.githubusercontent.com/kartikmanarse18-lgtm/KritzaarConflict/data/stories.json';

let src = fs.readFileSync(path.join(root, 'src', 'page.src.html'), 'utf8');
const sources = JSON.parse(fs.readFileSync(path.join(root, 'sources.json'), 'utf8')).map(s => [s.name, s.group, s.ownership]);
src = src.replace('/*I18N*/{"langs":[],"d":{}}', fs.readFileSync(path.join(root, 'src', 'i18n.json'), 'utf8'));
src = src.replace('/*SOURCES*/[]', JSON.stringify(sources));

const hex = c => c.codePointAt(0).toString(16).toUpperCase();
const js = s => s.replace(/[^\x00-\x7f]/gu, c => { const p = c.codePointAt(0); return p > 0xffff ? c.split('').map(h => '\\u' + h.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('') : '\\u' + p.toString(16).toUpperCase().padStart(4, '0'); });
const html = s => s.replace(/[^\x00-\x7f]/gu, c => '&#x' + hex(c) + ';');
const css = s => s.replace(/[^\x00-\x7f]/gu, c => '\\' + hex(c) + ' ');

let out = '', i = 0;
const re = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g;
let m;
while ((m = re.exec(src))) {
  out += html(src.slice(i, m.index));
  out += m[1] === 'script' ? js(m[0]) : css(m[0]);
  i = m.index + m[0].length;
}
out += html(src.slice(i));

fs.mkdirSync(path.join(root, 'public'), { recursive: true });
fs.mkdirSync(path.join(root, 'site'), { recursive: true });
fs.writeFileSync(path.join(root, 'public', 'index.html'), out);
const ORIGIN = 'https://conflict.kritzaar.online';
const T = 'Live War News Today: Ukraine, Gaza, Iran, Sudan | Kritzaar';
const D = 'Latest war and conflict news from Ukraine, Gaza, Iran, Sudan, Myanmar and South Asia. See every story from many outlets side by side in their own words, with who funds them and links to the originals. Free.';
const KW = 'war news today, live war updates, latest war news, Ukraine war latest news, Russia Ukraine war live, Israel Gaza war live updates, Gaza news today, Iran news today, Sudan war news, Myanmar civil war news, India Pakistan news, world news today, breaking news world, conflict news, compare news sources, media bias, state media vs independent media, war of words politics, political news today, listen to news, news in Hindi, offline news app';
const LD = [
  { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Kritzaar Conflict', alternateName: 'Kritzaar', url: ORIGIN + '/', description: D, inLanguage: ['en', 'hi', 'es', 'fr'] },
  { '@context': 'https://schema.org', '@type': 'Organization', name: 'Kritzaar', url: ORIGIN + '/', logo: ORIGIN + '/icon-512.png' },
  { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [
    { '@type': 'Question', name: 'What is Kritzaar Conflict?', acceptedAnswer: { '@type': 'Answer', text: 'A free news aggregator that groups the same conflict story from many outlets and shows each outlet’s own headline, who owns or funds it, and a link to the original.' } },
    { '@type': 'Question', name: 'Does Kritzaar rewrite the news?', acceptedAnswer: { '@type': 'Answer', text: 'No. It shows each outlet’s own words and never rewrites or judges them. It labels whether an outlet is government-funded or aligned, independent or commercial.' } },
    { '@type': 'Question', name: 'How often is it updated?', acceptedAnswer: { '@type': 'Answer', text: 'The data refreshes about every two hours from more than 70 public news feeds.' } }
  ] }
];
const head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
  + '<title>' + T + '</title><meta name="description" content="' + D + '"><meta name="keywords" content="' + KW + '"><link rel="canonical" href="' + ORIGIN + '/">'
  + '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="author" content="Kritzaar"><meta name="theme-color" content="#0B0D10"><meta name="color-scheme" content="dark">'
  + '<meta property="og:type" content="website"><meta property="og:site_name" content="Kritzaar Conflict"><meta property="og:title" content="' + T + '"><meta property="og:description" content="' + D + '"><meta property="og:url" content="' + ORIGIN + '/"><meta property="og:image" content="' + ORIGIN + '/og-image.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_US">'
  + '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + T + '"><meta name="twitter:description" content="' + D + '"><meta name="twitter:image" content="' + ORIGIN + '/og-image.png">'
  + '<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-192.png">'
  + '<link rel="alternate" type="application/rss+xml" title="Kritzaar morning digest" href="https://raw.githubusercontent.com/kartikmanarse18-lgtm/KritzaarConflict/data/digest.xml"><link rel="sitemap" type="application/xml" href="/sitemap.xml">'
  + '<link rel="preconnect" href="https://raw.githubusercontent.com" crossorigin><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">'
  + '<script type="application/ld+json">' + JSON.stringify(LD) + '</script>'
  + '<script>window.KRITZAAR_DATA_URL=' + JSON.stringify(dataUrl) + ';</script></head><body>';
// the head tags in the source belong to the head above, so drop them from the body copy
const bodyOut = out.replace(/^\s*(?:<title>[\s\S]*?<\/title>\s*|<meta\b[^>]*>\s*|<link\b[^>]*>\s*)+/, '');
fs.writeFileSync(path.join(root, 'site', 'index.html'), head + bodyOut + '</body></html>');
fs.writeFileSync(path.join(root, 'site', 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: ' + ORIGIN + '/sitemap.xml\n');
const smp = path.join(root, 'site', 'sitemap.xml');
if (!fs.existsSync(smp)) fs.writeFileSync(smp, '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>' + ORIGIN + '/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>\n<url><loc>' + ORIGIN + '/stories/</loc><changefreq>daily</changefreq></url>\n</urlset>\n');
const pwa = path.join(root, 'src', 'pwa');
if (fs.existsSync(pwa)) for (const f of fs.readdirSync(pwa)) fs.copyFileSync(path.join(pwa, f), path.join(root, 'site', f));
const sw = path.join(root, 'src', 'sw.js');
if (fs.existsSync(sw)) fs.copyFileSync(sw, path.join(root, 'site', 'sw.js'));
const og = path.join(root, 'public', 'og-image.png');
if (fs.existsSync(og)) fs.copyFileSync(og, path.join(root, 'site', 'og-image.png'));
console.log('built public/index.html (' + out.length + ' bytes) and site/index.html; non-ascii left: ' + (out.match(/[^\x00-\x7f]/g) || []).length);
