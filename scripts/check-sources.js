'use strict';
// Tests every feed in sources.json from your machine: node scripts/check-sources.js
const { SOURCES, parseFeed } = require('../core');
(async () => {
  let ok = 0;
  const rows = await Promise.all(SOURCES.map(async s => {
    try {
      const r = await fetch(s.feed, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'KritzaarBot/1.0', accept: 'application/rss+xml, application/xml, text/xml, */*' } });
      if (!r.ok) return [s, 'FAIL', 'HTTP ' + r.status];
      const n = parseFeed(await r.text(), s).length;
      if (!n) return [s, 'EMPTY', 'reachable but no items found'];
      ok++; return [s, 'OK', n + ' items'];
    } catch (e) { return [s, 'FAIL', String(e.cause && e.cause.code || e.message)]; }
  }));
  rows.forEach(([s, st, d]) => console.log(st.padEnd(6), s.name.padEnd(30), d));
  console.log('\n' + ok + ' of ' + SOURCES.length + ' feeds working. Fix or remove the others in sources.json.');
})();
