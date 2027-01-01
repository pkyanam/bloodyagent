// Sight: scrub or play five simulated frames. Replies are an illustration of the MiMo -> DeepSeek split.
(() => {
  'use strict'
  const $ = s => document.querySelector(s)
  const frames = [...document.querySelectorAll('.frame')]
  const strip = $('#strip')
  const range = $('#time'), out = $('#timeOut'), playBtn = $('#play')
  const mimo = $('#mimo'), mimoMeta = $('#mimoMeta'), kind = $('#kind'), action = $('#action'), why = $('#why')

  const data = [
    {
      mimo: 'One frame. An invoices list is open. The Export button sits at the bottom right.',
      kind: 'click', action: 'Click Export', why: 'Start the export.'
    },
    {
      mimo: 'The Export button now reads “Exporting…” with a spinner. No toast is visible.',
      kind: 'wait', action: 'Wait', why: 'Export is still running.'
    },
    {
      mimo: 'The Export button changed from “Exporting…” back to Export. A red toast appeared at the bottom: “Export failed. Disk full.”',
      kind: 'answer', action: 'Export failed. Disk full.', why: 'Read the toast and stop.'
    },
    {
      mimo: 'The toast is still visible: “Export failed. Disk full.” Nothing else changed.',
      kind: 'answer', action: 'Export failed. Disk full.', why: 'The toast is still on screen.'
    },
    {
      mimo: 'The toast that said “Export failed. Disk full.” has vanished. The invoice list is unchanged.',
      kind: 'answer', action: 'Export failed. Disk full.', why: 'This frame has no toast. MiMo’s text says it appeared earlier and vanished, so the failure still counts.'
    }
  ]

  let cur = 2
  let timer = 0
  const times = ['0.0', '0.4', '0.8', '1.2', '1.6']
  const motionOn = () => document.documentElement.dataset.motion !== 'off'

  function render() {
    frames.forEach((f, i) => {
      f.classList.toggle('on', i === cur)
      f.classList.toggle('future', i > cur)
      f.setAttribute('aria-pressed', String(i === cur))
    })
    range.value = String(cur)
    range.setAttribute('aria-valuetext', 'Time ' + times[cur] + ' seconds, ' + (cur + 1) + ' of 5 frames')
    out.textContent = 't = ' + times[cur] + ' s · ' + (cur + 1) + ' of 5 frames'
    const d = data[cur]
    mimo.textContent = d.mimo
    mimoMeta.textContent = 'Frames 1–' + (cur + 1) + ' · plain text · no action schema'
    kind.textContent = d.kind
    action.textContent = d.action
    why.textContent = d.why
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = 0 }
    playBtn.setAttribute('aria-pressed', 'false')
    playBtn.textContent = motionOn() ? (cur === 4 ? 'Play again' : 'Play film') : 'Next frame'
  }

  function center(i, smooth) {
    const f = frames[i]
    if (!f || !strip) return
    const left = f.offsetLeft - (strip.clientWidth - f.offsetWidth) / 2
    const x = Math.max(0, left)
    if (smooth && motionOn() && strip.scrollTo) strip.scrollTo({ left: x, behavior: 'smooth' })
    else strip.scrollLeft = x
  }

  function set(i) {
    cur = Math.max(0, Math.min(4, i))
    render()
    center(cur, true)
  }

  function play() {
    if (!motionOn()) { stop(); set((cur + 1) % 5); return }
    if (timer) { stop(); return }
    if (cur === 4) { cur = 0; render() }
    playBtn.setAttribute('aria-pressed', 'true')
    playBtn.textContent = 'Stop film'
    timer = setInterval(() => {
      if (cur >= 4) { stop(); return }
      cur += 1
      render()
    }, 1150)
  }

  frames.forEach(f => f.addEventListener('click', () => { stop(); set(+f.dataset.i) }))
  range.addEventListener('input', () => { stop(); set(+range.value) })
  playBtn.addEventListener('click', play)
  document.addEventListener('motionchange', () => { stop() })
  range.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation()
  })

  render()
  center(cur, false)
  stop()
  window.addEventListener('resize', () => center(cur, false))
})()
