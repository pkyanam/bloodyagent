(function (kit) {
'use strict';
var doc = document, all = kit.all, each = kit.each, make = kit.make, glyph = kit.glyph;
var word = kit.words({"close":"Close","picture":"Picture","pictures":"Pictures","picture_previous":"Previous picture","picture_next":"Next picture","picture_of":"{1} of {2}","picture_enlarge":"{1} (enlarge)"});
var viewer, enlarged, words, place, back, on, strip, looking, set = [];
function show(img) {
var figure = img.closest('figure'), caption = figure && figure.querySelector('figcaption');
looking = img;
enlarged.src = img.currentSrc || img.src;
enlarged.alt = img.alt;
words.textContent = caption ? caption.textContent : '';
place.textContent = word('picture_of', set.indexOf(img) + 1, set.length);
viewer.setAttribute('aria-label', img.alt || word('picture'));
all('button', strip).forEach(function (b, i) {
if (set[i] !== img) return b.removeAttribute('aria-current');
b.setAttribute('aria-current', 'true');
strip.scrollLeft = b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2;
});
}
function turn(by) { if (set.length > 1) show(set[(set.indexOf(looking) + by + set.length) % set.length]); }
function enlarge(img) {
if (!viewer) {
var button = function (parent, label, path, press) {
var b = parent.appendChild(make('button', 'bd-tool'));
b.type = 'button';
b.setAttribute('aria-label', label);
b.innerHTML = glyph(path);
b.addEventListener('click', function (e) { e.stopPropagation(); press(); });
return b;
};
viewer = make('dialog', 'bd-zoomed');
enlarged = viewer.appendChild(make('img'));
var bar = viewer.appendChild(make('div', 'bd-zoomed-bar')), from = null;
back = button(bar, word('picture_previous'), '<path d="m10 3.5-4.5 4.5 4.5 4.5"/>', function () { turn(-1); });
words = bar.appendChild(make('p'));
place = bar.appendChild(make('span'));
place.setAttribute('role', 'status');
on = button(bar, word('picture_next'), '<path d="m6 3.5 4.5 4.5-4.5 4.5"/>', function () { turn(1); });
strip = viewer.appendChild(make('div', 'bd-zoomed-strip'));
strip.setAttribute('role', 'group');
strip.setAttribute('aria-label', word('pictures'));
button(viewer, word('close'), '<path d="m4 4 8 8M12 4l-8 8"/>', function () { viewer.close(); });
viewer.addEventListener('click', function () { viewer.close(); });
viewer.addEventListener('close', function () { looking.focus(); });
viewer.addEventListener('keydown', function (e) {
if (e.key === 'ArrowLeft') turn(-1);
if (e.key === 'ArrowRight') turn(1);
});
viewer.addEventListener('touchstart', function (e) {
var free = e.touches.length === 1 && !strip.contains(e.target) && !(window.visualViewport && visualViewport.scale > 1.05);
from = free ? e.touches[0].clientX : null;
}, { passive: true });
viewer.addEventListener('touchend', function (e) {
var by = from === null ? 0 : e.changedTouches[0].clientX - from;
if (Math.abs(by) > 48) turn(by > 0 ? -1 : 1);
});
doc.body.appendChild(viewer);
}
var gallery = img.closest('.bd-gallery');
set = gallery ? Array.prototype.slice.call(gallery.querySelectorAll('.bd-can-zoom')) : [img];
back.hidden = on.hidden = place.hidden = strip.hidden = set.length < 2;
strip.textContent = '';
if (set.length > 1) set.forEach(function (one, i) {
var b = strip.appendChild(make('button')), small = b.appendChild(make('img'));
b.type = 'button';
b.setAttribute('aria-label', word('picture') + ' ' + (i + 1) + (one.alt ? ': ' + one.alt : ''));
small.alt = '';
small.src = one.currentSrc || one.src;
b.addEventListener('click', function (e) { e.stopPropagation(); show(one); });
});
viewer.showModal();
show(img);
}
if (window.HTMLDialogElement) each('.bd-prose img', function (img) {
if (img.dataset.zoom === 'off' || img.closest('a, button, .bd-card, .bd-compare-slider')) return;
img.classList.add('bd-can-zoom');
img.tabIndex = 0;
img.setAttribute('role', 'button');
img.setAttribute('aria-haspopup', 'dialog');
img.setAttribute('aria-label', word('picture_enlarge', img.alt || word('picture')));
img.addEventListener('click', function () { enlarge(img); });
img.addEventListener('keydown', function (e) {
if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enlarge(img); }
});
});
})(window.bloodyKit);
