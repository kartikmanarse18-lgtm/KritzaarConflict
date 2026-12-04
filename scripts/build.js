'use strict';
// One poll, then write items.json (story history) and stories.json (what the site reads) into the out folder.
const fs = require('fs');
const path = require('path');
const { pollAll, toFeed } = require('../core');
const out = path.resolve(process.env.KRITZAAR_OUT || path.join(__dirname, '..', 'out'));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  let store = {};
  try { store = JSON.parse(fs.readFileSync(path.join(out, 'items.json'), 'utf8')); } catch {}
  const state = await pollAll(store);
  fs.writeFileSync(path.join(out, 'items.json'), JSON.stringify(store));
  fs.writeFileSync(path.join(out, 'stories.json'), JSON.stringify(state));
  fs.writeFileSync(path.join(out, 'conflicts.json'), JSON.stringify(toFeed(state), null, 1));
  console.log(state.stories.length + ' stories, ' + state.status.filter(s => s.ok).length + '/' + state.status.length + ' sources ok');
})();
