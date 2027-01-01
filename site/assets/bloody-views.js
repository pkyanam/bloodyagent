(function (kit) {
'use strict';
var doc = document, all = kit.all, each = kit.each, make = kit.make, assets = kit.assets, pageTheme = kit.pageTheme, onTheme = kit.onTheme, idOf = kit.idOf;
var word = kit.words({"view_height":"Height of the example","view_drag":"Drag to change the height","loading":"Loading"});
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
if (assets) each('.bd-ui[data-view]', function (fig) {
var stage = fig.querySelector('.bd-ui-stage'), source = fig.querySelector('.bd-ui-source');
var held = fig.dataset.theme, shown = held || pageTheme(), first = stage.style.height, frame, late;
var wait = waiting(stage), tool = {};
all('.bd-tool', fig).forEach(function (b) { tool[b.dataset.do] = b; });
function ready() { clearTimeout(late); wait.hidden = true; fig.classList.add('bd-ui-ready'); }
function tell() {
if (tool.theme) tool.theme.dataset.shown = shown;
if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: 'bd-theme', theme: shown }, '*');
}
function start() {
clearTimeout(late);
if (frame) frame.remove();
wait.hidden = false;
fig.classList.remove('bd-ui-ready');
frame = make('iframe');
frame.title = fig.querySelector('.bd-bar-title').textContent;
frame.src = assets + 'ui/' + encodeURIComponent(fig.dataset.view) + '/?theme=' + shown + (held ? '&held' : '');
frame.addEventListener('load', function () { late = setTimeout(ready, 4000); });
stage.appendChild(frame);
tell();
}
window.addEventListener('message', function (e) {
if (!frame || e.source !== frame.contentWindow || !e.data || e.data.type !== 'bd-view') return;
if (tool.theme) tool.theme.hidden = !e.data.follows;
tell();
ready();
});
if (tool.reload) tool.reload.addEventListener('click', start);
if (tool.theme) {
tool.theme.addEventListener('click', function () { shown = shown === 'light' ? 'dark' : 'light'; tell(); });
onTheme(function () { shown = pageTheme(); tell(); });
}
if (tool.source && source) {
tool.source.setAttribute('aria-controls', idOf(source, 'source'));
tool.source.setAttribute('aria-expanded', String(!source.classList.contains('bd-ui-source-closed')));
tool.source.addEventListener('click', function () {
tool.source.setAttribute('aria-expanded', String(!source.classList.toggle('bd-ui-source-closed')));
});
}
var grip = make('div', 'bd-ui-grip'), base = 0;
var size = function (px) {
px = Math.max(40, Math.min(2000, Math.round(px)));
stage.style.height = px + 'px';
grip.setAttribute('aria-valuenow', String(px));
};
grip.tabIndex = 0;
grip.title = word('view_drag');
[['role', 'separator'], ['aria-orientation', 'horizontal'], ['aria-label', word('view_height')], ['aria-valuemin', '40'], ['aria-valuemax', '2000']]
.forEach(function (a) { grip.setAttribute(a[0], a[1]); });
grip.addEventListener('pointerdown', function (e) {
e.preventDefault();
grip.setPointerCapture(e.pointerId);
base = stage.offsetHeight - e.clientY;
fig.classList.add('bd-ui-dragging');
});
grip.addEventListener('pointermove', function (e) { if (fig.classList.contains('bd-ui-dragging')) size(base + e.clientY); });
['pointerup', 'pointercancel'].forEach(function (kind) { grip.addEventListener(kind, function () { fig.classList.remove('bd-ui-dragging'); }); });
grip.addEventListener('dblclick', function () { size(parseFloat(first)); });
grip.addEventListener('keydown', function (e) {
var by = { ArrowDown: 16, ArrowUp: -16 }[e.key];
if (by) { e.preventDefault(); size(stage.offsetHeight + by); }
});
size(parseFloat(first));
stage.after(grip);
fig.classList.add('bd-ui-live');
whenNear(fig, start);
});
})(window.bloodyKit);
