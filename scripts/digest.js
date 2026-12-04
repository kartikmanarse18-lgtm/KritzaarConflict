'use strict';
// Sends a morning digest to Telegram (free). Skips quietly if the secrets are not set.
const fs = require('fs');
const path = require('path');
const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
if (!token || !chat) { console.log('Telegram secrets not set; skipping digest.'); process.exit(0); }
const state = JSON.parse(fs.readFileSync(path.join(process.env.KRITZAAR_OUT || path.join(__dirname, '..', 'out'), 'stories.json'), 'utf8'));
const top = state.stories.slice(0, 7);
if (!top.length) { console.log('No stories; nothing to send.'); process.exit(0); }
const site = process.env.SITE_URL || '';
const lines = top.map((s, i) => `${i + 1}. ${s.headline}\n   ${s.outletCount} outlets \u00b7 ${s.groupCount} viewpoints \u00b7 ${s.region}`);
const text = 'Kritzaar morning digest\nMost widely reported conflict stories:\n\n' + lines.join('\n\n') + (site ? '\n\nAll sides and proof: ' + site : '');
fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true })
}).then(async r => { if (!r.ok) { console.error('Telegram error', r.status, await r.text()); process.exit(1); } console.log('Digest sent'); });
