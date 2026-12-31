/* bloodyagent — tiny, dependency-free page behaviour. */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const on = (el, type, fn, opts) => { if (el) el.addEventListener(type, fn, opts); };

  /* 1 · root-relative download links, but let file:// previews resolve them locally. */
  if (location.protocol === 'file:') {
    $$('a[data-local-href]').forEach((a) => a.setAttribute('href', a.dataset.localHref));
  }

  /* 2 · mobile navigation */
  const nav = $('#primary-nav');
  const navToggle = $('#nav-toggle');
  const setNav = (open) => {
    if (!nav || !navToggle) return;
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'close menu' : 'open menu');
  };
  on(navToggle, 'click', () => setNav(!nav.classList.contains('is-open')));
  $$('#primary-nav a').forEach((a) => on(a, 'click', () => setNav(false)));
  on(document, 'keydown', (e) => { if (e.key === 'Escape') setNav(false); });
  on(document, 'click', (e) => {
    if (!nav || !navToggle || !nav.classList.contains('is-open')) return;
    if (!nav.contains(e.target) && !navToggle.contains(e.target)) setNav(false);
  });
  on(window, 'resize', () => { if (window.innerWidth > 1060) setNav(false); });

  /* 3 · active section in the header */
  const navLinks = $$('#primary-nav a[href^="#"]');
  const watched = navLinks.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
  if ('IntersectionObserver' in window && watched.length) {
    const visible = new Map();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => visible.set(entry.target.id, entry.isIntersecting));
      const active = watched.find((section) => visible.get(section.id));
      navLinks.forEach((a) => {
        const onNow = !!active && a.getAttribute('href') === '#' + active.id;
        a.classList.toggle('is-active', onNow);
        if (onNow) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-28% 0px -62% 0px', threshold: 0 });
    watched.forEach((section) => io.observe(section));
  }

  /* 4 · the silent loop */
  const video = $('#film');
  const toggle = $('#film-toggle');
  const range = $('#film-range');
  const timeLabel = $('#film-time');
  if (video) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
    const sync = () => {
      const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 9;
      const p = Math.min(d, video.currentTime || 0);
      if (range) {
        range.max = String(d);
        if (document.activeElement !== range) range.value = String(p);
        range.style.setProperty('--progress', `${(p / d) * 100}%`);
      }
      if (timeLabel) timeLabel.textContent = `${fmt(p)} / ${fmt(d)}`;
      const paused = video.paused;
      if (toggle) {
        toggle.classList.toggle('is-paused', paused);
        toggle.setAttribute('aria-label', paused ? 'play silent loop' : 'pause silent loop');
        toggle.title = paused ? 'play' : 'pause';
      }
    };
    const tryPlay = () => {
      const started = video.play();
      if (started && typeof started.catch === 'function') started.catch(() => sync());
    };
    on(video, 'timeupdate', sync);
    on(video, 'loadedmetadata', sync);
    on(video, 'play', sync);
    on(video, 'pause', sync);
    on(toggle, 'click', () => { if (video.paused) tryPlay(); else video.pause(); });
    on(range, 'input', () => {
      if (Number.isFinite(video.duration)) video.currentTime = Number(range.value);
      sync();
    });
    const autoplayOK = !reduce.matches && !(navigator.connection && navigator.connection.saveData);
    if (autoplayOK) {
      if (video.readyState >= 2) tryPlay();
      else on(video, 'canplay', () => { if (!video.paused) return; tryPlay(); }, { once: true });
    }
    sync();
    const onMotionChange = () => { if (reduce.matches) video.pause(); };
    if (reduce.addEventListener) reduce.addEventListener('change', onMotionChange);
  }

  /* 5 · the confirmation gate demo */
  const gate = $('#gate-demo');
  if (gate) {
    const RING = 15000;
    const ring = $('#gate-ring');
    const num = $('#gate-num');
    const unit = $('#gate-unit');
    const stateLabel = $('#gate-state-label');
    const note = $('#gate-note');
    const armBtn = $('#gate-arm');
    const confirmBtn = $('#gate-confirm');
    const cancelBtn = $('#gate-cancel');
    let state = 'idle';
    let deadline = 0;
    let raf = 0;

    const resetRing = () => { ring.classList.remove('is-approved', 'is-dim'); ring.style.setProperty('--p', '100'); num.textContent = '15'; unit.textContent = 'seconds'; };
    const finish = (next, copy, label, ringNum, ringUnit, dim) => {
      cancelAnimationFrame(raf);
      state = next;
      gate.dataset.state = next;
      stateLabel.textContent = label;
      note.innerHTML = copy;
      num.textContent = ringNum;
      unit.textContent = ringUnit;
      ring.classList.toggle('is-dim', !!dim);
      ring.classList.toggle('is-approved', next === 'approved');
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      armBtn.textContent = next === 'approved' ? 'arm another' : 'arm a review';
    };
    const tick = () => {
      if (state !== 'armed') return;
      const left = deadline - performance.now();
      if (left <= 0) {
        ring.style.setProperty('--p', '0');
        finish('expired',
          '<strong>Fifteen seconds passed.</strong> The review expired and the task was cleared — nothing runs late.',
          'expired · ask again', '0', 'expired', true);
        return;
      }
      ring.style.setProperty('--p', String(Math.max(0, (left / RING) * 100)));
      num.textContent = String(Math.ceil(left / 1000));
      raf = requestAnimationFrame(tick);
    };
    const arm = () => {
      cancelAnimationFrame(raf);
      state = 'armed';
      gate.dataset.state = 'armed';
      resetRing();
      stateLabel.textContent = 'review · waiting for you';
      note.innerHTML = 'Pending <code>press return</code>. Approve with the confirm button, or cancel it. In the app, say “confirm” or press <span class="inline-keys"><kbd>⌃</kbd><kbd>⌥</kbd><kbd>↩</kbd></span> within 15 seconds.';
      confirmBtn.disabled = false;
      cancelBtn.disabled = false;
      armBtn.textContent = 'restart 15 s';
      deadline = performance.now() + RING;
      tick();
    };
    on(armBtn, 'click', arm);
    on(confirmBtn, 'click', () => {
      if (state !== 'armed') return;
      finish('approved',
        '<strong>Approved once.</strong> The action would run now, and this approval is spent. A second confirm would do nothing.',
        'approved · once', '✓', 'approved', false);
    });
    on(cancelBtn, 'click', () => {
      if (state !== 'armed') return;
      finish('cancelled',
        '<strong>Cancelled.</strong> The pending action was dropped and nothing ran.',
        'cancelled · review dropped', '×', 'dropped', true);
    });
  }

  /* 6 · copy buttons */
  const fallbackCopy = (text) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  };
  $$('.copy-btn').forEach((btn) => {
    on(btn, 'click', async () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      const text = target.innerText.replace(/\s+$/, '');
      let ok = false;
      try {
        if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
      } catch (_) { ok = false; }
      if (!ok) ok = fallbackCopy(text);
      const old = btn.dataset.label || btn.textContent;
      btn.dataset.label = old;
      btn.textContent = ok ? 'copied ✓' : 'select & copy';
      btn.classList.toggle('is-copied', ok);
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => { btn.textContent = old; btn.classList.remove('is-copied'); }, 1700);
    });
  });

  /* 7 · provider tabs */
  const tabs = $$('.provider-tab');
  const selectTab = (tab, focus) => {
    tabs.forEach((t) => {
      const selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !selected;
    });
    if (focus) tab.focus();
  };
  tabs.forEach((tab, index) => {
    on(tab, 'click', () => selectTab(tab, false));
    on(tab, 'keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); selectTab(next, true); }
    });
  });

  /* 8 · protocol selector updates the env snippet and hint */
  const protoValue = $('#env-api-value');
  const protoHint = $('#protocol-hint');
  const hints = {
    chat: 'posts to <code>/chat/completions</code>',
    responses: 'posts to <code>/responses</code>',
    anthropic: 'posts to <code>/messages</code>',
  };
  $$('input[name="api-protocol"]').forEach((radio) => {
    on(radio, 'change', () => {
      if (!radio.checked) return;
      if (protoValue) protoValue.textContent = radio.value;
      if (protoHint && hints[radio.value]) protoHint.innerHTML = hints[radio.value];
    });
  });
})();
