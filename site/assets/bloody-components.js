(function (kit) {
'use strict';
var doc = document, root = doc.documentElement, all = kit.all, each = kit.each, read = kit.read, keep = kit.keep, make = kit.make, glyph = kit.glyph, idOf = kit.idOf;
var word = kit.words({"compare_handle":"Show more of {1} or of {2}","star":"{1} star","stars":"{1} stars","fork":"{1} fork","forks":"{1} forks"});
function panels(tabs) { return all(':scope > .bd-tab', tabs); }
function buttons(tabs) { return all(':scope > .bd-tablist > .bd-tab-button', tabs); }
function pick(tabs, at) {
var bar = buttons(tabs);
panels(tabs).forEach(function (panel, i) {
panel.classList.toggle('bd-on', i === at);
if (!bar[i]) return;
bar[i].classList.toggle('bd-on', i === at);
bar[i].setAttribute('aria-selected', String(i === at));
bar[i].tabIndex = i === at ? 0 : -1;
});
}
function pickLabel(tabs, label) {
var at = panels(tabs).findIndex(function (p) { return p.dataset.label === label; });
if (at >= 0) pick(tabs, at);
}
function choose(tabs, at) {
var panel = panels(tabs)[at], group = tabs.dataset.group, top = tabs.getBoundingClientRect().top;
pick(tabs, at);
if (panel.dataset.bdLink) address(panel.id, true);
if (!group) return;
keep('bd-tab:' + group, panel.dataset.label);
doc.dispatchEvent(new CustomEvent('bd-tab', { detail: { group: group, label: panel.dataset.label } }));
window.scrollBy({ top: tabs.getBoundingClientRect().top - top, behavior: 'instant' });
}
each('.bd-tabs', function (tabs) {
var bar = buttons(tabs), list = tabs.querySelector(':scope > .bd-tablist'), saved = tabs.dataset.group && read('bd-tab:' + tabs.dataset.group);
if (!bar.length) return;
list.setAttribute('role', 'tablist');
panels(tabs).forEach(function (panel, i) {
if (panel.id) panel.dataset.bdLink = '1';
bar[i].setAttribute('role', 'tab');
bar[i].setAttribute('aria-controls', idOf(panel, 'panel'));
panel.setAttribute('role', 'tabpanel');
panel.setAttribute('aria-labelledby', idOf(bar[i], 'tab'));
bar[i].addEventListener('click', function () { choose(tabs, i); });
});
list.addEventListener('keydown', function (e) {
var at = bar.indexOf(doc.activeElement);
var to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: bar.length - 1 }[e.key];
if (at < 0 || to === undefined) return;
e.preventDefault();
to = (to + bar.length) % bar.length;
choose(tabs, to);
bar[to].focus();
});
tabs.classList.add('bd-tabs-live');
pick(tabs, Math.max(0, bar.findIndex(function (b) { return b.classList.contains('bd-on'); })));
if (saved) pickLabel(tabs, saved);
});
doc.addEventListener('bd-tab', function (e) {
all('.bd-tabs-live').forEach(function (tabs) {
if (tabs.dataset.group === e.detail.group) pickLabel(tabs, e.detail.label);
});
});
kit.openTab = function (panel) { pick(panel.parentElement, panels(panel.parentElement).indexOf(panel)); };
kit.reveal();
function address(id, open) {
var here = decodeURIComponent(location.hash.slice(1));
if (open ? here === id : here !== id) return;
history.replaceState(history.state, '', open ? '#' + encodeURIComponent(id) : location.pathname + location.search);
}
each('.bd-details[id] > summary, .bd-field[id] > summary', function (summary) {
summary.addEventListener('click', function () { address(summary.parentElement.id, !summary.parentElement.open); });
});
each('.bd-banner[data-id]', function (banner) {
var key = 'bd-banner:' + banner.dataset.id, close = banner.querySelector('.bd-banner-close');
if (read(key)) banner.hidden = true;
banner.classList.add('bd-banner-live');
if (close) close.addEventListener('click', function () { banner.hidden = true; keep(key, '1'); });
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) each('kbd[data-mod]', function (k) { k.textContent = '\u2318'; k.title = 'Command'; });
var pop, term, popTimer;
function closePop() {
clearTimeout(popTimer);
if (!term) return;
if (pop.hidePopover) pop.hidePopover(); else pop.hidden = true;
term.setAttribute('aria-expanded', 'false');
term = null;
}
function closeSoon() { clearTimeout(popTimer); popTimer = setTimeout(closePop, 140); }
function placePop() {
if (!term) return;
var at = term.getClientRects()[0], size = pop.getBoundingClientRect(), edge = 12, top = at.bottom + 6;
if (at.bottom < 0 || at.top > window.innerHeight) return closePop();
if (top + size.height > window.innerHeight - edge && at.top - 6 - size.height > edge) top = at.top - 6 - size.height;
pop.style.top = top + 'px';
pop.style.left = Math.max(edge, Math.min(at.left, root.clientWidth - edge - size.width)) + 'px';
}
function openPop(el) {
clearTimeout(popTimer);
if (term === el) return;
closePop();
if (!pop) {
pop = make('div', 'bd-pop');
pop.setAttribute('aria-hidden', 'true');
if (pop.showPopover) pop.popover = 'manual';
pop.addEventListener('pointerenter', function () { clearTimeout(popTimer); });
pop.addEventListener('pointerleave', closeSoon);
doc.body.appendChild(pop);
}
term = el;
pop.textContent = el.dataset.def;
pop.hidden = false;
if (pop.showPopover) pop.showPopover();
el.setAttribute('aria-expanded', 'true');
placePop();
}
each('.bd-term', function (el) {
var tap = '';
el.classList.add('bd-term-live');
el.setAttribute('aria-expanded', 'false');
el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') openPop(el); });
el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') closeSoon(); });
el.addEventListener('pointerdown', function (e) { tap = e.pointerType === 'mouse' ? '' : term === el ? 'again' : 'first'; });
el.addEventListener('focus', function () { if (el.matches(':focus-visible')) openPop(el); });
el.addEventListener('blur', function (e) { if (e.relatedTarget) closePop(); else closeSoon(); });
el.addEventListener('click', function (e) {
if (el.tagName === 'A' && tap !== 'first') return;
e.preventDefault();
if (tap === 'again') closePop(); else openPop(el);
tap = '';
});
if (el.tagName !== 'A') el.addEventListener('keydown', function (e) {
if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (term === el) closePop(); else openPop(el); }
});
});
doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
doc.addEventListener('pointerdown', function (e) { if (term && !term.contains(e.target) && !pop.contains(e.target)) closePop(); });
window.addEventListener('scroll', placePop, { passive: true });
window.addEventListener('resize', closePop);
each('.bd-compare-slider', function (box) {
var titles = all('.bd-side-title', box), range = make('input', 'bd-compare-range');
range.type = 'range';
range.step = '0.5';
range.setAttribute('aria-label', word('compare_handle', titles[0].textContent.trim(), titles[1].textContent.trim()));
var place = function () {
box.style.setProperty('--bd-at', range.value + '%');
range.setAttribute('aria-valuetext', Math.round(range.value) + '% ' + titles[0].textContent.trim());
};
range.addEventListener('input', place);
box.appendChild(range);
box.appendChild(make('div', 'bd-compare-handle'));
box.classList.add('bd-compare-live');
place();
});
each('.bd-github[data-repo]', function (card) {
var repo = card.dataset.repo, saved = read('bd-github:' + repo, sessionStorage);
var show = function (r) {
var row = card.querySelector('.bd-github-numbers'), about = card.querySelector('.bd-card-body');
if (!about.textContent) about.textContent = r.about || '';
[['<path d="M8 2.1l1.8 3.7 4 .6-2.9 2.8.7 4.1L8 11.4l-3.6 1.9.7-4.1L2.2 6.4l4-.6z"/>', r.stars, 'star'],
['<circle cx="4.5" cy="3.75" r="1.5"/><circle cx="11.5" cy="3.75" r="1.5"/><circle cx="8" cy="12.25" r="1.5"/><path d="M4.5 5.25v1c0 1 .8 1.75 1.75 1.75h3.5c1 0 1.75-.8 1.75-1.75v-1M8 8v2.75"/>', r.forks, 'fork']
].forEach(function (n) {
if (typeof n[1] !== 'number') return;
var item = row.appendChild(make('span'));
item.innerHTML = glyph(n[0]);
item.appendChild(doc.createTextNode(word(n[1] === 1 ? n[2] : n[2] + 's', n[1].toLocaleString(root.lang || 'en'))));
});
row.hidden = !row.firstChild;
};
if (saved) return show(JSON.parse(saved));
fetch('https://api.github.com/repos/' + repo).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (r) {
var kept = { stars: r.stargazers_count, forks: r.forks_count, about: r.description };
keep('bd-github:' + repo, JSON.stringify(kept), sessionStorage);
show(kept);
}).catch(function () {});
});
})(window.bloodyKit);
