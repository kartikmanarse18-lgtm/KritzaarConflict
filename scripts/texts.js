'use strict';
// The exact sentences the page speaks and shows. The page (src/page.src.html) builds the same strings.
const say = t => t.replace(/\s+/g, ' ').trim();
function ownTag(o) {
  const t = o || '';
  if (/aligned/i.test(t)) return 'State-Aligned';
  if (/state|government/i.test(t)) return 'State-Funded';
  if (/united nations|intergovernmental/i.test(t)) return 'Intergovernmental';
  if (/public/i.test(t)) return 'Public Broadcaster';
  if (/independent|non-profit|nonprofit|trust|collective|think tank/i.test(t)) return 'Independent';
  return 'Commercial Media';
}
const capS = (t, max) => { t = t || ''; if (t.length <= max) return t; const m = t.match(/[^.!?]+[.!?]+(\s|$)/g) || []; let o = ''; for (const x of m) { if (o && (o + x).length > max) break; o += x; } return (o || t.slice(0, max)).trim(); };
const sentences = (t, n) => { const m = (t || '').match(/[^.!?]+[.!?]+(\s|$)/g); return m ? m.slice(0, n).join('').trim() : (t || ''); };
const introText = s => say(s.region + '. ' + s.headline + '. Reported by ' + s.outletCount + (s.outletCount > 1 ? ' outlets' : ' outlet') + ' across ' + s.groupCount + (s.groupCount > 1 ? ' viewpoint groups.' : ' viewpoint group.'));
const briefText = s => s.brief ? say('Briefing' + (s.briefFrom ? ' from ' + s.briefFrom : '') + ': ' + capS(s.brief, 420)) : '';
const outletText = o => say(o.name + ', ' + ownTag(o.ownership) + ', reports: ' + o.headline + '.');
const summaryText = o => (o.summary && o.summary !== o.headline) ? say(o.name + ' summary: ' + capS(sentences(o.summary, 3), 320)) : '';
// short stable key used by the page to look up a translation of exactly this text
function tkey(t) { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36) + '.' + t.length; }
const warText = it => say('War of words, ' + it.country + '. ' + it.title + '. From ' + String(it.outlet || '').replace(/ \(community post, unverified\)/, '') + '.');
const flatOutlets = s => { const a = []; for (const g of s.perspectives) for (const o of g.outlets) a.push(o); return a; };
module.exports = { say, ownTag, sentences, introText, briefText, outletText, summaryText, capS, tkey, flatOutlets, warText };
