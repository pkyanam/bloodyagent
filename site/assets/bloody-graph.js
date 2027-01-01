(function (kit) {
'use strict';
var doc = document, all = kit.all, each = kit.each, read = kit.read, make = kit.make, assets = kit.assets, calm = kit.calm, onTheme = kit.onTheme;
var word = kit.words({"graph_as":"Show the pages as","graph_drawing":"Graph","graph_list":"List","graph_link":"{1} link","graph_links":"{1} links","graph_shown":"{1} pages and {2} links between them. The list holds the same pages.","graph_none":"No page has an address that starts with {1}.","graph_error":"The list of pages could not be loaded. Reload the page to try again.","loading":"Loading"});
function whenNear(el, f) {
if (!window.IntersectionObserver) return f();
var seen = new IntersectionObserver(function (es) {
if (!es.some(function (e) { return e.isIntersecting; })) return;
seen.disconnect();
f();
}, { rootMargin: '400px' });
seen.observe(el);
}
function waiting(stage) {
var wait = stage.appendChild(make('div', 'bd-wait'));
wait.setAttribute('role', 'status');
wait.setAttribute('aria-label', word('loading'));
wait.innerHTML = '<i></i><i></i><i></i>';
return wait;
}
function pathOf(url) { return new URL(url, location.href).pathname.replace(/(\/index)?(\.html)?\/*$/, ''); }
function drawGraph(fig, stage, pages, ties) {
var canvas = make('canvas'), pen = canvas.getContext('2d'), list = make('div', 'bd-graph-list');
var width = 0, height = 0, heat = 1, frame = 0, hover = null, grab = null, from = null, moved = false, began = 0;
var view = { x: 0, y: 0, k: 1 }, shades = {}, shape = 1, spread = false, near = Number(fig.dataset.near) || 0, group = null, ul;
var nodes = [], links = [], folders = {}, tools = fig.querySelector('.bd-tools'), fold = tools.querySelector('.bd-tool');
var most = 'all' in fig.dataset ? Infinity : Math.max(20, Math.min(56, (stage.clientWidth || 640) * stage.clientHeight / 6500));
pages.forEach(function (n) { n.by = []; n.here = pathOf(n.url) === pathOf(location.href); });
ties.forEach(function (l) { l[0].by.push(l[1]); l[1].by.push(l[0]); });
var center = pages.filter(function (n) { return n.here; })[0];
if (near && center) {
var kept = new Set([center]), edge = [center];
for (var step = 0; step < near; step++) {
edge = edge.reduce(function (next, n) {
n.by.forEach(function (m) { if (!kept.has(m)) { kept.add(m); next.push(m); } });
return next;
}, []);
}
pages = pages.filter(function (n) { return kept.has(n); });
ties = ties.filter(function (l) { return kept.has(l[0]) && kept.has(l[1]); });
}
pages.forEach(function (n) {
n.count = n.by.length;
n.within = n.trail.map(function (title, i) {
var key = n.trail.slice(0, i + 1).join('\n');
var f = folders[key] || (folders[key] = { title: title, depth: i, pages: [], here: false });
f.pages.push(n);
f.here = f.here || n.here;
return f;
});
});
function standIn(n) { return n.within.filter(function (f) { return !f.open && f.pages.length > 2; })[0] || n; }
function inSight() { return Array.from(new Set(pages.map(standIn))); }
function begin() {
Object.keys(folders).forEach(function (key) { folders[key].open = pages.length <= most || folders[key].here; });
for (var tried = new Set(), next = true; next;) {
next = inSight().filter(function (n) { return n.pages && !tried.has(n); }).sort(function (a, b) {
return a.depth - b.depth || a.pages.length - b.pages.length;
})[0];
if (!next) return;
tried.add(next);
next.open = true;
next.open = inSight().length <= most;
}
}
function arrange() {
var before = new Set(nodes);
pages.forEach(function (n) { n.was = n.now; n.now = standIn(n); });
nodes = inSight();
links = [];
nodes.forEach(function (n) { n.by = []; n.ox = n.sx; n.oy = n.sy; });
ties.forEach(function (l) {
var a = l[0].now, b = l[1].now;
if (a === b || a.by.indexOf(b) >= 0) return;
a.by.push(b); b.by.push(a); links.push([a, b]);
});
var small = Math.max(0.5, Math.min(1, Math.sqrt(100 / nodes.length)));
nodes.filter(function (n) { return !before.has(n); }).forEach(function (n, i) {
var held = (n.pages || [n]).map(function (p) { return p.was; }).filter(Boolean);
var mean = function (key) { return held.reduce(function (sum, h) { return sum + h[key]; }, 0) / (held.length || 1); };
var r = 14 * Math.sqrt(i + 0.5), a = i * 2.39996;
n.x = mean('x') + r * Math.cos(a); n.y = mean('y') + r * Math.sin(a);
n.ox = mean('sx'); n.oy = mean('sy');
});
nodes.forEach(function (n) {
n.vx = n.vy = 0;
n.cells = n.pages ? (n.pages.length > 30 ? 4 : 3) : 0;
n.size = n.cells ? n.cells * 5 - 1 : Math.round((5 + 2 * Math.min(4, Math.round(Math.sqrt(n.by.length)))) * small);
});
heat = 1;
for (var i = 0; i < (nodes.length > 400 ? 80 : 260); i++) move();
heat = 0;
spread = false;
}
function turn(f) {
if (f) f.open = true; else begin();
fold.hidden = !f;
hover = null;
canvas.style.cursor = '';
arrange();
fit();
began = calm.matches ? 0 : performance.now();
again();
}
function move() {
var i, j, a, b, dx, dy, d, f;
for (i = 0; i < nodes.length; i++) {
a = nodes[i];
for (j = i + 1; j < nodes.length; j++) {
b = nodes[j];
dx = b.x - a.x || 0.1; dy = b.y - a.y || 0.1; d = dx * dx + dy * dy;
if (d > 90000) continue;
f = heat * 420 * (a.cells ? 2 : 1) * (b.cells ? 2 : 1) / Math.max(d, 60);
a.vx -= dx * f / 10; a.vy -= dy * f / 10; b.vx += dx * f / 10; b.vy += dy * f / 10;
}
f = heat * (a.by.length ? 0.0155 : 0.03);
a.vx -= a.x * f / shape; a.vy -= a.y * f * shape;
}
links.forEach(function (l) {
a = l[0]; b = l[1];
dx = b.x - a.x; dy = b.y - a.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
f = (d - 64) / d * 0.35 * heat;
var share = a.by.length / (a.by.length + b.by.length);
a.vx += dx * f * (1 - share); a.vy += dy * f * (1 - share); b.vx -= dx * f * share; b.vy -= dy * f * share;
});
nodes.forEach(function (n) {
if (n === grab) { n.vx = n.vy = 0; return; }
n.x += n.vx *= 0.6; n.y += n.vy *= 0.6;
});
heat *= 0.978;
}
function fit() {
var box = nodes.reduce(function (b, n) {
return [Math.min(b[0], n.x), Math.min(b[1], n.y), Math.max(b[2], n.x), Math.max(b[3], n.y)];
}, [Infinity, Infinity, -Infinity, -Infinity]);
var across = (width - 104) / Math.max(1, box[2] - box[0]), down = (height - 72) / Math.max(1, box[3] - box[1]);
if (!spread) {
spread = true;
var by = Math.max(0.6, Math.min(1.7, down / across));
nodes.forEach(function (n) { if (by > 1) n.y *= by; else n.x /= by; });
return fit();
}
view.k = Math.min(1.6, across, down);
view.x = width / 2 - (box[0] + box[2]) / 2 * view.k;
view.y = height / 2 - (box[1] + box[3]) / 2 * view.k - 6;
}
function paint() {
frame = 0;
if (heat > 0.02) { move(); again(); }
var part = began ? Math.min(1, (performance.now() - began) / 360) : 1, eased = 1 - Math.pow(1 - part, 3);
if (part < 1) again(); else began = 0;
nodes.forEach(function (n) {
n.sx = n.x * view.k + view.x; n.sy = n.y * view.k + view.y;
if (part < 1) { n.sx = n.ox + (n.sx - n.ox) * eased; n.sy = n.oy + (n.sy - n.oy) * eased; }
});
var ink = function (name) { return shades[name]; };
var dpr = window.devicePixelRatio || 1, taken = [];
var close = function (n) { return !hover || n === hover || hover.by.indexOf(n) >= 0; };
pen.setTransform(dpr, 0, 0, dpr, 0, 0);
pen.clearRect(0, 0, width, height);
pen.lineWidth = 1;
links.forEach(function (l) {
var lit = hover && (l[0] === hover || l[1] === hover);
pen.strokeStyle = ink(lit ? 'muted' : 'line-strong');
pen.globalAlpha = hover && !lit ? 0.4 : 1;
pen.beginPath();
pen.moveTo(l[0].sx, l[0].sy);
pen.lineTo(l[1].sx, l[1].sy);
pen.stroke();
});
nodes.forEach(function (n) {
var r = n.size / 2, x = n.sx, y = n.sy, shade = ink(n.here || n === hover ? 'ink' : 'muted');
var disc = function (radius) { pen.beginPath(); pen.arc(x, y, radius, 0, 2 * Math.PI); };
pen.globalAlpha = close(n) ? 1 : 0.3;
var ring = n.cells ? r : n.here ? r + 3.5 : 0;
if (ring) {
pen.fillStyle = ink('inset');
pen.strokeStyle = shade;
pen.lineWidth = 1.5;
disc(ring);
pen.fill();
pen.stroke();
}
pen.fillStyle = shade;
disc(n.cells ? r - 4 : r);
pen.fill();
r = Math.max(r, ring) + 2;
taken.push([x - r, y - r, x + r, y + r]);
});
pen.font = '500 12px ' + getComputedStyle(fig).fontFamily;
pen.textAlign = 'center';
pen.lineJoin = 'round';
nodes.slice().sort(function (a, b) {
var rank = function (n) { return (n === hover ? 1e4 : 0) + (n.here ? 1e3 : 0) + (hover && close(n) ? 500 : 0) + (n.pages ? 200 : 0) + n.by.length; };
return rank(b) - rank(a);
}).forEach(function (n) {
if (!close(n)) return;
var name = n.pages ? n.title + ' (' + n.pages.length + ')' : n.title, w = pen.measureText(name).width;
var x = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, n.sx)), y, box;
var far = n.size / 2 + (n.here ? 4 : 0), free = [n.sy + far + 14, n.sy - far - 6].some(function (line) {
y = line;
box = [x - w / 2 - 3, y - 11, x + w / 2 + 3, y + 4];
return y > 12 && y < height - 4 && !taken.some(function (t) { return box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]; });
});
if (!free && n !== hover && !n.here) return;
taken.push(box);
pen.globalAlpha = 1;
pen.strokeStyle = ink('inset');
pen.lineWidth = 5;
pen.strokeText(name, x, y);
pen.fillStyle = ink(n === hover || n.here ? 'ink' : 'muted');
pen.fillText(name, x, y);
});
pen.globalAlpha = 1;
}
function mix() {
['ink', 'muted', 'line-strong', 'inset'].forEach(function (name) {
stage.style.color = 'var(--bd-' + name + ')';
shades[name] = getComputedStyle(stage).color;
});
stage.style.color = '';
}
function again() { if (!frame) frame = requestAnimationFrame(paint); }
function paper(on) { stage.style.colorScheme = on ? 'light' : ''; mix(); paint(); }
addEventListener('beforeprint', function () { paper(true); });
addEventListener('afterprint', function () { paper(false); });
function resize() {
if (!stage.clientWidth || (stage.clientWidth === width && stage.clientHeight === height)) return;
width = stage.clientWidth; height = stage.clientHeight;
canvas.width = width * (window.devicePixelRatio || 1); canvas.height = height * (window.devicePixelRatio || 1);
fit();
paint();
}
function at(e) {
var box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, best = null, least = e.pointerType === 'mouse' ? 14 : 24;
nodes.forEach(function (n) {
var d = Math.hypot(n.sx - x, n.sy - y);
if (d < least) { least = d; best = n; }
});
return best;
}
function point(n) {
if (hover === n) return;
hover = n;
canvas.style.cursor = n ? 'pointer' : '';
again();
}
canvas.addEventListener('touchstart', function (e) { if (at({ clientX: e.touches[0].clientX, clientY: e.touches[0].clientY })) e.preventDefault(); }, { passive: false });
canvas.addEventListener('pointerdown', function (e) {
grab = at(e);
from = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, known: hover === grab || e.pointerType === 'mouse' };
moved = false;
canvas.setPointerCapture(e.pointerId);
point(grab);
});
canvas.addEventListener('pointermove', function (e) {
if (!from) return point(at(e));
if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) moved = true;
if (!moved) return;
if (grab) {
var box = canvas.getBoundingClientRect();
grab.x = (e.clientX - box.left - view.x) / view.k; grab.y = (e.clientY - box.top - view.y) / view.k;
heat = Math.max(heat, 0.35);
} else {
view.x = from.vx + e.clientX - from.x; view.y = from.vy + e.clientY - from.y;
canvas.style.cursor = 'grabbing';
}
again();
});
canvas.addEventListener('pointerup', function (e) {
var on = moved ? null : grab, known = from && from.known;
if (!grab) canvas.style.cursor = '';
grab = from = null;
if (on && on.pages) turn(on); else if (on && known) location.href = on.url;
});
canvas.addEventListener('pointercancel', function () { grab = from = null; });
canvas.addEventListener('pointerleave', function (e) { if (!from && e.pointerType === 'mouse') point(null); });
canvas.addEventListener('wheel', function (e) {
if (!e.ctrlKey && !e.metaKey) return;
e.preventDefault();
var box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
var k = Math.max(0.3, Math.min(4, view.k * Math.exp(-e.deltaY / 200)));
view.x = x - (x - view.x) * k / view.k; view.y = y - (y - view.y) * k / view.k; view.k = k;
again();
}, { passive: false });
pages.forEach(function (n) {
var place = n.trail.join(' / ');
if (!ul || place !== group) {
group = place;
if (group) list.appendChild(make('p', '', group));
ul = list.appendChild(make('ul'));
}
var a = ul.appendChild(make('li')).appendChild(make('a', '', n.title));
a.href = n.url;
if (n.here) a.setAttribute('aria-current', 'page');
a.appendChild(make('span', '', word(n.count === 1 ? 'graph_link' : 'graph_links', n.count)));
});
list.hidden = true;
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', word('graph_shown', pages.length, ties.length));
var modes = tools.appendChild(make('span', 'bd-segments'));
modes.setAttribute('role', 'group');
modes.setAttribute('aria-label', word('graph_as'));
[word('graph_drawing'), word('graph_list')].forEach(function (name, i) {
var b = modes.appendChild(make('button', '', name));
b.setAttribute('aria-pressed', String(i === 0));
b.addEventListener('click', function () {
list.hidden = i === 0; canvas.hidden = i === 1;
all('button', modes).forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
});
});
fold.addEventListener('click', function () { turn(null); });
stage.appendChild(canvas);
stage.appendChild(list);
if (stage.clientWidth) shape = Math.max(0.5, Math.min(2, stage.clientWidth / stage.clientHeight));
begin();
arrange();
if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
mix();
onTheme(function () { mix(); again(); });
resize();
}
each('.bd-graph', function (fig) {
var stage = fig.querySelector('.bd-graph-stage'), wait = waiting(stage);
whenNear(fig, function () {
fetch(assets + 'graph.json').then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (data) {
var under = fig.dataset.under, seen = {};
var nodes = data.nodes.map(function (n) { return under && (pathOf(n.url) + '/').indexOf(pathOf(under) + '/') ? null : { url: n.url, title: n.title, trail: n.trail || [] }; });
var links = data.links.filter(function (l) {
var key = Math.min(l[0], l[1]) + '-' + Math.max(l[0], l[1]), fresh = !seen[key] && l[0] !== l[1] && nodes[l[0]] && nodes[l[1]];
seen[key] = true;
return fresh;
}).map(function (l) { return [nodes[l[0]], nodes[l[1]]]; });
wait.remove();
nodes = nodes.filter(Boolean);
if (nodes.length) return drawGraph(fig, stage, nodes, links);
stage.style.height = 'auto';
stage.appendChild(make('div', 'bd-graph-note', word('graph_none', under)));
}).catch(function () {
wait.remove();
stage.style.height = 'auto';
stage.appendChild(make('div', 'bd-graph-note', word('graph_error')));
});
});
});
})(window.bloodyKit);
