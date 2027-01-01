// Voice: scrub simulated speech. Recognition time and run samples come from voice-metrics.json.
(() => {
  'use strict'
  const $ = s => document.querySelector(s)
  const scrub = $('#scrub'), paper = $('#paper'), docWindow = $('#docWindow'), clock = $('#clock')
  const wordsBox = $('#wordsBox'), spoken = $('#spoken'), chip = $('#chip'), mark = $('#mark')
  const midLabel = $('#midLabel'), runsEl = $('#runs'), evidence = $('#evidence'), docState = $('#docState')
  const MAX = 800
  const fallback = { median: 603, runs: [602, 603, 601, 611, 603], decode: [30.653, 46.011] }
  let recog = fallback.median
  let runs = fallback.runs.slice()
  let fragments = [[130, 'sc'], [250, 'scr'], [370, 'scro'], [480, 'scroll']]

  // Sound bars: a deterministic speech envelope, not audio.
  const wave = $('#wave')
  const BARS = 72
  for (let i = 0; i < BARS; i++) {
    const b = document.createElement('i')
    const x = i / (BARS - 1)
    const env = Math.sin(Math.PI * Math.min(1, x / 0.82)) ** 0.7
    const wob = 0.52 + 0.3 * Math.abs(Math.sin(i * 1.9 + 0.6)) + 0.18 * Math.abs(Math.sin(i * 0.67))
    b.style.height = Math.max(3, Math.round(env * wob * 100)) + '%'
    wave.appendChild(b)
  }
  const bars = [...wave.children]

  function setRecog(ms) {
    recog = Math.max(60, Math.min(MAX, Math.round(ms)))
    const pct = (recog / MAX) * 100
    mark.style.left = pct + '%'
    mark.style.display = 'block'
    midLabel.style.left = pct + '%'
    midLabel.textContent = recog + ' ms'
    scrub.setAttribute('aria-valuemax', String(MAX))
  }

  function paperShift() {
    const h = paper.scrollHeight - docWindow.clientHeight
    const narrow = window.matchMedia('(max-width: 520px)').matches
    return Math.max(0, h + (narrow ? 4 : 14))
  }

  function render() {
    const t = Math.max(0, Math.min(MAX, +scrub.value))
    const done = t >= recog
    document.documentElement.style.setProperty('--voice-t', t)
    clock.innerHTML = t + '<small>ms</small>'
    // partial words arrive before recognition; the measured suggestion lands at recog ms
    if (done) {
      wordsBox.classList.add('done'); wordsBox.classList.remove('listening')
      spoken.textContent = 'scroll down'
      chip.textContent = 'suggestion'
    } else {
      wordsBox.classList.remove('done'); wordsBox.classList.add('listening')
      let frag = ''
      for (const [at, text] of fragments) if (t >= at) frag = text
      spoken.textContent = frag || 'listening'
      chip.textContent = frag ? 'partial' : 'listening'
    }
    bars.forEach((b, i) => b.classList.toggle('on', (i / (BARS - 1)) * MAX <= t))
    paper.style.transform = 'translateY(' + (done ? -paperShift() : 0) + 'px)'
    docState.textContent = done ? 'Scrolled' : 'At top'
    scrub.setAttribute('aria-valuetext', t + ' milliseconds, ' + (done ? 'recognized' : 'not yet recognized'))
  }

  function applyMetrics(d) {
    if (!d || !d.median || !Array.isArray(d.samples)) return
    const sorted = d.median.onset_to_suggestion_ms
    if (typeof sorted === 'number') setRecog(sorted)
    runs = d.samples.map(s => s.onset_to_suggestion_ms).filter(n => typeof n === 'number')
    const dec = d.samples.map(s => s.decode_us / 1000).filter(n => typeof n === 'number')
    const mn = Math.min(...runs), mx = Math.max(...runs)
    const dmin = Math.min(...dec).toFixed(1), dmax = Math.max(...dec).toFixed(1)
    runsEl.innerHTML = '<b>Five runs, ms</b>' + runs.map(v => '<span' + (v === sorted ? ' class="mid"' : '') + '>' + v + '</span>').join('')
    const chip = /Apple (M\d)/.exec(d.machine || '')
    evidence.innerHTML = '<b>Measured</b> · ' + (d.version ? d.version + ' ' : '') + (chip ? chip[1] : 'M4') +
      ' probe: median <b>' + sorted + ' ms</b> to the scroll suggestion; runs <b>' + mn + '–' + mx +
      ' ms</b>, decode <b>' + dmin + '–' + dmax + ' ms</b>. Earlier fragments are illustrative.'
    mark.style.display = 'block'
    render()
  }

  scrub.addEventListener('input', render)
  document.querySelectorAll('.jump').forEach(btn => {
    btn.addEventListener('click', () => { scrub.value = btn.dataset.go; render(); scrub.focus({ preventScroll: true }) })
  })
  window.addEventListener('resize', render)
  document.addEventListener('motionchange', render)

  setRecog(recog)
  render()
  fetch('/voice-metrics.json').then(r => r.ok ? r.json() : null).then(applyMetrics).catch(() => {})
})()
