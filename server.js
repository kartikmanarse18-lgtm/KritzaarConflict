'use strict';
// Kritzaar live server: polls feeds every POLL_SECONDS (default 2700 = 45 minutes), pushes changes to open pages (SSE).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pollAll } = require('./core');

const PORT = process.env.PORT || 3000;
const POLL_MS = Math.max(30, +process.env.POLL_SECONDS || 2700) * 1000;
const STORE_FILE = path.join(__dirname, 'data', 'items.json');

let store = {};
try { store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')); } catch {}
let state = { stories: [], status: [], updated: 0, signature: '' };
const clients = new Set();

async function tick() {
  try {
    const next = await pollAll(store);
    const changed = next.signature !== state.signature;
    state = next;
    try { fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true }); fs.writeFileSync(STORE_FILE, JSON.stringify(store)); } catch {}
    if (changed) for (const c of clients) c.write('event: update\ndata: ' + state.updated + '\n\n');
    console.log(`[${new Date().toISOString()}] ${state.stories.length} stories, ${state.status.filter(s => s.ok).length}/${state.status.length} sources ok${changed ? ', CHANGED' : ''}`);
  } catch (e) { console.error('poll failed', e); }
}

function page() {
  const frag = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + frag + '</body></html>';
}

tick();
setInterval(tick, POLL_MS);
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 25000);

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/stories' || url === '/stories.json') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(state));
  }
  if (url === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 5000\n\n');
    clients.add(res);
    return req.on('close', () => clients.delete(res));
  }
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(page());
  }
  res.writeHead(404); res.end('Not found');
}).listen(PORT, () => console.log('Kritzaar live on http://localhost:' + PORT + ' (polling every ' + POLL_MS / 1000 + 's)'));
