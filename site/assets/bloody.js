window.bloodyMore={"style":"/assets/bloody-whole.css?v=1aa1336c66bf8723","parts":[["/assets/bloody-components.js?v=30866994aa40b494",".bd-tabs,.bd-details,.bd-field,.bd-banner,kbd[data-mod],.bd-term,.bd-compare-slider,.bd-github"],["/assets/bloody-pictures.js?v=a3ba078c52f8b7a1","img"],["/assets/bloody-graph.js?v=9aef738cc112121a",".bd-graph"],["/assets/bloody-views.js?v=deb447055d246a33",".bd-ui"],["/assets/bloody-search.js?v=b54b06c92ce1facc",""]]};
window.bloodyKit = window.bloodyKit || (function () {
'use strict';
var doc = document, root = doc.documentElement, kit = {};
function all(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
kit.all = all;
var kinds = [];
kit.each = function (sel, f) { kinds.push([sel, f]); all(sel).forEach(f); };
var more = window.bloodyMore || { parts: [] }, texts = {};
doc.addEventListener('bd-arrive', function (e) {
kinds.forEach(function (one) { all(one[0], e.target).forEach(one[1]); });
var whole = e.target.querySelector('[data-bd-whole]');
more.parts = more.parts.filter(function (part) {
if (doc.querySelector('script[src="' + part[0] + '"]')) return false;
if (!part[1] || !whole && !e.target.querySelector(part[1])) return true;
doc.body.appendChild(doc.createElement('script')).src = part[0];
});
if (more.style && whole) restyle(sheet());
else if (more.style && e.detail !== 'page') dress(e.target);
});
function sheet() { return doc.querySelector('link[rel="stylesheet"][href*="/bloody.css"]'); }
function restyle(link) {
if (!link) return;
var next = link.cloneNode();
next.removeAttribute('id');
next.media = 'all';
next.href = more.style;
more.style = '';
link.after(next);
}
function text(url) { return texts[url] || (texts[url] = fetch(url).then(function (r) { return r.text(); })); }
function dress(el) {
var link = sheet(), names = [];
if (!link) return;
all('[class]', el).forEach(function (one) {
one.classList.forEach(function (name) { if (/^(bd|tk)-/.test(name) && names.indexOf(name) < 0) names.push(name); });
});
function only(there) {
return function (css) { names = names.filter(function (name) { return new RegExp('\\.' + name + '(?![\\w-])').test(css) === there; }); };
}
text(link.href).then(only(false)).then(function () { return names.length && text(more.style).then(only(true)); }).then(function () {
if (!names.length || !more.style) return;
console.warn('Bloody: a script added ' + names.join(', ') + ', which no page of this site has, so its stylesheet had left out the rules. They follow now. Set whole_assets of the site, or put data-bd-whole on an element of this page, to have them from the start.');
restyle(link);
}).catch(function () {});
}
kit.read = function (key, area) { try { return (area || localStorage).getItem(key); } catch (e) { return null; } };
kit.keep = function (key, value, area) { try { (area || localStorage).setItem(key, value); } catch (e) {} };
kit.make = function (tag, cls, words) {
var el = doc.createElement(tag);
if (cls) el.className = cls;
if (words) el.textContent = words;
if (tag === 'button') el.type = 'button';
return el;
};
kit.glyph = function (shape) {
return '<svg class="bd-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shape + '</svg>';
};
var self = doc.querySelector('script[src*="bloody.js"]');
kit.assets = self ? self.src.replace(/bloody\.js.*$/, '') : '';
kit.pageTheme = function () { return root.dataset.theme === 'light' ? 'light' : 'dark'; };
kit.onTheme = function (f) { new MutationObserver(f).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); };
kit.calm = matchMedia('(prefers-reduced-motion: reduce)');
var own = doc.getElementById('bd-words');
try { own = own ? JSON.parse(own.textContent) : {}; } catch (e) { own = {}; }
kit.words = function (usual) {
return function (name, first, second) {
return (own[name] || usual[name]).replace(/\{([12])\}/g, function (_, n) { return n === '1' ? first : second; });
};
};
var serial = 0;
kit.idOf = function (el, kind) { if (!el.id) el.id = 'bd-' + kind + '-' + (++serial); return el.id; };
kit.tab = 'bd-' + 'tab';
kit.reveal = function () {
var target;
try { target = doc.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
if (!target) return;
var moved = false;
for (var el = target; el && el !== doc.body; el = el.parentElement) {
if (el.tagName === 'DETAILS' && !el.open) { el.open = true; moved = true; }
if (kit.openTab && el.classList.contains(kit.tab) && !el.classList.contains('bd-on')) { kit.openTab(el); moved = true; }
}
if (target.classList.contains(kit.tab)) { target = target.parentElement; moved = true; }
if (moved) target.scrollIntoView();
};
window.addEventListener('hashchange', kit.reveal);
doc.addEventListener('click', function (e) {
var a = e.target.closest && e.target.closest('a[href]');
if (a && a.hash && a.href === location.href) setTimeout(kit.reveal);
});
kit.reveal();
return kit;
})();
(function () {
var doc = document, first = doc.getElementById('bd-first'), sheet = doc.getElementById('bd-css'), watch, done;
if (!first || !sheet) return;
function settle() {
sheet.media = 'all';
doc.querySelectorAll('link[href="' + first.dataset.css + '"]').forEach(function (link) { if (link !== sheet) link.remove(); });
first.remove();
}
function look(nodes) {
if (done || !Array.prototype.some.call(nodes, function (one) { return one.nodeName === 'STYLE' || one.rel === 'stylesheet'; })) return;
done = true;
watch.disconnect();
if (sheet.sheet) settle(); else sheet.addEventListener('load', settle);
}
watch = new MutationObserver(function (all) { all.forEach(function (one) { look(one.addedNodes); }); });
watch.observe(doc.head, { childList: true });
doc.addEventListener('bd-arrive', function (e) { look(e.target.querySelectorAll('style, link')); });
})();
(function () {
'use strict';
var doc = document, root = doc.documentElement;
function all(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
var kinds = [];
function each(sel, f) { kinds.push([sel, f]); all(sel).forEach(f); }
doc.addEventListener('bd-arrive', function (e) { kinds.forEach(function (one) { all(one[0], e.target).forEach(one[1]); }); });
function save(store, key, value) { try { window[store].setItem(key, value); } catch (e) {} }
function typing(e) { var t = e.target; return t.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') && !/^(radio|checkbox|button)$/.test(t.type)); }
requestAnimationFrame(function () { requestAnimationFrame(function () { root.dataset.ready = ''; }); });
function idle(f) { if (window.requestIdleCallback) requestIdleCallback(f); else setTimeout(f, 300); }
var turn = 0;
function later() {
var mine = ++turn;
if (!('late' in root.dataset)) return;
var late = all('.bd-prose > :nth-child(n + 9)'), next = 0;
root.bdLate = true;
var some = function () {
if (mine === turn) for (var began = performance.now(); next < late.length && performance.now() - began < 10; next++) {
late[next].style.contentVisibility = 'visible';
late[next].offsetHeight;
}
if (mine === turn && next < late.length && 'late' in root.dataset) return requestAnimationFrame(some);
if (mine === turn) delete root.dataset.late;
late.forEach(function (el) { el.style.contentVisibility = ''; if (!el.getAttribute('style')) el.removeAttribute('style'); });
};
requestAnimationFrame(some);
}
later();
doc.addEventListener('bd-page', function () { setTimeout(later, 100); });
function whole() { delete root.dataset.late; }
addEventListener('click', whole, true);
addEventListener('beforeprint', whole);
var system = matchMedia('(prefers-color-scheme: dark)');
var switches = all('.bd-theme input');
all('.bd-theme').forEach(function (one, i) { all('input', one).forEach(function (input) { input.name = 'bd-theme-' + i; }); });
function applyTheme(choice) {
root.dataset.themeChoice = choice;
root.dataset.theme = choice === 'system' ? (system.matches ? 'dark' : 'light') : choice;
switches.forEach(function (input) { input.checked = input.value === (input.closest('.bd-theme-two') ? root.dataset.theme : choice); });
var tint = doc.querySelector('meta[name="theme-color"]');
if (!tint) { tint = doc.createElement('meta'); tint.name = 'theme-color'; doc.head.appendChild(tint); }
tint.content = getComputedStyle(doc.body).backgroundColor;
}
switches.forEach(function (input) {
input.addEventListener('change', function () { save('localStorage', 'bd-theme', input.value); applyTheme(input.value); });
});
system.addEventListener('change', function () { if (root.dataset.themeChoice === 'system') applyTheme('system'); });
window.addEventListener('storage', function (e) { if (e.key === 'bd-theme') applyTheme(e.newValue || 'system'); });
applyTheme(root.dataset.themeChoice || 'system');
function closeMenus(but) { all('details.bd-menu[open]').forEach(function (m) { if (m !== but) m.open = false; }); }
each('details.bd-menu', function (menu) {
menu.addEventListener('toggle', function () { if (menu.open) closeMenus(menu); });
menu.addEventListener('focusout', function (e) { if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false; });
menu.addEventListener('click', function (e) { if (e.target.closest('.bd-sheet a')) menu.open = false; });
menu.addEventListener('keydown', function (e) {
var down = e.key === 'ArrowDown', up = e.key === 'ArrowUp';
if (e.key === 'Escape' && menu.open) { e.stopPropagation(); menu.open = false; menu.querySelector('summary').focus(); }
else if (down || up || e.key === 'Home' || e.key === 'End') {
e.preventDefault();
menu.open = true;
var items = all('.bd-sheet a, .bd-sheet button, .bd-sheet summary', menu).filter(function (it) { return it.getClientRects().length; }), at = items.indexOf(doc.activeElement);
var to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : at < 0 ? (down ? 0 : items.length - 1) : (at + (down ? 1 : -1) + items.length) % items.length;
if (items[to]) items[to].focus();
}
});
});
doc.addEventListener('pointerdown', function (e) { var m = e.target.closest && e.target.closest('details.bd-menu'); closeMenus(m); });
var sidebar = doc.getElementById('bd-sidebar');
var opener = doc.querySelector('.bd-drawer-open'), tree = doc.querySelector('.bd-side-scroll');
var narrow = matchMedia('(max-width: 879.98px)');
if (sidebar && opener) {
var drawer = function (open) {
if (open === ('drawer' in root.dataset)) return;
if (open) root.dataset.drawer = ''; else delete root.dataset.drawer;
all('.bd-topbar, .bd-dock, .bd-header, .bd-news, .bd-panel, .bd-route, .bd-footer, .bd-skip').forEach(function (el) { el.inert = open; });
opener.setAttribute('aria-expanded', String(open));
if (open) { if (tree) tree.bdPlace(); sidebar.setAttribute('role', 'dialog'); sidebar.setAttribute('aria-modal', 'true'); sidebar.querySelector('.bd-drawer-close').focus({ preventScroll: true }); }
else { sidebar.removeAttribute('role'); sidebar.removeAttribute('aria-modal'); if (opener.getClientRects().length) opener.focus({ preventScroll: true }); }
};
opener.setAttribute('role', 'button');
opener.setAttribute('aria-expanded', 'false');
opener.setAttribute('aria-controls', 'bd-sidebar');
sidebar.querySelector('.bd-drawer-close').setAttribute('role', 'button');
var press = function (open) { return function (e) { if (getComputedStyle(sidebar).position !== 'fixed') return; e.preventDefault(); drawer(open); }; };
opener.addEventListener('click', press(true));
sidebar.querySelector('.bd-drawer-close').addEventListener('click', press(false));
[opener, sidebar.querySelector('.bd-drawer-close')].forEach(function (b) {
b.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); b.click(); } });
});
doc.addEventListener('click', function (e) { if ('drawer' in root.dataset && !sidebar.contains(e.target) && !opener.contains(e.target)) drawer(false); });
doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') drawer(false); });
narrow.addEventListener('change', function () { drawer(false); });
window.addEventListener('pageshow', function (e) { if (e.persisted) drawer(false); });
doc.addEventListener('bd-page', function () { drawer(false); });
sidebar.addEventListener('keydown', function (e) {
if (e.key !== 'Tab' || !('drawer' in root.dataset)) return;
var stops = all('a[href], button, summary, input', sidebar).filter(function (el) { return el.getClientRects().length && !(el.type === 'radio' && !el.checked); });
var first = stops[0], last = stops[stops.length - 1];
if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
});
}
var toggle, dock = doc.querySelector('.bd-dock');
function setSidebar(open) {
if (!open && sidebar && sidebar.contains(doc.activeElement)) toggle.focus({ preventScroll: true });
slide(function () { if (open) delete root.dataset.sidebar; else root.dataset.sidebar = 'closed'; });
save('localStorage', 'bd-sidebar', open ? 'open' : 'closed');
toggle.setAttribute('aria-expanded', String(open));
}
var shell, panel, article;
function places() { shell = doc.querySelector('.bd-shell'); panel = doc.querySelector('.bd-panel'); article = doc.querySelector('.bd-article'); }
places();
doc.addEventListener('bd-page', places);
var calm = matchMedia('(prefers-reduced-motion: reduce)'), moves = [], edge = null;
function slide(change) {
var moving = sidebar && shell && panel && panel.animate && !calm.matches;
var rtl = getComputedStyle(root).direction === 'rtl', floating = root.dataset.layout === 'floating';
var parts = moving ? pieces(all('.bd-strip > *, .bd-page > *, .bd-panel > :not(.bd-strip, .bd-page)')) : [];
function start(el) { var r = el.getBoundingClientRect(); return r.width ? (rtl ? r.right : r.left) : null; }
function left() { return panel ? start(panel) : 0; }
var closed = root.dataset.sidebar === 'closed', peeking = closed && moving && !edge && getComputedStyle(sidebar).visibility === 'visible';
var share = edge ? edge.from + (edge.to - edge.from) * (edge.move.effect.getComputedTiming().progress || 0) : closed ? 1 : 0;
var was = parts.map(start), text = article ? start(article) : 0, side = left(), line = mark(), top = line && line.getBoundingClientRect().top;
moves.forEach(function (one) { one.onfinish = null; one.cancel(); });
moves = [];
edge = null;
root.dataset.sliding = '';
change();
var is = parts.map(start), way = (rtl ? 1 : -1) * (floating ? sidebar && sidebar.offsetWidth + 32 : Math.abs(left() - side));
if (line && window.scrollY > 0) window.scrollBy({ top: line.getBoundingClientRect().top - top, behavior: 'instant' });
if (!moving) return delete root.dataset.sliding;
if (line) top -= line.getBoundingClientRect().top;
if (article) text -= start(article);
var to = root.dataset.sidebar === 'closed' ? 1 : 0;
var how = { duration: Math.max(110, 220 * Math.abs(to - share)), easing: 'cubic-bezier(0.3, 0, 0.1, 1)' };
function move(el, from, end, pseudo, down) {
var one = el.animate([{ transform: 'translate(' + from + 'px, ' + (down || 0) + 'px)' }, { transform: 'translate(' + end + 'px, 0)' }], pseudo ? { duration: how.duration, easing: how.easing, pseudoElement: pseudo } : how);
moves.push(one);
return one;
}
edge = { from: share, to: to, move: move(sidebar, peeking ? 0 : way * share, way * to) };
if (!floating) move(shell, way * (share - to), 0, '::before');
parts.forEach(function (el, i) {
if (is[i] === null) return;
if (was[i] === null) moves.push(el.animate([{ opacity: 0, transform: 'translateX(' + (el.matches('.bd-toc') ? text : 0) + 'px)' }, { opacity: 1, transform: 'none' }], how));
else {
var down = line && article.contains(el) ? top : 0;
if (Math.abs(was[i] - is[i]) > 0.5 || Math.abs(down) > 0.5) move(el, was[i] - is[i], 0, '', down);
}
});
edge.move.onfinish = function () {
moves = [];
edge = null;
sidebar.style.transition = 'none';
delete root.dataset.sliding;
getComputedStyle(sidebar).visibility;
sidebar.style.transition = '';
};
}
function pieces(list) {
var out = [];
list.forEach(function (el) {
var box = el.getBoundingClientRect(), height = window.innerHeight;
if (box.bottom < -height / 2 || box.top > height * 2) return;
if (box.height > height * 2 && el.children.length && el.matches('.bd-article, .bd-prose, section')) out = out.concat(pieces(all(':scope > *', el)));
else out.push(el);
});
return out;
}
function mark() {
if (!article) return null;
var bar = doc.querySelector('.bd-strip'), line = bar ? bar.getBoundingClientRect().bottom : 0, el = article;
for (;;) {
var next = null, box;
for (var i = 0; i < el.children.length && !next; i++) {
box = el.children[i].getBoundingClientRect();
if (box.height && box.bottom > line) next = el.children[i];
}
if (!next) return el;
el = next;
if (box.top >= line) return el;
}
}
each('.bd-side-toggle', function (button) {
toggle = button;
toggle.setAttribute('aria-expanded', String(root.dataset.sidebar !== 'closed'));
toggle.addEventListener('click', function () { setSidebar(root.dataset.sidebar === 'closed'); });
});
if (toggle || dock) {
doc.addEventListener('keydown', function (e) {
if (e.key.toLowerCase() === 'b' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !typing(e) && (dock || !narrow.matches)) {
e.preventDefault();
if (dock) drawer(!('drawer' in root.dataset)); else setSidebar(root.dataset.sidebar === 'closed');
}
});
}
if (tree) {
if (!tree.bdPlaced) idle(function () {
tree.parentNode.style.contentVisibility = 'visible';
requestAnimationFrame(function () { idle(function () { tree.bdPlace(); }); });
});
narrow.addEventListener('change', function () { tree.bdPlace(); });
var kept = function (key) { try { return JSON.parse(sessionStorage.getItem(key)) || {}; } catch (x) { return {}; } };
var keep = function (folder, open) {
var folders = kept('bd-folders'), html = kept('bd-inside'), url = folder.closest('nav').dataset.rest, name = url + tree.bdWay(folder);
folders[tree.bdKey(folder)] = open ? 1 : 0;
save('sessionStorage', 'bd-folders', JSON.stringify(folders));
if (!url) return;
if (!open) delete html[name]; else if (rests[url] && rests[url].all) html[name] = rests[url].all[tree.bdWay(folder)];
save('sessionStorage', 'bd-inside', JSON.stringify(html));
};
var rests = {};
var rest = function (nav) {
var url = nav && nav.dataset.rest;
if (!url) return;
if (!rests[url]) {
rests[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
rests[url].then(function (all) { rests[url].all = all; }, function () { delete rests[url]; });
}
return rests[url];
};
var reach = function () { all('.bd-tree[data-rest]', tree).forEach(rest); };
var fill = function (folder) {
if (!folder.dataset.to) return true;
var from = rests[folder.closest('nav').dataset.rest], html = from && from.all && from.all[tree.bdWay(folder)];
if (!html) return false;
tree.bdFill(folder, html);
return true;
};
var unfold = function (folder) {
if (fill(folder)) { folder.open = true; return; }
rest(folder.closest('nav')).then(function () { if (!fill(folder)) throw 0; folder.open = true; keep(folder, true); }).catch(function () { location.href = folder.dataset.to; });
};
var near = function (e) {
var row = e.target.closest('summary'), folder = row && row.parentNode;
reach();
if (folder && folder.dataset.to) rest(folder.closest('nav')).then(function () { fill(folder); }, function () {});
};
tree.addEventListener('pointerover', near, { passive: true });
tree.addEventListener('focusin', near);
if (opener) opener.addEventListener('pointerdown', reach);
tree.addEventListener('click', function (e) {
var folder = e.target.closest('summary') && e.target.closest('.bd-tree details');
if (!folder) return;
if (!folder.open && !fill(folder)) { e.preventDefault(); unfold(folder); }
else keep(folder, !folder.open);
});
all('details', tree).forEach(function (folder) { if (folder.bdWant) unfold(folder); });
doc.addEventListener('keydown', function (e) {
if (e.key !== 'F3' && !((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f')) return;
all('.bd-tree[data-rest]', tree).forEach(function (nav) {
rest(nav).then(function () {
tree.bdPlace();
var folders = nav.getElementsByTagName('details'), i = 0;
(function some() {
for (var began = performance.now(); i < folders.length && performance.now() - began < 10; i++) fill(folders[i]);
if (i < folders.length) setTimeout(some);
})();
}, function () {});
});
});
window.addEventListener('pagehide', function () { if (tree.bdPlaced) save('sessionStorage', 'bd-scroll', String(Math.round(tree.scrollTop))); });
}
var banner = doc.querySelector('.bd-news-close');
if (banner) banner.addEventListener('click', function () { save('localStorage', 'bd-' + 'banner', root.dataset.banner); delete root.dataset.banner; window.dispatchEvent(new Event('resize')); });
each('.bd-copy-page', function (button) {
var text = button.querySelector('span'), usual = text.textContent, timer;
function say(state, words) {
button.dataset.state = state;
text.textContent = words;
clearTimeout(timer);
timer = setTimeout(function () { delete button.dataset.state; text.textContent = usual; }, 1800);
}
button.addEventListener('click', function () {
var source = fetch(button.dataset.source).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); });
var written = window.ClipboardItem && navigator.clipboard && navigator.clipboard.write
? navigator.clipboard.write([new ClipboardItem({ 'text/plain': source.then(function (t) { return new Blob([t], { type: 'text/plain' }); }) })])
: source.then(function (t) { return navigator.clipboard.writeText(t); });
written.then(function () { say('done', button.dataset.done); }, function () { say('failed', button.dataset.failed); });
});
});
each('.bd-copy-text', function (button) {
var note = button.querySelector('small'), usual = note.textContent, timer;
function say(words) {
note.textContent = words;
clearTimeout(timer);
timer = setTimeout(function () { note.textContent = usual; }, 1800);
}
button.addEventListener('click', function () {
if (!navigator.clipboard) return say(button.dataset.failed);
navigator.clipboard.writeText(button.dataset.copy).then(function () { say(button.dataset.done); }, function () { say(button.dataset.failed); });
});
});
each('.bd-feedback', function (form) {
var data = form.dataset, more = form.querySelector('.bd-feedback-more'), status = form.querySelector('[role="status"]');
var send = form.querySelector('[type="submit"]'), answers = all('fieldset button', form), helpful = null;
answers.forEach(function (button) {
button.addEventListener('click', function () {
helpful = helpful === button.value ? null : button.value;
answers.forEach(function (b) { b.setAttribute('aria-pressed', String(b.value === helpful)); });
more.hidden = helpful === null;
status.textContent = '';
});
});
form.addEventListener('submit', function (e) {
e.preventDefault();
if (helpful === null || send.disabled) return;
var message = form.elements.message.value.trim();
if (data.mode === 'open') {
var text = (message ? message + '\n\n' : '') + 'Helpful: ' + helpful + '\nPage: ' + location.href.split('#')[0];
window.open(data.url + encodeURIComponent(text), '_blank', 'noopener');
return;
}
send.disabled = true;
status.textContent = '';
fetch(data.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ page: data.page, title: data.title, lang: data.lang, helpful: helpful === 'yes', message: message }) })
.then(function (r) {
if (!r.ok) throw new Error(r.status);
form.dataset.sent = '';
status.textContent = data.thanks;
status.focus({ preventScroll: true });
})
.catch(function () { status.textContent = data.failed; })
.then(function () { send.disabled = false; });
});
});
each('.bd-updated time', function (time) {
var lang = root.lang, day = time.dateTime.split('-');
if (/^en\b/.test(lang) || day.length !== 3) return;
try { time.textContent = new Date(+day[0], day[1] - 1, +day[2]).toLocaleDateString(lang, { dateStyle: 'long' }); } catch (e) {}
});
})();
(function () {
'use strict';
var doc = document, root = doc.documentElement;
function all(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
var bar, title, article, dock, menu, now, usual, lists, heads, rings, amounts, percent;
function find() {
var named = doc.querySelector('.bd-toc-now');
bar = doc.querySelector('.bd-strip');
title = doc.querySelector('.bd-title h1');
article = doc.querySelector('.bd-article');
dock = doc.querySelector('.bd-dock');
menu = doc.querySelector('.bd-toc-menu');
if (named !== now) usual = named && named.textContent;
now = named;
var pictures = all('.bd-toc, .bd-toc-menu').filter(function (el) { var a = el.querySelector('li a'); return a && a.pathname !== location.pathname; });
function ours(el) { return !pictures.some(function (one) { return one.contains(el); }); }
lists = all('.bd-toc-list').filter(ours).map(function (box) { return { box: box, links: all('a', box), thumb: box.querySelector('.bd-toc-thumb'), rows: [] }; });
heads = lists.length ? lists[0].links.map(function (a) { return doc.getElementById(decodeURIComponent(a.hash.slice(1))); }) : [];
rings = all('.bd-ring circle + circle').filter(ours);
amounts = all('.bd-read-amount').filter(ours);
shown = -1;
said = null;
}
function flag(name, on) { if (on !== (name in root.dataset)) { if (on) root.dataset[name] = ''; else delete root.dataset[name]; } }
var at = {}, first = -2, last = -2, shown = -1, said;
function measure() {
var y = window.scrollY, box = bar && bar.getBoundingClientRect(), style = bar && getComputedStyle(bar);
at.height = window.innerHeight;
at.end = root.scrollHeight - at.height;
at.stuck = bar && style.position === 'sticky' ? (parseFloat(style.top) || 0) + box.height : 0;
at.bar = box ? box.bottom + y : 0;
at.foot = dock ? at.height - dock.getBoundingClientRect().top : 0;
at.amount = amounts.some(function (one) { return one.offsetParent; });
at.title = title ? title.getBoundingClientRect().bottom + y : 0;
at.heads = heads.map(function (h) { return h ? h.getBoundingClientRect().top + y : NaN; });
lists.forEach(function (list) {
list.height = list.box.clientHeight;
list.rows = list.height ? list.links.map(function (a) { return [a.offsetTop, a.offsetTop + a.offsetHeight]; }) : [];
});
first = last = -2;
}
function tell() {
var words = percent.format(Math.max(0, shown));
if (words !== said) { said = words; amounts.forEach(function (one) { one.textContent = words; }); }
}
function amount() {
if (percent || !at.amount) return at.amount && tell();
percent = { format: function (part) { return Math.round(part * 100) + '%'; } };
(window.requestIdleCallback || setTimeout)(function () {
try { percent = new Intl.NumberFormat(root.lang, { style: 'percent' }); } catch (e) {}
tell();
});
}
function follow() {
var y = window.scrollY, top = at.stuck || Math.max(0, at.bar - y), bottom = at.height - at.foot;
var places = lists.map(function (list) { return list.rows.length ? list.box.scrollTop : 0; });
flag('scrolled', y > 4);
flag('short', at.end < 8);
var part = at.end < 8 || y >= at.end - 2 ? 1 : Math.max(0, y / at.end);
if (Math.abs(part - shown) > 0.002 || part === 1 && shown !== 1) {
shown = part;
rings.forEach(function (ring) { ring.style.strokeDasharray = part.toFixed(3) + ' 1'; });
}
amount();
if (!heads.length) return;
var from = -1, to = -1, above = -1;
at.heads.forEach(function (h, i) {
if (h - y < top + 8) above = i;
else if (h - y < bottom - 24) { if (from < 0) from = i; to = i; }
});
if (above >= 0 && (from < 0 || at.heads[from] - y > top + 140)) { from = above; if (to < 0) to = above; }
if (now) {
var name = from >= 0 && at.title - y < top ? lists[0].links[from].textContent : usual;
if (now.textContent !== name) now.textContent = name;
}
if (from === first && to === last) return;
first = from;
last = to;
lists.forEach(function (list, n) {
list.links.forEach(function (a, i) {
var on = first >= 0 && i >= first && i <= last;
if (on !== ('on' in a.dataset)) { if (on) a.dataset.on = ''; else delete a.dataset.on; }
if (i === first) a.setAttribute('aria-current', 'true'); else if (a.hasAttribute('aria-current')) a.removeAttribute('aria-current');
});
if (!list.rows.length) return;
var up = first >= 0 ? list.rows[first][0] : 0, down = first >= 0 ? list.rows[last][1] : 0;
list.thumb.style.transform = 'translateY(' + up + 'px) scaleY(' + (down - up) + ')';
if (first >= 0 && (up < places[n] + 24 || down > places[n] + list.height - 24)) list.box.scrollTop = (up + Math.min(down, up + list.height)) / 2 - list.height / 2;
});
doc.dispatchEvent(new Event('bd-heading'));
}
var queued = false;
function queue() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; follow(); }); } }
function again() { measure(); queue(); }
doc.addEventListener('toggle', function (e) {
if (e.target !== menu || !menu.open) return;
measure();
follow();
var a = menu.querySelector('a[aria-current]'), sheet = menu.querySelector('.bd-sheet');
if (a) sheet.scrollTop = a.offsetTop - sheet.clientHeight / 2;
}, true);
window.addEventListener('scroll', queue, { passive: true });
window.addEventListener('resize', again);
window.addEventListener('load', again);
var watch = window.ResizeObserver && new ResizeObserver(again);
function start(e) {
find();
if (watch) {
watch.disconnect();
if (article) watch.observe(article);
lists.forEach(function (list) { watch.observe(list.box.querySelector('ol')); });
}
if (watch && article && !e) return;
measure();
follow();
}
doc.addEventListener('bd-page', start);
start();
})();
(function (kit) {
'use strict';
var doc = document, root = doc.documentElement, from = (root.dataset.search || '').split(' '), dialog = doc.querySelector('dialog.bd-search');
var file = (window.bloodyMore || { parts: [] }).parts.filter(function (part) { return part[0].indexOf('/bloody-search.js') > 0; })[0], code, coming, search, held;
function script() {
if (kit.dialog) return Promise.resolve();
return code = code || new Promise(function (done, fail) {
var one = doc.createElement('script');
one.onload = done;
one.onerror = function (e) { code = null; one.remove(); fail(e); };
one.src = file[0];
doc.head.appendChild(one);
});
}
if (file) window.bloodySearch = function (url) {
var real, soon;
function get() { return soon = soon || script().then(function () { return real = window.bloodySearch(url); }).catch(function (e) { soon = null; throw e; }); }
return {
load: function () { return get().then(function (it) { return it.load(); }); },
query: function (text, options) { return get().then(function (it) { return it.query(text, options); }); },
get tags() { return real ? real.tags : []; }
};
};
if (!dialog && !from[1] || !window.HTMLDialogElement) return;
kit.search = function () {
if (coming) return coming;
var html;
if (!dialog) {
var early = doc.createElement('link');
early.rel = 'preload';
early.as = 'fetch';
early.crossOrigin = '';
early.href = from[0];
doc.head.appendChild(early);
html = fetch(from[1]).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); });
}
coming = Promise.all([html, script()]).then(function (got) {
if (!dialog) {
doc.body.insertAdjacentHTML('beforeend', got[0]);
dialog = doc.body.lastElementChild;
dialog.dataset.index = from[0];
}
return search = kit.dialog(dialog);
});
coming.catch(function () { coming = null; });
return coming;
};
function drop() { var was = held; held = null; if (was) was.remove(); return was; }
function open(button) {
if (search) return search.open();
if (held) return;
var before = doc.activeElement, enter = false;
held = kit.make('input', 'bd-sr');
held.style.cssText = 'position:fixed;top:0;font-size:16px';
if (button) held.setAttribute('aria-label', button.getAttribute('aria-label') || button.textContent);
held.addEventListener('blur', drop);
held.addEventListener('keydown', function (e) {
if (e.key === 'Escape') drop();
if (e.key === 'Enter' && !e.isComposing) enter = true;
});
doc.body.appendChild(held);
held.focus({ preventScroll: true });
kit.search().then(function () { if (!held) return; var was = held; held = null; search.open(was.value, enter, before); was.remove(); }, drop);
}
kit.each('.bd-search-open', function (button) {
var rest;
function soon() { clearTimeout(rest); if (!search) kit.search().catch(function () {}); }
button.addEventListener('pointerenter', function () { rest = setTimeout(soon, 65); });
button.addEventListener('pointerleave', function () { clearTimeout(rest); });
button.addEventListener('pointerdown', soon);
button.addEventListener('focus', soon);
button.addEventListener('click', function () { open(button); });
});
doc.addEventListener('keydown', function (e) {
var t = e.target, typing = t.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') && !/^(radio|checkbox|button)$/.test(t.type)), shown = search && dialog.open;
if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) || (e.key === '/' && !typing && !shown)) {
e.preventDefault();
if (shown) dialog.close(); else if (held) drop(); else open();
}
});
})(window.bloodyKit);
(function (kit) {
'use strict';
var doc = document, all = kit.all, each = kit.each;
var word = kit.words({"copy_code":"Copy code","copied":"Copied"});
var draw = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
var icons = draw + '<rect x="5.75" y="5.75" width="7.5" height="7.5" rx="1.75"/><path d="M10.25 3.25a1.5 1.5 0 0 0-1.25-.5H4.25a1.5 1.5 0 0 0-1.5 1.5V9c0 .5.2 1 .5 1.25"/></svg>' + draw + '<path d="m3.5 8.5 3 3 6-7"/></svg>';
function textOf(code) {
return all('.bd-line', code).filter(function (line) { return !line.classList.contains('bd-del'); })
.map(function (line) { return line.textContent; }).join('\n');
}
function write(text) {
if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
return new Promise(function (done, fail) {
var area = doc.createElement('textarea');
area.value = text;
area.setAttribute('readonly', '');
area.style.cssText = 'position:fixed;top:0;opacity:0';
doc.body.appendChild(area);
area.select();
var ok = doc.execCommand('copy');
area.remove();
if (ok) done(); else fail();
});
}
function addCopy(holder, code) {
var button = doc.createElement('button');
var timer;
var name = word('copy_code');
button.type = 'button';
button.className = 'bd-copy';
button.setAttribute('aria-label', name);
button.innerHTML = icons;
button.addEventListener('click', function () {
write(textOf(code)).then(function () {
button.setAttribute('data-done', '');
button.setAttribute('aria-label', word('copied'));
clearTimeout(timer);
timer = setTimeout(function () {
button.removeAttribute('data-done');
button.setAttribute('aria-label', name);
}, 1600);
}, function () {});
button.focus({ preventScroll: true });
});
holder.appendChild(button);
}
each('.bd-code:not([data-nocopy])', function (block) {
if (block.classList.contains('bd-console')) {
all('.bd-run', block).forEach(function (run) {
var command = run.querySelector('.bd-cmd code');
if (command) addCopy(run, command);
});
} else {
var code = block.querySelector('pre code');
if (code) addCopy(block, code);
}
});
function choose(tabs, label) {
var panels = all(':scope > .bd-code-panel', tabs);
if (!panels.some(function (panel) { return panel.dataset.label === label; })) return;
var found = false;
panels.forEach(function (panel) {
var on = !found && panel.dataset.label === label;
if (on) found = true;
var button = doc.getElementById(panel.getAttribute('aria-labelledby'));
panel.toggleAttribute('data-on', on);
button.setAttribute('aria-selected', on);
button.tabIndex = on ? 0 : -1;
});
}
function chosen(tabs, button) {
var label = doc.getElementById(button.getAttribute('aria-controls')).dataset.label;
var group = tabs.dataset.group;
var before = button.getBoundingClientRect().top;
choose(tabs, label);
if (group) {
try { localStorage.setItem(kit.tab + ':' + group, label); } catch (e) {}
doc.dispatchEvent(new CustomEvent(kit.tab, { detail: { group: group, label: label } }));
}
var moved = button.getBoundingClientRect().top - before;
if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
}
each('.bd-code-tabs', function (tabs) {
var bar = tabs.querySelector('.bd-code-bar');
var buttons = all('[role="tab"]', bar);
tabs.setAttribute('data-live', '');
buttons.forEach(function (button, at) {
button.addEventListener('click', function () { chosen(tabs, button); });
button.addEventListener('keydown', function (e) {
var step = getComputedStyle(bar).direction === 'rtl' ? -1 : 1;
var to = { ArrowRight: at + step, ArrowLeft: at - step, Home: 0, End: buttons.length - 1 }[e.key];
if (to === undefined) return;
e.preventDefault();
var next = buttons[(to + buttons.length) % buttons.length];
next.focus();
chosen(tabs, next);
});
});
if (tabs.dataset.group) {
try {
var kept = localStorage.getItem(kit.tab + ':' + tabs.dataset.group);
if (kept) choose(tabs, kept);
} catch (e) {}
}
});
doc.addEventListener(kit.tab, function (e) {
all('.bd-code-tabs').forEach(function (tabs) {
if (e.detail && tabs.dataset.group === e.detail.group) choose(tabs, e.detail.label);
});
});
})(window.bloodyKit);
(function () {
'use strict';
var doc = document, root = doc.documentElement, base = root.dataset.early, line = navigator.connection || {}, nav = window.navigation;
function all(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
if (base === undefined) return;
if (!nav || !window.NavigateEvent || !NavigateEvent.prototype.scroll) base = '';
function name(url) { return url.pathname + url.search; }
function near(path) { return base && !line.saveData && (path === base || path.indexOf(base === '/' ? '/' : base + '/') === 0); }
var pages = {}, main = doc.getElementById('content');
function get(path) {
var page = pages[path];
if (page && Date.now() - page.time < 300000) {
if (page.text && !page.main) read(page);
return page;
}
page = pages[path] = { path: path, time: Date.now(), stop: new AbortController() };
page.ready = fetch(path, { signal: page.stop.signal }).then(function (r) {
if (!r.ok || r.redirected || !/html/.test(r.headers.get('content-type'))) throw new Error(r.status);
return r.text();
}).then(function (text) { page.text = text; read(page); });
page.ready.catch(function () { if (!page.unlike) delete pages[path]; });
return page;
}
var shapes = {}, count = 0;
function icons(next) {
var known = doc.querySelector('symbol'), sheet = known && known.parentNode, to = {};
if (!count) all('symbol').forEach(function (one) { shapes[one.innerHTML] = '#' + one.id; });
count++;
all('symbol', next).forEach(function (one) {
var shape = one.innerHTML, from = '#' + one.id;
if (!shapes[shape]) {
if (!sheet) { sheet = doc.importNode(one.parentNode, false); doc.body.prepend(sheet); }
one = doc.importNode(one, true);
one.id = 'bd:' + count + '-' + one.id.slice(3);
shapes[shape] = '#' + one.id;
sheet.appendChild(one);
}
to[from] = shapes[shape];
});
all('use', next).forEach(function (one) {
var from = one.getAttribute('href');
if (to[from] && to[from] !== from) one.setAttribute('href', to[from]);
});
}
var BESIDE = '.bd-languages, .bd-switch, .bd-header-tabs, .bd-notice', ABOUT = 'link[rel="canonical"], link[rel="alternate"], meta[name="description"], meta[name="robots"], meta[name^="twitter:"], meta[property]';
function read(page) {
var next = new DOMParser().parseFromString(page.text, 'text/html'), html = next.documentElement, end = next.getElementById('bd-end'), own = doc.getElementById('bd-end');
var alike = html.dataset.early === root.dataset.early && html.lang === root.lang && html.dataset.layout === root.dataset.layout && end && own && end.getAttribute('src') === own.getAttribute('src');
page.main = next.getElementById('content');
page.beside = all(BESIDE, next);
if (!alike || !page.main || page.beside.length !== all(BESIDE).length) { page.unlike = true; throw new Error('another kind of page'); }
icons(next);
page.title = next.title;
page.about = all(ABOUT, next.head);
page.tree = next.querySelector('.bd-tree[data-part]');
}
var side = doc.querySelector('.bd-side-scroll');
function row(tree, way) {
for (var steps = way.split('/').slice(1), list = tree.firstElementChild, li, i = 0; i < steps.length; i++) {
if (!list) return;
li = list.children[steps[i]];
list = li && li.querySelector('ul');
}
return li;
}
function around(a) { for (var out = [], d = a.parentNode.querySelector(':scope > details') || a.closest('details'); d; d = d.parentNode.closest('details')) out.unshift(d); return out; }
function fold(tree, box, open) {
if (box.open === open) return;
if (!('still' in tree.dataset)) {
tree.dataset.still = '';
requestAnimationFrame(function () { requestAnimationFrame(function () { delete tree.dataset.still; }); });
}
box.open = open;
}
function mark(page) {
var tree = side && side.querySelector('.bd-tree[data-part]'), next = page.tree;
if (!tree || !next) return;
if (tree.dataset.part !== next.dataset.part || tree.dataset.rest !== next.dataset.rest) {
try { sessionStorage.setItem('bd-scroll', side.scrollTop); } catch (e) {}
tree.replaceWith(page.tree = doc.adoptNode(next));
if (side.bdPlaced) { side.bdPlaced = false; side.bdPlace(); }
return;
}
var from = tree.querySelector('a[aria-current]'), to = next.querySelector('a[aria-current]'), folders = {}, here;
try { folders = JSON.parse(sessionStorage.getItem('bd-folders')) || {}; } catch (e) {}
side.bdPlace();
if (from) from.removeAttribute('aria-current');
if (to) {
around(to).forEach(function (folder) {
var ours = row(tree, side.bdWay(folder)), box = ours && ours.querySelector('details');
if (!box) return;
if (box.dataset.to) side.bdFill(box, folder.querySelector('ul').outerHTML);
fold(tree, box, true);
});
here = row(tree, side.bdWay(to));
here = here && here.querySelector('a');
if (here) here.setAttribute('aria-current', 'page');
}
if (from) around(from).forEach(function (box) {
if (here && box.contains(here) || folders[side.bdKey(box)] === 1) return;
var theirs = row(next, side.bdWay(box));
if (theirs && !theirs.querySelector(':scope > details[open]')) fold(tree, box, false);
});
if (here && here.getClientRects().length) {
var box = side.getBoundingClientRect(), at = here.getBoundingClientRect();
if (at.top < box.top + 24 || at.bottom > box.bottom - 24) side.scrollTop += at.top - box.top - box.height / 2;
}
}
var been = {}, keys = [], now = { path: name(location) }, voice;
function leave() {
var key = nav.currentEntry.key;
now.main = main;
now.title = doc.title;
if (!now.tree) now.tree = side && side.querySelector('.bd-tree[data-part]') && side.querySelector('.bd-tree[data-part]').cloneNode(true);
if (!now.about) now.about = all(ABOUT, doc.head);
if (!now.beside) now.beside = all(BESIDE).map(function (el) { return el.cloneNode(true); });
if (keys.indexOf(key) < 0) keys.push(key);
been[key] = now;
if (keys.length > 12) delete been[keys.shift()];
}
function show(page, e, back) {
var old = main;
if (window.getSelection) getSelection().removeAllRanges();
all('dialog[open]').forEach(function (one) { one.close(); });
main = doc.adoptNode(page.main);
if (back || location.hash) delete root.dataset.late; else root.dataset.late = '';
old.replaceWith(main);
doc.title = page.title;
now = page;
delete pages[page.path];
if (page.text) pages[page.path] = { path: page.path, time: page.time, text: page.text, ready: Promise.resolve() };
mark(page);
if (!back) main.dispatchEvent(new CustomEvent('bd-arrive', { bubbles: true, detail: 'page' }));
root.style.scrollBehavior = 'auto';
e.scroll();
root.style.scrollBehavior = '';
doc.dispatchEvent(new Event('bd-page'));
if (location.hash && !back) window.dispatchEvent(new HashChangeEvent('hashchange'));
setTimeout(function () {
if (now !== page) return;
all(ABOUT, doc.head).forEach(function (el) { el.remove(); });
page.about.forEach(function (el) { doc.head.appendChild(doc.adoptNode(el)); });
all(BESIDE).forEach(function (el, i) { if (page.beside[i] && el.innerHTML !== page.beside[i].innerHTML) el.innerHTML = page.beside[i].innerHTML; });
all('.bd-side-links a, .bd-header a').forEach(function (a) {
if (a.closest(BESIDE)) return;
if (a.getAttribute('aria-current') === 'page') a.removeAttribute('aria-current');
if (a.origin === location.origin && name(a) === page.path) a.setAttribute('aria-current', 'page');
});
if (!voice) {
voice = doc.createElement('div');
voice.className = 'bd-sr';
voice.setAttribute('aria-live', 'assertive');
doc.body.appendChild(voice);
}
voice.textContent = '';
setTimeout(function () { voice.textContent = page.title; }, 100);
}, 50);
}
if (base) nav.addEventListener('navigate', function (e) {
var to = new URL(e.destination.url), path = name(to), back = e.navigationType === 'traverse', was, page;
if (!e.canIntercept || e.hashChange || e.formData || e.downloadRequest !== null || e.navigationType === 'reload' || to.origin !== location.origin || path === now.path) return;
if (back) {
was = been[e.destination.key];
if (was && was.path !== path) was = null;
} else if (e.destination.sameDocument || !near(path) || /\./.test(to.pathname)) return;
if (!was) {
page = get(path);
if (page.unlike && !back) return;
}
leave();
e.intercept({
handler: function () {
if (was) return show(was, e, true);
if (page.main && !page.unlike) return show(page, e, false);
return page.ready.then(function () { if (!e.signal.aborted) show(page, e, false); }).catch(function (err) {
if (!e.signal.aborted) location.reload();
});
}
});
});
var loaded = performance.getEntriesByType && performance.getEntriesByType('navigation')[0], far = loaded && loaded.responseStart - loaded.requestStart > 80;
var rules = window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'), done = {}, rest, begun;
function fetchFor(a) {
var path = name(a), page, one;
if (near(path)) {
page = pages[path];
get(path);
if (!page && pages[path]) begun = pages[path];
if (!pages[path] || !pages[path].unlike) return;
}
if (done[path]) return;
done[path] = true;
one = doc.createElement(rules ? 'script' : 'link');
if (rules) { one.type = 'speculationrules'; one.textContent = JSON.stringify({ prefetch: [{ urls: [a.href], eagerness: 'immediate' }] }); }
else { one.rel = 'prefetch'; one.href = a.href; }
doc.head.appendChild(one);
}
function early(e) {
var a = e.target.closest && e.target.closest('a[href]');
clearTimeout(rest);
if (begun && !begun.text && Date.now() - begun.time < 65 && (!a || name(a) !== begun.path)) { begun.stop.abort(); delete pages[begun.path]; }
begun = null;
if (!a || a.origin !== location.origin || a.target || a.hasAttribute('download') || a.pathname === location.pathname || /\./.test(a.pathname)) return;
if (e.type === 'touchstart' || far && near(name(a))) fetchFor(a); else rest = setTimeout(function () { fetchFor(a); }, 65);
}
doc.addEventListener('mouseover', early, { passive: true });
doc.addEventListener('touchstart', early, { passive: true });
var seen = window.IntersectionObserver && !line.saveData && new IntersectionObserver(function (list) {
list.forEach(function (one) {
if (!one.isIntersecting) return;
seen.unobserve(one.target);
(window.requestIdleCallback || setTimeout)(function () { fetchFor(one.target); begun = null; });
});
});
function end() { seen.disconnect(); all('.bd-pager .bd-next[href]').forEach(function (a) { seen.observe(a); }); }
if (seen) { end(); doc.addEventListener('bd-page', end); }
})();
