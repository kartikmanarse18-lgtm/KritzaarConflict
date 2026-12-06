'use strict';
// Morning digest: top stories -> digest.json (history) + digest.xml (RSS). Optional Telegram send, once a day after 07:00 IST.
// Usage: node scripts/digest.js <outDir>
const fs = require('fs'), path = require('path');
const { ownTag, flatOutlets } = require('./texts');
const out = process.argv[2] || 'out';
const SITE = 'https://conflict.kritzaar.online/';
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sid = s => String(s.id).replace(/[^a-zA-Z0-9]/g, 'x');
const isState = o => /state|government|aligned/i.test(ownTag(o.ownership)) || /State/.test(ownTag(o.ownership));
function line(s) {
  const f = flatOutlets(s), st = f.filter(isState), ind = f.filter(o => !isState(o));
  let c = 'Reported by ' + s.outletCount + ' outlets across ' + s.groupCount + ' viewpoint groups.';
  if (!ind.length) c += ' Only government-funded or aligned outlets so far.';
  else if (!st.length) c += ' No government-funded outlet has reported it.';
  else c += ' State-funded/aligned: ' + st.slice(0, 2).map(o => o.name).join(', ') + '; independent/commercial: ' + ind.slice(0, 2).map(o => o.name).join(', ') + '.';
  return c;
}
try {
  const d = JSON.parse(fs.readFileSync(path.join(out, 'stories.json'), 'utf8'));
  const top = (d.stories || []).slice().sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 5);
  if (!top.length) process.exit(0);
  const now = new Date(), ist = new Date(now.getTime() + 5.5 * 3600e3), today = ist.toISOString().slice(0, 10);
  const items = top.map(s => ({ id: sid(s), region: s.region, headline: s.headline, brief: (s.brief || '').slice(0, 300), contrast: line(s), link: SITE + '#story-' + sid(s) }));
  let prev = { history: [] };
  try { prev = JSON.parse(fs.readFileSync(path.join(out, 'digest.json'), 'utf8')); } catch (e) {}
  const history = [{ date: today, items }].concat((prev.history || []).filter(h => h.date !== today)).slice(0, 14);
  const dig = { updated: now.toISOString(), sentDate: prev.sentDate || '', history };
  const rss = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Kritzaar Conflict - morning digest</title><link>' + SITE + '</link><description>Top conflict stories with the state versus independent contrast.</description>\n' +
    history.map(h => '<item><title>' + esc('Digest ' + h.date) + '</title><link>' + SITE + '</link><guid isPermaLink="false">kritzaar-digest-' + h.date + '</guid><pubDate>' + new Date(h.date + 'T07:00:00+05:30').toUTCString() + '</pubDate><description>' +
      esc(h.items.map(i => '<p><b>' + esc(i.region) + ':</b> <a href="' + i.link + '">' + esc(i.headline) + '</a><br/>' + esc(i.contrast) + '</p>').join('')) + '</description></item>').join('\n') + '\n</channel></rss>\n';
  fs.writeFileSync(path.join(out, 'digest.xml'), rss);
  const tok = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  const done = () => { fs.writeFileSync(path.join(out, 'digest.json'), JSON.stringify(dig)); };
  if (tok && chat && dig.sentDate !== today && ist.getUTCHours() >= 7) {
    const text = 'Kritzaar morning digest - ' + today + '\n\n' + items.map((i, n) => (n + 1) + '. ' + i.region + ': ' + i.headline + '\n' + i.contrast + '\n' + i.link).join('\n\n');
    fetch('https://api.telegram.org/bot' + tok + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) })
      .then(r => { if (r.ok) dig.sentDate = today; else console.log('telegram http', r.status); }).catch(e => console.log('telegram failed', e.message)).finally(done);
  } else done();
} catch (e) { console.log('digest skipped:', e.message); }
