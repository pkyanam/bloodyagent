(() => {
var DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function set(words) { var out = Object.create(null); words.split(' ').forEach(w => { out[w] = 1; }); return out; }
var COMMON = set('a an and are as at be by for from has have if in into is it its of on or so that the their then there these this to was when which will with you your');
var ASKING = set('about am are can could did do does doesn don how i is isn me my need our please should tell us want was we what where who whose why won would');
var FOLD = 'aaaaaaaceeeeiiiidnooooo ouuuuytsaaaaaaaceeeeiiiidnooooo ouuuuytyaaaaaaccccccccddddeeeeeeeeeegggggggghhhhiiiiiiiiiiiijjkkkllllllllllnnnnnnnnnoooooooorrrrrrssssssssttttttuuuuuuuuuuuuwwyyyzzzzzzs';
var VALUES = [];
for (var d = 0; d < 64; d++) VALUES[DIGITS.charCodeAt(d)] = d;
var WIDE = 2;
function kind(c) {
if (c < 128) return c > 96 && c < 123 ? 1 : c > 64 && c < 91 ? 2 : c > 47 && c < 58 ? 3 : c === 95 ? 4 : 0;
if (c < 0xC0) return c === 0xAA || c === 0xB5 || c === 0xBA ? 1 : 0;
if (c === 0xD7 || c === 0xF7) return 0;
if (c < 0x2000) return 1;
if (c < 0x2C00 || (c >= 0x3000 && c < 0x3040)) return 0;
if ((c >= 0x3040 && c < 0xA000) || (c >= 0xAC00 && c < 0xD7B0) || (c >= 0xF900 && c < 0xFB00)) return 5;
return c >= 0xD800 ? 0 : 1;
}
function fold(c) {
if (c < 128) return String.fromCharCode(c > 64 && c < 91 ? c + 32 : c);
if (c >= 0xC0 && c < 0x180) return FOLD[c - 0xC0];
return String.fromCharCode(c).toLowerCase().charAt(0);
}
function words(s, emit) {
var n = s.length, i = 0;
function at(j) { return j < n ? kind(s.charCodeAt(j)) : 0; }
function word() {
var from = i, start = i, part = '', whole = '', parts = 0, before = 0, k;
while ((k = at(i)) && k !== 5) {
var splits = k === 2 && (before === 1 || before === 3 || (before === 2 && at(i + 1) === 1));
if ((splits || k === 4) && part) { emit(start, i, part, 0); parts++; part = ''; }
var c = fold(s.charCodeAt(i));
if (k !== 4) { if (!part) start = i; part += c; }
whole += c;
before = k;
i++;
}
if (part) { emit(start, i, part, 0); parts++; }
if (parts > 1) emit(from, i, whole, 1);
return whole;
}
while (i < n) {
var k = at(i);
if (!k) { i++; continue; }
if (k === 5) {
var first = i++;
if (at(i) !== 5) emit(first, i, fold(s.charCodeAt(first)), 0);
for (; at(i) === 5; i++) emit(i - 1, i + 1, fold(s.charCodeAt(i - 1)) + fold(s.charCodeAt(i)), 0);
continue;
}
var from = i, whole = word(), count = 1;
for (;;) {
var gap = s[i] === '.' ? 1 : s[i] === ':' && s[i + 1] === ':' ? 2 : 0;
if (!gap || !at(i + gap) || at(i + gap) === 5) break;
i += gap;
whole += '.' + word();
count++;
}
if (count > 1) emit(from, i, whole, 2);
}
}
function numbers(s) {
var out = [], n = 0, unit = 1;
for (var i = 0; i < s.length; i++) {
var v = VALUES[s.charCodeAt(i)];
if (v > 31) { n += (v - 32) * unit; unit *= 32; } else { out.push(n + v * unit); n = 0; unit = 1; }
}
return out;
}
function unfold(s) {
var out = [], word = '';
s.replace(/([A-Z])([^A-Z]*)/g, (all, shared, rest) => { out.push(word = word.slice(0, shared.charCodeAt(0) - 65) + rest); });
return out;
}
function bits(m) { var n = 0; for (; m; m &= m - 1) n++; return n; }
function escape(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function lower(list, w) {
var a = 0, b = list.length;
while (a < b) { var m = (a + b) >> 1; if (list[m] < w) a = m + 1; else b = m; }
return a;
}
function slip(a, b, open) {
var i = 0;
while (i < a.length && i < b.length && a[i] === b[i]) i++;
function same(x, y) {
var rest = a.slice(x);
return open ? b.startsWith(rest, y) : b.slice(y) === rest;
}
return same(i + 1, i + 1) || same(i + 1, i) || same(i, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && same(i + 2, i + 2));
}
function stem(w) {
var m = /^(.{3,}?)(?:ations?|ings?|ed|ers?|es|ly|e)$/.exec(w), root = m && m[1];
if (!root || !/[aeiouy]/.test(root)) return w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w;
return /([^aeioulsz\x80-\uffff])\1$/.test(root) ? root.slice(0, -1) : root;
}
function forms(root) {
return ' s e es ed er ers ing ings ation ations ly'.split(' ').map(end => root + end).concat('ed er ers ing ings'.split(' ').map(end => root + root.slice(-1) + end));
}
function read(text) {
var units = [], names = [], had = {}, needed = 0, at = 0;
words(text, (from, to, word, level) => {
var unit = { word: word, root: level ? word : stem(word), last: to === text.length, name: level > 0, from: from, at: level ? 0 : at++, common: COMMON[word] };
if (had[level + word]) return;
had[level + word] = 1;
if (level) names.push(unit); else units.push(unit);
});
var about = units.filter(u => !ASKING[u.word] && !u.common);
var start = units.length && ASKING[units[0].word] && about.length ? about[0].at : 0;
if (about.length) units = units.filter(u => !ASKING[u.word]);
units = units.slice(0, 12);
units.forEach((u, k) => {
u.at -= start;
u.dot = /[.:]/.test(text[u.from - 1]);
if (!about.length || !(u.common || (u.word.length === 1 && u.word < '\x7f' && !u.last))) needed |= 1 << k;
});
if (!needed) needed = (1 << units.length) - 1;
units.forEach((u, k) => { u.need = needed >> k & 1; });
return { units: units, names: names, needed: needed, size: at - start, capital: /[A-Z]/.test(text) };
}
function placesOf(part, t) {
var it = part.read[t];
if (it) return it;
it = part.read[t] = { docs: [], how: [], value: [], head: [], text: part.places[t] || '', spots: [] };
var s = it.text, i = 0, doc = 0;
function next() {
for (var n = 0, unit = 1; ; unit *= 32) {
var v = VALUES[s.charCodeAt(i++)];
if (v < 32) return n + v * unit;
n += (v - 32) * unit;
}
}
while (i < s.length) {
var n = next(), how = n % 2 ? next() : 4, head = how & 8 ? [next(), next()] : null;
doc += n >> 1;
it.docs.push(doc++);
it.how.push(how);
it.head.push(head);
it.value.push(how & 4 ? VALUES[s.charCodeAt(i++)] * 2.2 / 63 : 0);
it.spots.push(i);
if (how & 4) while (next() % 2);
}
return it;
}
function spotsOf(it, i) {
var out = [], at = 0;
if (it.how[i] & 4) numbers(it.text.slice(it.spots[i], it.spots[i] + 200)).some(n => { out.push(at += n >> 1); return n % 2 === 0; });
return out;
}
window.bloodySearch = function (url) {
var folder = url.replace(/[^\/]*$/, ''), ix = null, loading = null, parts = [], texts = [], asking = 0, filling = false, pause = 0;
function get(from, options) {
return fetch(from, options).then(r => {
if (!r.ok) throw new Error('search: ' + from + ' answered ' + r.status);
return r.json();
});
}
function open(raw) {
ix = { raw: raw, keys: unfold(raw.words), texts: [], first: [], page: [], tag: [], sets: [], pieces: 0 };
var doc = 0, p = 0;
numbers(raw.docs).forEach(n => {
ix.first.push(doc);
for (n++; n--; doc++) ix.page.push(p);
p++;
});
ix.first.push(doc);
doc = 0;
numbers(raw.texts).forEach(n => { ix.texts.push(doc += n); });
for (var runs = numbers(raw.tagged), i = 0; i < runs.length; i += 2) for (var n = runs[i + 1]; n--;) ix.tag.push(runs[i] - 1);
ix.sets = [{ from: 0, to: raw.pages[0], weight: 1 }, { from: raw.pages[0], to: raw.pages[0] + raw.pages[1], weight: 0.05 }];
parts = [];
texts = [];
api.tags = raw.tags.map(t => ({ tag: t[0], title: t[1] }));
}
function load(options) {
if (!loading) {
loading = get(url, options).then(open);
loading.catch(() => { loading = null; });
}
return loading;
}
function file(list, i, name) {
if (!list[i]) {
list[i] = get(folder + 'search/' + ix.raw.id + '/' + name + i + '.json').then(raw => (list[i] = raw));
list[i].catch(() => { list[i] = null; });
}
return list[i];
}
function part(i) {
if (parts[i] && parts[i].terms) return parts[i];
return Promise.resolve(file(parts, i, '')).then(it => {
if (!it.terms) { it.terms = unfold(it.words); it.places = it.places.split(' '); it.read = []; }
});
}
function range(w) {
return [lower(ix.keys, w + '\0') - 1, lower(ix.keys, w + '\uffff') - 1].map(n => Math.max(0, n));
}
function between(r) { var out = []; for (var i = r[0]; i <= r[1]; i++) out.push(i); return out; }
function wide(w) { var r = range(w); return r[1] - r[0] >= WIDE; }
function filesFor(u, whole) {
var w = u.word, root = u.root, out = [];
if (u.name) {
out = between(range('#' + w)).slice(0, 3);
if (/[._]/.test(w)) return out;
} else {
for (var c in COMMON) if (c === w || (u.last && c.startsWith(w))) { out = between(range('!' + c)).concat(out); if (u.common && !u.need) return out; }
}
if (whole || !wide(root)) return out.concat(between(range(root)));
if (!wide(w)) out = out.concat(between(range(w)));
return out.concat((root.length < 3 ? [w] : forms(root)).map(f => range(f)[0]));
}
function fetchAll(list) {
var wait = [], had = {};
list.forEach(i => { if (!had[i]) { had[i] = 1; var p = part(i); if (p.then) wait.push(p); } });
return wait.length ? Promise.all(wait) : null;
}
function scan(mark, w, found) {
var r = range(mark + w);
for (var i = r[0]; i <= r[1]; i++) {
var it = parts[i];
if (!it || !it.terms) continue;
for (var t = lower(it.terms, mark + w); t < it.terms.length && it.terms[t].startsWith(mark + w); t++) found(it.terms[t].slice(mark.length), it, t);
}
}
function gather(u) { u.sets = ix.sets.map(set => candidates(u, set)); }
function candidates(u, set) {
var w = u.word, root = u.root, out = [], exact = false, whole = false, all = [];
function add(t, it, i, weight) {
var places = placesOf(it, i), from = lower(places.docs, ix.first[set.from]), to = lower(places.docs, ix.first[set.to]);
if (from === to) return;
all.push({ term: t, weight: weight, exact: t === w, places: places, from: from, to: to });
if (t === w) exact = whole = true;
}
if (u.guess) {
u.guess.forEach(g => { scan('', g[0], (t, it, i) => { if (t === g[0]) add(t, it, i, g[1]); }); });
return { list: all };
}
if (u.name) scan('#', w, add);
if (!u.name || !/[._]/.test(w)) { scan('!', root, add); scan('', root, add); }
all.forEach(it => {
var t = it.term, open = t.startsWith(w), weight = 0;
if (t === w) weight = 1;
else if (!u.name && stem(t) === root) { whole = true; weight = 0.9; }
else if (open && u.last && (!exact || u.common)) weight = 0.5 + 0.35 * w.length / t.length;
else if (open && w.length > 2) weight = (exact ? 0 : 0.15) + 0.35 * w.length / t.length;
if (!weight) return;
it.weight = weight;
out.push(it);
});
if (!whole) out.forEach(c => { c.weight = 0.5 + 0.35 * w.length / c.term.length; });
return { list: out, exact: exact, whole: whole };
}
async function guess(u) {
var w = u.word, found = [], mark = '-' + w[0], rest = w.slice(1);
u.guess = found;
if (u.name || w.length < 4 || kind(w.charCodeAt(0)) === 5) return;
if (between(range(mark)).length > 8) mark += w[1];
var others = [['-', rest], ['-', w[1] + w[0] + w.slice(2)], ['/', rest], ['/', w]];
await fetchAll(between(range(mark)).concat(others.map(o => range(o[0] + o[1])[0])));
scan('-', mark.slice(1), t => {
if (t.length <= w.length + 1 && t.length >= w.length - 1 && slip(w, t, false)) found.push([t, 0.6]);
else if (u.last && t.length >= w.length - 1 && slip(w, t, true)) found.push([t, 0.4 * w.length / t.length]);
});
others.forEach(o => {
scan(o[0], o[1], (t, it, i) => {
if (t === o[1]) (o[0] === '-' ? [''] : it.places[i].split('')).forEach(c => { if (!found.some(f => f[0] === c + t)) found.push([c + t, 0.4]); });
});
});
found.sort((a, b) => b[1] - a[1]).splice(40);
await fetchAll(found.map(f => range(f[0])[0]));
gather(u);
}
function rank(set, ask, allowed) {
var units = ask.units, needed = ask.needed, from = ix.first[set.from], to = ix.first[set.to], docs = to - from;
var score = new Float64Array(docs), mask = new Int32Array(docs), headMask = new Int32Array(docs), textMask = new Int32Array(docs), unit = new Float64Array(docs), pages = {};
function pageOf(p) { return pages[p] || (pages[p] = { page: +p, title: 0, mask: 0, found: 0, docs: [] }); }
units.concat(ask.names).forEach((u, k) => {
var c = u.found, bit = u.name ? 0 : 1 << k, touched = [], best = {}, count = 0;
c.list.forEach(it => {
if (!c.exact || it.weight >= 0.9) count += it.to - it.from;
});
count = Math.min(count, units.length + ask.names.length > 1 ? docs : docs / 2);
var rare = Math.log(1 + (docs - count + 0.5) / (count + 0.5)) * (u.name ? 1.5 : u.common && !(needed & bit) ? 0.25 : 1);
c.list.forEach(it => {
var places = it.places, weight = it.weight * rare;
for (var i = it.from; i < it.to; i++) {
var doc = places.docs[i], how = places.how[i];
if (allowed && !allowed[ix.tag[ix.page[doc]]]) continue;
if (how & 1) { var p = ix.page[doc]; if (!(best[p] >= weight * 5)) best[p] = weight * 5; }
if (how & 2) headMask[doc - from] |= bit;
if (how & 4) textMask[doc - from] |= bit;
var s = weight * (places.value[i] + (how & 2 ? 3 : 0));
if (s > unit[doc - from]) { if (!unit[doc - from]) touched.push(doc); unit[doc - from] = s; }
}
});
touched.forEach(doc => { var d = doc - from, p = pageOf(ix.page[doc]); if (!score[d]) p.docs.push([doc, 0]); score[d] += unit[d]; unit[d] = 0; mask[d] |= bit; p.found |= bit; });
for (var p in best) { var it = pageOf(p); it.title += best[p]; it.mask |= bit; it.found |= bit; }
});
var most = 0, list = [], all = bits(needed), p;
for (p in pages) most = Math.max(most, bits(pages[p].found & needed));
if (!most) return null;
for (p in pages) {
var it = pages[p], lacks = most - bits(it.found & needed), top = 0, rest = 0;
if (lacks > 1 || (lacks && (most < 2 || bits((it.mask | headMask[ix.first[p] - from]) & needed) < most - 1))) continue;
it.docs.sort((a, b) => a[0] - b[0]).forEach(d => {
var at = d[0] - from, part = bits((mask[at] | it.mask) & needed) / all, said = bits((headMask[at] | it.mask) & needed) / all;
d[1] = score[at] * part * part * (1 + 0.6 * said * said);
d[3] = d[0] === ix.first[p] ? +((textMask[at] & needed) > 0) : +((headMask[at] & needed) > 0) + +((textMask[at] & ~headMask[at] & needed) > 0);
rest += d[1];
top = Math.max(top, d[1]);
});
it.score = (it.title + top + 0.2 * Math.min(rest - top, 2 * top)) * (lacks ? 0.6 : 1);
list.push(it);
}
list.sort((a, b) => b.score - a.score || a.page - b.page);
list = list.slice(0, 80);
look(list, ask, set.weight);
return { most: most, list: list };
}
function look(list, ask, weight) {
var near = new Map(), shown = ask.units.filter(u => u.need), last = ask.units[ask.units.length - 1], going = last.last && (!last.found.whole || last.common);
list.forEach(it => {
near.set(ix.first[it.page], []);
it.docs.forEach(d => { near.set(d[0], []); });
});
ask.units.forEach(u => {
u.found.list.forEach(c => {
for (var i = c.from; i < c.to; i++) {
var uses = near.get(c.places.docs[i]);
if (uses) uses.push([u, c, i]);
}
});
});
list.forEach(it => {
var title = said(near.get(ix.first[it.page]), ask, shown, going, 1), gain = title.like === 4 ? 2.5 : title.like === 3 ? 1.6 : title.like === 2 ? 1.5 : title.like ? 1.25 : 1, whole = gain >= 1.6, exact = title.exact, best = 0;
gain *= 1 + 0.6 * title.share;
it.docs.sort(better).forEach((d, i) => {
var more = 1, uses = near.get(d[0]);
if (d[0] !== ix.first[it.page]) {
var head = said(uses, ask, ask.units, going, 2);
more = head.like > 3 ? 2 : head.like === 3 && head.dotted ? (ask.names.length || weight === 1 ? 1.8 : 1.3) : head.like ? 1.3 : 1;
if (head.exact) exact = true;
best = Math.max(best, more);
if (more < 1.8) more *= 1 + 0.4 * head.share;
}
if (shown.length > 1 && more < 1.8 && i < 4) more *= 1 + 0.5 * close(uses, shown);
d[1] *= more;
d[2] = more;
});
it.score *= gain * it.docs.reduce((n, d) => Math.max(n, d[2]), 1) * (exact || (ask.names.length && (whole || best >= 1.8)) ? 1 : weight);
it.docs.sort(better);
});
}
function better(a, b) { return b[1] - a[1] || a[0] - b[0]; }
function said(uses, ask, units, going, where) {
var out = { like: 0, share: 0 }, at = {}, held = 0, which = 0, used = 0, common = 0, size = 0, plain = 0, needs = 0;
units.forEach(u => { if (u.need) needs |= 1 << u.at; });
uses.forEach(use => {
var u = use[0], c = use[1], head = c.places.head[use[2]];
if (!head || !(c.places.how[use[2]] & where)) return;
var place = head[0] >> 2, k = units.indexOf(u);
size = head[1] >> 2;
plain = size - (head[1] & 3);
out.dotted = head[0] & 2;
out.capital = head[0] & 1;
if (c.exact || (going && u.last && c.term.startsWith(u.word))) { var from = place - u.at; at[from] = (at[from] || 0) | 1 << u.at; if (!c.exact) out.longer = 1; }
if (k < 0 || used >> place & 1) return;
used |= 1 << place;
which |= 1 << k;
if (COMMON[c.term]) common++;
held += !c.term.startsWith(u.word) || stem(c.term) === u.root ? 1 : u.word.length / c.term.length;
});
for (var from in at) {
from = +from;
var full = (at[from] & needs) === needs, like = 0;
if (from < 0) { var tail = needs >> -from << -from; if (size === ask.size + from && !out.longer && tail && (at[from] & tail) === tail && ask.units.some(u => u.at === -from && u.dot)) like = 5; }
else if (full) like = from === 0 && size === ask.size && !out.longer ? 4 : from + ask.size === size && !out.longer ? 3 : from === 0 ? 2 : 1;
out.like = Math.max(out.like, like);
}
out.exact = out.like === 4 && out.capital && ask.capital;
if (held) out.share = Math.min(1, held / (plain + common)) * bits(which) / units.length;
return out;
}
function close(uses, units) {
var places = [], some = 0;
units.forEach((u, k) => {
var n = 0;
uses.forEach(use => { if (use[0] === u) spotsOf(use[1].places, use[2]).forEach(at => { if (n++ < 40) places.push([at, k]); }); });
if (n) some++;
});
places.sort((a, b) => a[0] - b[0]);
var pairs = 0, had = {};
places.forEach((one, i) => {
for (var j = i + 1; j < places.length && places[j][0] <= one[0] + 1; j++) if (places[j][0] === one[0] + 1 && places[j][1] === one[1] + 1 && !had[places[j][1]]) { had[places[j][1]] = 1; pairs++; }
});
var beside = pairs / (units.length - 1);
if (some < units.length) return some > 1 ? beside : 0;
var least = 1e9, held = units.map(() => 0), kinds = 0;
for (var i = 0, j = 0; j < places.length; j++) {
if (!held[places[j][1]]++) kinds++;
for (; kinds === units.length; i++) {
least = Math.min(least, places[j][0] - places[i][0]);
if (!--held[places[i][1]]) kinds--;
}
}
return Math.max(beside, 0.8 - least / (kind(units[0].word.charCodeAt(0)) === 5 ? 200 : 27));
}
async function find(ask, tag) {
var units = ask.units, last = units[units.length - 1], all = units.concat(ask.names), alone = all.length === 1;
var typing = last.last && last.need && wide(last.word), whole = false, ready;
var allowed = tag.length ? ix.raw.tags.map(one => {
for (var t = one; t; t = ix.raw.tags[t[2]]) if (tag.indexOf(t[0]) >= 0) return true;
return false;
}) : null;
function begun() { gather(last); return !last.sets.some(found => found.whole); }
if (typing && alone) {
if (ask.capital) { await fetchAll(filesFor(last)); whole = !begun(); }
if (!whole && (ready = await answer(last.word, allowed))) return { list: ready, units: units };
}
await fetchAll([].concat.apply([], all.map(u => filesFor(u, alone && !whole))));
if (typing && !alone && units.some(u => u.need && u !== last) && begun()) {
ask.needed &= ~(1 << units.length - 1);
last.need = 0;
last.guess = [];
}
all.forEach(gather);
await Promise.all(all.map(u => u.need && !u.sets.some(found => found.list.length) ? guess(u) : 0));
var ranked = ix.sets.map((set, i) => { all.forEach(u => { u.found = u.sets[i]; }); return rank(set, ask, allowed); }).filter(Boolean), most = 0, list = [];
ranked.forEach(one => { most = Math.max(most, one.most); });
ranked.forEach(one => { if (one.most === most) list = list.concat(one.list); });
list.sort((a, b) => b.score - a.score || a.page - b.page);
return { list: list, units: units.filter(u => u.need) };
}
async function answer(w, allowed) {
var pages = null;
await fetchAll(between(range('*' + w)));
scan('*', w, (t, it, i) => {
if (t !== w) return;
pages = [];
for (var made = numbers(it.places[i]), j = 0; j < made.length;) {
var one = { page: made[j] >> 3, docs: [] };
for (var n = made[j++] & 7; n--;) one.docs.push([ix.first[one.page] + made[j++], 1]);
if (!allowed || allowed[ix.tag[one.page]]) pages.push(one);
}
});
return allowed && pages && pages.length < 5 ? null : pages;
}
function unitOf(word, units) {
return units.findIndex(u => {
var w = u.word;
return word === w || ((u.last || w.length > 2) && word.startsWith(w)) || (word.startsWith(w.slice(0, 3)) && stem(word) === u.root) || (u.guess && u.guess.some(g => g[0] === word));
});
}
function marks(text, units) {
var out = [];
words(text, (from, to, word, level) => {
var k = level === 2 ? -1 : unitOf(word, units), w = k < 0 ? '' : units[k].word;
if (w) out.push([from, word.startsWith(w) ? Math.min(to, from + w.length) : to, k]);
});
return out.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
}
function paint(text, found, from, to) {
var out = '', at = from;
for (var i = 0; i < found.length; i++) {
var a = found[i][0], b = found[i][1];
if (a < at || b > to) continue;
while (i + 1 < found.length && found[i + 1][0] <= b + 1 && found[i + 1][1] <= to && (found[i + 1][0] <= b || /[._]/.test(text[b]))) b = Math.max(b, found[++i][1]);
out += escape(text.slice(at, a)) + '<mark>' + escape(text.slice(a, b)) + '</mark>';
at = b;
}
return out + escape(text.slice(at, to));
}
function excerpt(text, found) {
var size = 160, best = 0, start = 0;
for (var i = 0; i < found.length && i < 400; i++) {
var kinds = 0, n = 0;
for (var j = i; j < found.length && found[j][1] < found[i][0] + size - 30; j++) { kinds |= 1 << found[j][2]; n++; }
var value = bits(kinds) * 10 + Math.min(n, 5);
if (value > best) { best = value; start = found[i][0]; }
}
var from = Math.max(0, start - 30);
if (from) { var gap = text.indexOf(' ', from); from = gap >= 0 && gap < start ? gap + 1 : start; }
var to = Math.min(text.length, from + size);
if (to < text.length) { var stop = text.lastIndexOf(' ', to); if (stop > from + 60) to = stop; }
return (from ? '\u2026' : '') + paint(text, found, from, to) + (to < text.length ? '\u2026' : '');
}
function textFile(doc) { return lower(ix.texts, doc + 1) - 1; }
function textOf(doc) { var f = textFile(doc); return texts[f][doc - ix.texts[f]]; }
async function show(found, limit) {
var hits = [], list = found.list, units = found.units, ready = 0;
for (var i = 0; i < list.length && hits.length < limit; i++) {
if (i === ready) {
var wait = [];
for (var n = hits.length; ready < list.length && (n < limit || ready === i); ready++) {
var it = list[ready];
it.show = it.docs.filter(d => d[1] >= it.docs[0][1] * 0.25).slice(0, ready ? 3 : 5);
n += 1 + Math.min(ready ? 3 : 5, it.show.reduce((sum, d) => sum + (d.length > 3 ? d[3] : +(d[0] !== ix.first[it.page])), 0));
[[ix.first[it.page]]].concat(it.show).forEach(d => { var t = file(texts, textFile(d[0]), 't'); if (t.then) wait.push(t); });
}
if (wait.length) await Promise.all(wait);
}
var page = textOf(ix.first[list[i].page]), tag = ix.raw.tags[ix.tag[list[i].page]];
var add = (kind, html, head) => {
hits.push({ url: page[0] + (head ? '#' + encodeURIComponent(head[0] || head[1]) : ''), page: page[1], crumbs: page[2], heading: head ? head[1] : '', html: html, kind: kind, tag: tag ? tag[0] : '' });
};
add('page', paint(page[1], marks(page[1], units), 0, page[1].length));
for (var room = i ? 3 : 5, j = 0; j < list[i].show.length && room > 0 && hits.length < limit; j++) {
var doc = list[i].show[j][0], own = textOf(doc), head = doc === ix.first[list[i].page] ? null : own;
var named = head ? marks(head[1], units) : [], had = 0, more = 0;
if (named.length) {
add('heading', paint(head[1], named, 0, head[1].length), head);
named.forEach(m => { had |= 1 << m[2]; });
room--;
}
if (!room || hits.length >= limit) continue;
var text = own[own.length - 1].replace(/\s+/g, ' '), inside = marks(text, units);
inside.forEach(m => { more |= 1 << m[2]; });
if (inside.length && (!named.length || more & ~had)) { add('text', excerpt(text, inside), head); room--; }
}
}
return hits;
}
function warm(ms) {
var line = navigator.connection || {}, mine = ix, all = ix.raw.all, words = parts, shown = texts;
clearTimeout(pause);
if (asking || filling || ix.pieces >= all || line.saveData || /[23]g/.test(line.effectiveType)) return;
if (all > 2 && (line.type === 'cellular' || !window.matchMedia || !matchMedia('(hover: hover)').matches)) return;
pause = setTimeout(() => {
var at = Date.now();
filling = true;
get(folder + 'search/' + mine.raw.id + '/all' + mine.pieces + '.json', { priority: 'low' }).then(raw => {
raw.words.forEach((it, i) => { i += raw.from[0]; words[i] = words[i] || it; });
raw.texts.forEach((it, i) => { i += raw.from[1]; shown[i] = shown[i] || it; });
mine.pieces = Date.now() - at < 500 ? mine.pieces + 1 : all;
}).catch(() => { mine.pieces = all; }).then(() => { filling = false; warm(0); });
}, ms);
}
async function query(text, options, again) {
text = String(text || '').replace(/['\u2019](?:s|t|m|d|re|ve|ll)(?![a-z])/gi, ' ').replace(/[\s?!]+$/, '');
var ask = read(text), signal = options.signal;
if (!ask.units.length) return [];
await load();
try {
var found = await find(ask, [].concat(options.tag || []));
if (signal && signal.aborted) return [];
return await show(found, options.limit || 24);
} catch (e) {
if (again) throw e;
loading = null;
await load({ cache: 'reload' });
return query(text, options, true);
}
}
var api = {
tags: [],
load: () => load(),
query: async function (text, options) {
asking++;
try { return await query(text, options || {}); } finally { asking--; if (ix) warm(300); }
}
};
return api;
};
})();
window.bloodyKit.dialog = function (dialog) {
'use strict';
var doc = document;
function all(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
var input = dialog.querySelector('input[type="search"]'), list = dialog.querySelector('[role="listbox"]');
var busy = dialog.querySelector('.bd-search-busy'), notes = all('.bd-search-note', dialog), tags = all('.bd-search-tags input', dialog);
var engine = window.bloodySearch(dialog.dataset.index), at = -1, turn = 0, stop = null, slow = 0, owed = null, waiting = false, icons = {}, back, RECENT = 'bd-recent';
var FEW = 14, MANY = 40, most = FEW, more = false, end = new IntersectionObserver(function (seen) {
if (seen.some(function (s) { return s.isIntersecting; })) rest();
}, { root: list.parentNode });
function rest() { if (more && most === FEW) { most = MANY; run(true); } }
function part(name) { return dialog.querySelector('template[data-part="' + name + '"]').content; }
all('[data-icon]', part('icons')).forEach(function (el) { icons[el.dataset.icon] = el.innerHTML; });
function text(s) { return s.replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function recent() { try { var r = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(r) ? r : []; } catch (e) { return []; } }
function remember(q) {
q = q.trim();
if (q.length < 2) return;
var next = [q].concat(recent().filter(function (r) { return r.toLowerCase() !== q.toLowerCase(); })).slice(0, 5);
try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch (e) {}
}
function show(note, wait) {
busy.hidden = !wait;
notes.forEach(function (n) { n.hidden = n.dataset.note !== note; });
}
function row(o) {
return '<a class="bd-hit' + (o.part ? ' bd-hit-part' : '') + (o.text ? ' bd-hit-tall' : '') + '" role="option" aria-selected="false" tabindex="-1"' +
(o.url ? ' href="' + text(o.url) + '"' : ' data-query="' + o.name + '"') + '>' + icons[o.icon] +
'<span class="bd-hit-main"><span class="bd-hit-name">' + o.name + '</span>' + (o.text ? '<span class="bd-hit-text">' + o.text + '</span>' : '') + '</span>' +
(o.crumbs ? '<span class="bd-hit-crumbs">' + o.crumbs + '</span>' : '') + icons.return + '</a>';
}
function draw(hits) {
var pages = [], byUrl = {};
hits.forEach(function (hit) {
var url = hit.url.split('#')[0], page = byUrl[url];
if (!page) { page = byUrl[url] = { url: url, name: text(hit.page), title: text(hit.page), text: '', crumbs: hit.crumbs || [], parts: [], seen: {} }; pages.push(page); }
if (hit.kind === 'page') { page.name = hit.html; return; }
if (hit.url === url) { page.text = page.text || hit.html; return; }
var p = page.seen[hit.url];
if (!p) { p = page.seen[hit.url] = { url: hit.url, name: text(hit.heading || hit.page), text: '' }; page.parts.push(p); }
if (hit.kind === 'heading') p.name = hit.html; else p.text = p.text || hit.html;
});
list.innerHTML = pages.map(function (page) {
return '<div class="bd-search-group" role="group" aria-label="' + page.title + '">' +
row({ url: page.url, icon: 'file-text', name: page.name, text: page.text, crumbs: page.crumbs.map(text).join(' / ') }) +
page.parts.slice(0, 4).map(function (p) { return row({ url: p.url, icon: 'hash', name: p.name, text: p.text, part: true }); }).join('') + '</div>';
}).join('');
}
function start() {
list.textContent = '';
var before = recent();
if (before.length) {
var label = part('recent').cloneNode(true);
label.querySelector('button').addEventListener('click', function () { try { localStorage.removeItem(RECENT); } catch (e) {} input.focus(); run(); });
list.innerHTML = '<div class="bd-search-group" role="group">' + before.map(function (q) { return row({ icon: 'clock', name: text(q) }); }).join('') + '</div>';
list.firstChild.insertBefore(label, list.firstChild.firstChild);
}
var sections = part('sections').cloneNode(true);
all('a', sections).forEach(function (a) { a.tabIndex = -1; });
list.appendChild(sections);
show(options().length ? '' : 'start');
pick(before.length ? 0 : -1);
}
function options() { return all('.bd-hit', list); }
function pick(i, quiet) {
var items = options();
if (items[at]) items[at].setAttribute('aria-selected', 'false');
at = items.length && i >= 0 ? i % items.length : -1;
items.forEach(function (a, n) { a.id = 'bd-hit-' + n; });
if (at >= 0) { items[at].setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', 'bd-hit-' + at); } else input.removeAttribute('aria-activedescendant');
input.setAttribute('aria-expanded', String(items.length > 0));
if (at >= 0 && !quiet) items[at].scrollIntoView({ block: 'nearest' });
if (at === 0 && !quiet) list.parentNode.scrollTop = 0;
}
function run(again) {
var q = input.value.trim(), mine = ++turn, stay = again === true;
if (stop) stop.abort();
stop = window.AbortController ? new AbortController() : { abort: function () {} };
clearTimeout(slow);
end.disconnect();
if (!stay) { most = FEW; more = false; owed = null; }
waiting = !!q && !stay;
if (!q) { start(); return; }
if (!stay) slow = setTimeout(function () { list.textContent = ''; pick(-1); show('', true); }, 300);
var tag = tags.filter(function (t) { return t.checked; })[0];
engine.query(q, { tag: tag ? tag.value : '', limit: most, signal: stop.signal }).then(function (hits) {
if (mine !== turn) return;
clearTimeout(slow);
waiting = false;
draw(hits);
show(hits.length ? '' : 'empty');
pick(stay ? Math.max(0, at) : 0, stay);
more = most === FEW && hits.length === FEW;
if (owed && options()[0]) follow(options()[0], owed.away);
else if (more) end.observe(list.lastChild);
}).catch(function () { if (mine === turn && stay) more = false; else if (mine === turn) { clearTimeout(slow); waiting = false; list.textContent = ''; pick(-1); show('error'); } });
}
function follow(a, away) {
if (a.dataset.query) { input.value = a.dataset.query; input.focus(); run(); return; }
remember(input.value);
if (away) { window.open(a.href, '_blank', 'noopener'); return; }
dialog.close();
location.href = a.href;
}
function open(typed, enter, before) {
if (dialog.open) return;
engine.load().catch(function () {});
dialog.showModal();
if (typed) input.value = typed;
input.select();
if (typed) input.setSelectionRange(typed.length, typed.length);
run();
if (enter && waiting) owed = { away: false };
back = before;
}
dialog.addEventListener('close', function () { if (back && back.focus) back.focus({ preventScroll: true }); back = null; });
input.addEventListener('input', run);
tags.forEach(function (t) { t.addEventListener('change', run); });
dialog.querySelector('.bd-search-close').addEventListener('click', function () { dialog.close(); });
dialog.querySelector('[data-note="error"] button').addEventListener('click', function () { input.focus(); run(); });
dialog.addEventListener('click', function (e) {
if (e.target === dialog) { dialog.close(); return; }
var a = e.target.closest('.bd-hit');
if (!a) return;
if (a.href && (e.ctrlKey || e.metaKey || e.shiftKey)) { remember(input.value); return; }
e.preventDefault();
follow(a);
});
var seen = '';
list.addEventListener('pointermove', function (e) {
var place = e.clientX + ' ' + e.clientY, a = e.target.closest('.bd-hit');
if (place === seen || !a) return;
seen = place;
var i = options().indexOf(a);
if (i !== at) pick(i, true);
});
dialog.addEventListener('keydown', function (e) {
var items = options();
if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) { if (e.target.type === 'radio') input.focus(); e.preventDefault(); if (more && at === items.length - 1) rest(); else pick(at + 1); }
else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) { if (e.target.type === 'radio') input.focus(); e.preventDefault(); pick(at <= 0 ? items.length - 1 : at - 1); }
else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); pick(Math.max(0, Math.min(items.length - 1, at + (e.key === 'PageDown' ? 6 : -6)))); }
else if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); dialog.close(); }
else if (e.key === 'Enter' && e.target === input && !e.isComposing) {
e.preventDefault();
if (waiting) owed = { away: e.ctrlKey || e.metaKey }; else if (items[at]) follow(items[at], e.ctrlKey || e.metaKey);
}
});
window.addEventListener('pageshow', function (e) { if (e.persisted && dialog.open) dialog.close(); });
engine.load().catch(function () {});
return { open: open, dialog: dialog };
};
