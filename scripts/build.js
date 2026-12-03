'use strict';
// One poll, then write public/stories.json + public/index.html for static hosting. Run by GitHub Actions.
const fs = require('fs');
const path = require('path');
const { pollAll } = require('../core');
const root = path.join(__dirname, '..');
const storeFile = path.join(root, 'data', 'items.json');

(async () => {
  let store = {};
  try { store = JSON.parse(fs.readFileSync(storeFile, 'utf8')); } catch {}
  const state = await pollAll(store);
  fs.mkdirSync(path.dirname(storeFile), { recursive: true });
  fs.writeFileSync(storeFile, JSON.stringify(store));
  fs.mkdirSync(path.join(root, 'site'), { recursive: true });
  fs.writeFileSync(path.join(root, 'site', 'stories.json'), JSON.stringify(state));
  const frag = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  fs.writeFileSync(path.join(root, 'site', 'index.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + frag + '</body></html>');
  console.log(state.stories.length + ' stories, ' + state.status.filter(s => s.ok).length + '/' + state.status.length + ' sources ok');
})();
