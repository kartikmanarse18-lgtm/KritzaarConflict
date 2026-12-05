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
fs.writeFileSync(path.join(root, 'site', 'index.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0B0D10"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png"><script>window.KRITZAAR_DATA_URL=' + JSON.stringify(dataUrl) + ';</script></head><body>' + out + '</body></html>');
const pwa = path.join(root, 'src', 'pwa');
if (fs.existsSync(pwa)) for (const f of fs.readdirSync(pwa)) fs.copyFileSync(path.join(pwa, f), path.join(root, 'site', f));
const sw = path.join(root, 'src', 'sw.js');
if (fs.existsSync(sw)) fs.copyFileSync(sw, path.join(root, 'site', 'sw.js'));
const og = path.join(root, 'public', 'og-image.png');
if (fs.existsSync(og)) fs.copyFileSync(og, path.join(root, 'site', 'og-image.png'));
console.log('built public/index.html (' + out.length + ' bytes) and site/index.html; non-ascii left: ' + (out.match(/[^\x00-\x7f]/g) || []).length);
