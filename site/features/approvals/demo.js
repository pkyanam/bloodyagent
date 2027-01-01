// Approvals: 15 second review ring. Confirm, cancel, or take over; the ring settles to zero when the review ends.
(() => {
  'use strict'
  const $ = s => document.querySelector(s)
  const gate = $('#gate'), draft = $('#draft'), bar = $('#ringBar'), seconds = $('#seconds'), status = $('#status')
  const confirmBtn = $('#confirm'), cancelBtn = $('#cancel'), takeBtn = $('#take')
  const DURATION = 15000
  const R = 88
  const C = 2 * Math.PI * R
  bar.style.strokeDasharray = C.toFixed(2)

  let state = 'ready'          // ready | approved | cancelled | takeover | expired
  let deadline = 0
  let raf = 0
  let settleRaf = 0
  let started = false
  let lastShown = 15
  let ringFrac = 1
  const motionOn = () => document.documentElement.dataset.motion !== 'off'

  function setRing(frac) {
    ringFrac = Math.max(0, Math.min(1, frac))
    bar.style.strokeDashoffset = (C * (1 - ringFrac)).toFixed(2)
  }

  function paint(remaining) {
    const secs = Math.max(0, Math.min(15, Math.ceil(remaining / 1000)))
    if (secs !== lastShown) { seconds.textContent = String(secs); lastShown = secs }
    const exact = Math.max(0, Math.min(1, remaining / DURATION))
    if (motionOn()) setRing(exact)
    else setRing(Math.min(1, secs / 15))
  }

  function loop() {
    if (state !== 'ready') return
    const remaining = deadline - performance.now()
    if (remaining <= 0) { expire(); return }
    paint(remaining)
    raf = requestAnimationFrame(loop)
  }

  // When a review ends, drain whatever is left of the ring to zero so it visibly stops.
  function settleRing() {
    cancelAnimationFrame(settleRaf)
    seconds.textContent = '0'
    lastShown = 0
    const from = ringFrac
    if (!motionOn() || from <= 0.001) { setRing(0); return }
    const begin = performance.now()
    const dur = 320
    const step = now => {
      const t = Math.min(1, (now - begin) / dur)
      const ease = 1 - Math.pow(1 - t, 3)
      setRing(from * (1 - ease))
      if (t < 1) settleRaf = requestAnimationFrame(step)
    }
    settleRaf = requestAnimationFrame(step)
  }

  function setButtons() {
    const ready = state === 'ready'
    confirmBtn.textContent = ready ? 'Confirm' : 'Try again'
    cancelBtn.disabled = !ready
    takeBtn.disabled = !ready
    cancelBtn.setAttribute('aria-disabled', String(!ready))
    takeBtn.setAttribute('aria-disabled', String(!ready))
  }

  function setState(next, message, secondsLeft) {
    state = next
    gate.dataset.state = next
    status.textContent = message
    setButtons()
    if (typeof secondsLeft === 'number') { seconds.textContent = String(secondsLeft); lastShown = secondsLeft }
  }

  function stop() {
    cancelAnimationFrame(raf)
    raf = 0
    cancelAnimationFrame(settleRaf)
    settleRaf = 0
  }

  function begin() {
    stop()
    deadline = performance.now() + DURATION
    setState('ready', 'Press Return to send?')
    setRing(1)
    seconds.textContent = '15'
    lastShown = 15
    raf = requestAnimationFrame(loop)
  }

  function approve() {
    if (state !== 'ready') return
    stop()
    setState('approved', 'Approved once. Sent in demo.', 0)
    settleRing()
  }

  function cancel() {
    if (state !== 'ready') return
    stop()
    setState('cancelled', 'Cancelled. Draft kept.', 0)
    settleRing()
  }

  function takeover() {
    if (state !== 'ready') return
    stop()
    setState('takeover', 'Paused. You took over. Draft kept.', 0)
    settleRing()
  }

  function expire() {
    stop()
    setRing(0)
    setState('expired', 'Expired. Draft kept.', 0)
  }

  confirmBtn.addEventListener('click', () => {
    if (state === 'ready') approve()
    else begin()
  })
  cancelBtn.addEventListener('click', cancel)
  takeBtn.addEventListener('click', takeover)

  draft.addEventListener('pointermove', () => {
    if (state === 'ready') takeover()
  })
  draft.addEventListener('pointerdown', () => {
    if (state === 'ready') takeover()
  })
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state === 'ready' && !e.defaultPrevented) cancel()
  })
  document.addEventListener('motionchange', () => {
    if (state === 'ready') paint(deadline - performance.now())
  })

  // Start the 15 seconds when the demo first comes into view.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (en.isIntersecting && !started) { started = true; io.disconnect(); begin() }
      }
    }, { threshold: 0.35 })
    io.observe(gate)
  } else { started = true; begin() }

  setState('ready', 'Press Return to send?')
  setRing(1)
})()
