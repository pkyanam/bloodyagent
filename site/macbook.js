// bloodyagent notebook demo: a proportioned 13.6-inch MacBook Air (1280 x 832
// logical points) with the measured notch and the real panel geometry.
// Only this file and macbook.css are new. Simulated locally; no network calls.
(() => {
  'use strict'

  const I = {
    drop: '<svg viewBox="0 0 58 80" aria-hidden="true"><path d="M26 3Q29 -2 32 3L53 36A28 28 0 1 1 5 36Z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.05 12.04c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.1-2.01-3.77-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84s2.01.84 3.39.81c1.4-.02 2.29-1.27 3.15-2.52.99-1.44 1.4-2.84 1.42-2.91-.03-.01-2.73-1.05-2.76-4.15zM14.43 4.37c.72-.87 1.2-2.08 1.07-3.29-1.03.04-2.28.69-3.02 1.56-.67.77-1.25 2-1.09 3.18 1.15.09 2.32-.58 3.04-1.45z"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.6C5.5 7.2 8.6 6 12 6s6.5 1.2 9 3.6M6 13c1.7-1.6 3.7-2.4 6-2.4s4.3.8 6 2.4M9 16.3c.9-.8 1.9-1.2 3-1.2s2.1.4 3 1.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="19" r="1.15" fill="currentColor"/></svg>',
    battery: '<svg viewBox="0 0 27 14" aria-hidden="true"><rect x=".8" y=".8" width="21.4" height="12.4" rx="3.6" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/><rect x="2.6" y="2.6" width="15.8" height="8.8" rx="2.1" fill="currentColor"/><path d="M24 4.6c1.2.4 1.2 4.4 0 4.8V4.6Z" fill="currentColor" opacity=".55"/></svg>',
    control: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="3.5" width="19" height="7.4" rx="3.7"/><rect x="2.5" y="13.1" width="19" height="7.4" rx="3.7"/></g><circle cx="7.4" cy="7.2" r="1.8" fill="currentColor"/><circle cx="16.6" cy="16.8" r="1.8" fill="currentColor"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6L21 21"/></g></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    forward: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></g><circle cx="12" cy="16" r="1.4" fill="currentColor"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"/></g></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    tabs: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="7" width="13" height="13" rx="3"/><path d="M8 7V5.5A2.5 2.5 0 0 1 10.5 3h8A2.5 2.5 0 0 1 21 5.5v8a2.5 2.5 0 0 1-2.5 2.5H17"/></g></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.5 3v5.4c0 4.6-3 8.2-7.5 9.6-4.5-1.4-7.5-5-7.5-9.6V6L12 3Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.6" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1.6" fill="currentColor"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M5 4.5h8.5A2.5 2.5 0 0 1 16 7v3.5a2.5 2.5 0 0 1-2.5 2.5H10l-3.8 3.2V13H5a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 5 4.5Z"/><path d="M18.5 8.5H19a2.5 2.5 0 0 1 2.5 2.5v3.5A2.5 2.5 0 0 1 19 17h-.6v2.6L15 17"/></g></svg>',
    gear: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M9.405 1.05c-.413-1.4-2.397-1.4-2.81 0l-.1.34a1.464 1.464 0 0 1-2.105.872l-.31-.17c-1.283-.698-2.686.705-1.987 1.987l.169.311c.446.82.023 1.841-.872 2.105l-.34.1c-1.4.413-1.4 2.397 0 2.81l.34.1a1.464 1.464 0 0 1 .872 2.105l-.17.31c-.698 1.283.705 2.686 1.987 1.987l.311-.169a1.464 1.464 0 0 1 2.105.872l.1.34c.413 1.4 2.397 1.4 2.81 0l.1-.34a1.464 1.464 0 0 1 2.105-.872l.31.17c1.283.698 2.686-.705 1.987-1.987l-.169-.311a1.464 1.464 0 0 1 .872-2.105l.34-.1c1.4-.413 1.4-2.397 0-2.81l-.34-.1a1.464 1.464 0 0 1-.872-2.105l.17-.31c.698-1.283-.705-2.686-1.987-1.987l-.311.169a1.464 1.464 0 0 1-2.105-.872l-.1-.34zM8 10.93a2.929 2.929 0 1 1 0-5.86 2.929 2.929 0 0 1 0 5.858z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    dismiss: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="currentColor"/><path d="M9.1 9.1l5.8 5.8M14.9 9.1l-5.8 5.8" fill="none" stroke="#1a181b" stroke-width="1.8" stroke-linecap="round"/></svg>',
    replay: '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M14 8a6 6 0 1 1-2-4L14 6M14 1V6H9"/></svg>',
    pointer: '<svg class="pointer" viewBox="0 0 37 48" aria-hidden="true"><path d="M2 2L34 29H20L27 42L20 46L13 32L2 43Z" fill="#f52a44" stroke="#fff" stroke-width="2"/></svg>'
  }

  const MENU = ['Safari', 'File', 'Edit', 'View', 'History', 'Bookmarks', 'Window', 'Help']
  const BARS = [0, 1, 2, 3, 4, 5].map(i => `<i style="--i:${i}"></i>`).join('')

  function clockText() {
    try {
      return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        .format(new Date()).replace(/,/g, '').replace(/\s+/g, ' ')
    } catch {
      return 'Thu Dec 31  9:41 AM'
    }
  }

  function markup() {
    const menuLeft = MENU.map(name => `<span${name === 'Safari' ? ' class="mb-appname"' : ''}>${name}</span>`).join('')
    return `
    <div class="mb-computer">
      <div class="mb-lid">
        <div class="mb-screen">
          <div class="mb-wall" aria-hidden="true"></div>
          <div class="mb-notch" aria-hidden="true"></div>

          <div class="mb-menubar" aria-hidden="true">
            <div class="mb-menu-left">
              <span class="mb-apple">${I.apple}</span>${menuLeft}
            </div>
            <div class="mb-menu-right">
              <span class="mb-status mb-wifi">${I.wifi}</span>
              <span class="mb-battery">${I.battery}<span>84%</span></span>
              <span class="mb-status">${I.search}</span>
              <span class="mb-status">${I.control}</span>
              <span class="mb-time">${clockText()}</span>
            </div>
          </div>

          <div class="mb-browser" aria-hidden="true">
            <div class="mb-toolbar">
              <span class="mb-lights"><i></i><i></i><i></i></span>
              <span class="mb-nav"><span>${I.back}</span><span class="mb-off">${I.forward}</span></span>
              <span class="mb-url">${I.lock}<span>fieldnotes.local/rainier</span></span>
              <span class="mb-tbacts"><span class="mb-tb-opt">${I.share}</span><span>${I.plus}</span><span class="mb-tb-opt">${I.tabs}</span></span>
            </div>
            <div class="mb-viewport">
              <div class="paper">
                <article class="fn fn-one">
                  <div class="fn-head"><span>Field notes&nbsp; /&nbsp; 01</span><span>Cascade Range · Washington</span></div>
                  <div class="fn-copy">
                    <span class="fn-rule"></span>
                    <strong class="fn-title">Mount Rainier</strong>
                    <p class="fn-dek">A profile of the mountain,<br>drawn from the notes.</p>
                  </div>
                  <div class="fn-meta"><span>46°51′ N</span><span>121°45′ W</span></div>
                  <div class="mount fn-mount"></div>
                </article>
                <article class="fn fn-two">
                  <div class="fn-head"><span>Field notes&nbsp; /&nbsp; 02</span><span>Elevation</span></div>
                  <div class="fn-copy">
                    <span class="fn-rule"></span>
                    <strong class="fn-title">14,410 feet</strong>
                    <p class="fn-metres">4,392 m above sea level</p>
                  </div>
                  <div class="fn-foot"><span>Mount Rainier</span><span>Summit elevation</span></div>
                  <div class="mount fn-mount"></div>
                </article>
              </div>
              <div class="mb-scroll"><i></i></div>
            </div>
          </div>

          <div class="reply">
            <div class="reply-top">
              <b>Task completed</b>
              <span class="reply-src">DeepSeek · Field notes / 02</span>
              <span class="reply-x">${I.dismiss}</span>
            </div>
            <p>The field notes give the elevation as 4,392 m above sea level (listed as 14,410 feet).</p>
          </div>

          <div class="mb-panel">
            <div class="mb-notchrow">
              <span class="mb-mark">${I.drop}</span>
              <span class="mb-bars">${BARS}</span>
            </div>
            <div class="mb-body">
              <div class="mb-glow"></div>
              <span class="mb-head mb-h0">Listening…</span>
              <span class="mb-head mb-h1">Looking at your screen…</span>
              <span class="mb-head mb-h2">Done · listening</span>
              <p class="mb-detail"><span id="phrase" aria-live="polite">Find the elevation</span></p>
              <span class="mb-mode">${I.shield}<span>Try practice</span></span>
              <span class="mb-start">${I.pause}<span>Pause control</span></span>
              <span class="mb-shortcut"><span>⌃ ⌥ Space</span></span>
              <span class="mb-ico mb-chat">${I.chat}</span>
              <span class="mb-ico mb-gear">${I.gear}</span>
              <span class="mb-ico mb-close">${I.close}</span>
            </div>
          </div>

          <i class="mb-cam"></i>
          ${I.pointer}
          <button id="again" type="button" aria-label="Replay demo" title="Replay demo">${I.replay}</button>
        </div>
      </div>
      <div class="mb-hinge" aria-hidden="true"></div>
      <div class="mb-base" aria-hidden="true"></div>
    </div>`
  }

  let mac = null
  let pending = null

  function setPhase(step) {
    step = Number(step)
    step = step === 2 ? 2 : step === 1 ? 1 : 0
    if (!mac) { pending = step; return step }
    pending = null
    mac.dataset.phase = String(step)
    return step
  }

  function init() {
    mac = document.getElementById('mac')
    if (!mac) return
    const terrain = mac.querySelector('#terrain')
    const storedMount = [...mac.querySelectorAll('.mount')].map(el => el.style.backgroundImage).find(v => v && v !== 'none')
    mac.innerHTML = markup()

    if (storedMount) mac.querySelectorAll('.mount').forEach(el => { el.style.backgroundImage = storedMount })

    const screen = mac.querySelector('.mb-screen')
    if (terrain) {
      terrain.removeAttribute('style')
      screen.prepend(terrain)
    } else {
      const canvas = document.createElement('canvas')
      canvas.id = 'terrain'
      canvas.width = 1460
      canvas.height = 620
      canvas.setAttribute('aria-hidden', 'true')
      screen.prepend(canvas)
    }

    const time = mac.querySelector('.mb-time')
    if (time) {
      const tick = () => { time.textContent = clockText() }
      tick()
      window.setInterval(tick, 30000)
    }

    const classPhase = () => mac.classList.contains('ask') ? 2 : mac.classList.contains('down') ? 1 : 0
    let lastClass = classPhase()
    setPhase(pending === null ? lastClass : pending)
    pending = null

    new MutationObserver(() => {
      const next = classPhase()
      if (next === lastClass) return
      lastClass = next
      setPhase(next)
    }).observe(mac, { attributes: true, attributeFilter: ['class'] })
  }

  window.notchDemoPhase = setPhase
  if (document.getElementById('mac')) init()
  else document.addEventListener('DOMContentLoaded', init, { once: true })
})()
