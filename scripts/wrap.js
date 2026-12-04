'use strict';
// Makes site/index.html (the page Cloudflare serves) and tells it where the news data lives.
// Usage: node scripts/wrap.js https://raw.githubusercontent.com/USER/REPO/data/stories.json
const fs = require('fs');
const path = require('path');
const url = process.argv[2] || '';
const frag = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
fs.mkdirSync(path.join(__dirname, '..', 'site'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'site', 'index.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><script>window.KRITZAAR_DATA_URL=' + JSON.stringify(url) + ';</script></head><body>' + frag + '</body></html>');
console.log('site/index.html written, data from: ' + (url || '(same site)'));
