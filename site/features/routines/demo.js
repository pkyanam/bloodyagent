// Routines: turn a clock or fire an event, fill the queue, and show the matching real CLI command.
(() => {
  'use strict'
  const $ = s => document.querySelector(s)
  const face = $('#face'), hand = $('#hand'), ticks = $('#ticks'), marks = $('#marks')
  const intervalName = $('#intervalName'), intervalSecs = $('#intervalSecs')
  const wind = $('#wind'), fire = $('#fire'), daemon = $('#daemon')
  const cmdLabel = $('#cmdLabel'), cmdText = $('#cmdText'), copyBtn = $('#copy')
  const jobsEl = $('#jobs'), qCount = $('#qCount')
  const clockPanel = $('#clockPanel'), eventPanel = $('#eventPanel')
  const savedEvery = $('#savedEvery')
  const modeBtns = [...document.querySelectorAll('[data-mode]')]

  const DETENTS = [
    { label: '1 min', full: '1 minute', secs: 60 },
    { label: '5 min', full: '5 minutes', secs: 300 },
    { label: '15 min', full: '15 minutes', secs: 900 },
    { label: '1 hour', full: '1 hour', secs: 3600 },
    { label: '6 hours', full: '6 hours', secs: 21600 },
    { label: '1 day', full: '1 day', secs: 86400 },
    { label: '3 days', full: '3 days', secs: 259200 },
    { label: '1 week', full: '1 week', secs: 604800 }
  ]
  const PROMPT = { every: 'Summarize recent decisions', on: 'List outstanding design questions' }
  let idx = 7
  let mode = 'clock'
  let seq = 420
  let handled = 0
  let queue = [{ id: 418, agent: 'ivy', text: PROMPT.every, rule: 'every weekly' }]

  // dial marks
  for (let i = 0; i < 60; i++) {
    const a = (i * 6) * Math.PI / 180
    const big = i % 5 === 0
    const r1 = big ? 75 : 79, r2 = 83
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'line')
    el.setAttribute('x1', (100 + Math.sin(a) * r1).toFixed(1)); el.setAttribute('y1', (100 - Math.cos(a) * r1).toFixed(1))
    el.setAttribute('x2', (100 + Math.sin(a) * r2).toFixed(1)); el.setAttribute('y2', (100 - Math.cos(a) * r2).toFixed(1))
    el.setAttribute('class', big ? 'mark-hr' : 'mark-min')
    marks.append(el)
  }
  const tickBtns = DETENTS.map((d, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = d.label
    b.setAttribute('aria-label', 'Every ' + d.full)
    const a = (i * 45) * Math.PI / 180
    b.style.left = (50 + 41 * Math.sin(a)).toFixed(2) + '%'
    b.style.top = (50 - 41 * Math.cos(a)).toFixed(2) + '%'
    b.addEventListener('click', () => { setIdx(i); })
    ticks.append(b)
    return b
  })

  function command(label, text) {
    cmdLabel.textContent = label
    cmdText.textContent = text
    copyBtn.classList.remove('done')
    copyBtn.textContent = 'Copy'
  }

  function everyCommand() {
    return 'bloody routine every weekly ivy ' + DETENTS[idx].secs + " '" + PROMPT.every + "'"
  }
  function onCommand() {
    return "bloody routine on review ivy draft '" + PROMPT.on + "'"
  }

  function setIdx(i) {
    idx = (i + DETENTS.length) % DETENTS.length
    const d = DETENTS[idx]
    hand.setAttribute('transform', 'rotate(' + (idx * 45) + ' 100 100)')
    intervalName.textContent = d.full
    intervalSecs.textContent = String(d.secs)
    wind.textContent = 'Let ' + d.full + ' pass'
    if (savedEvery) savedEvery.textContent = 'ivy · every ' + d.secs + ' s'
    face.setAttribute('aria-valuenow', String(idx))
    face.setAttribute('aria-valuetext', 'Every ' + d.full + ', ' + d.secs + ' seconds')
    tickBtns.forEach((b, n) => {
      b.classList.toggle('on', n === idx)
      b.setAttribute('aria-pressed', String(n === idx))
    })
    if (mode === 'clock') command('Save the routine', everyCommand())
  }

  function renderQueue(freshId) {
    jobsEl.textContent = ''
    if (!queue.length) {
      const li = document.createElement('li')
      li.className = 'empty'
      li.textContent = 'Queue is empty. Let time pass or fire the event.'
      jobsEl.append(li)
    } else {
      const shown = queue.slice(0, 8)
      shown.forEach(j => {
        const li = document.createElement('li')
        const id = document.createElement('span'); id.className = 'jid'; id.textContent = '#' + j.id
        const text = document.createElement('span'); text.className = 'jtext'; text.textContent = j.text
        const meta = document.createElement('span'); meta.className = 'jmeta'; meta.textContent = j.agent + ' · ' + j.rule
        li.append(id, text, meta)
        if (j.id === freshId) li.classList.add('fresh')
        jobsEl.append(li)
      })
      if (queue.length > 8) {
        const more = document.createElement('li')
        more.className = 'empty'
        more.textContent = '+' + (queue.length - 8) + ' more waiting'
        jobsEl.append(more)
      }
    }
    qCount.textContent = queue.length + ' pending' + (handled ? ' · ' + handled + ' handled' : '')
    daemon.disabled = !queue.length
    jobsEl.scrollTop = jobsEl.scrollHeight
  }

  function enqueue(agent, text, rule) {
    seq += 1
    queue.push({ id: seq, agent, text, rule })
    renderQueue(seq)
  }

  function setMode(next) {
    mode = next
    modeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === next)))
    clockPanel.hidden = next !== 'clock'
    eventPanel.hidden = next !== 'event'
    if (next === 'clock') {
      setIdx(idx)
    } else {
      command('Save the routine', onCommand())
    }
  }

  // Dial: click/drag on the face maps the pointer angle to a detent.
  function angleToIdx(e) {
    const r = face.getBoundingClientRect()
    const x = e.clientX - (r.left + r.width / 2)
    const y = e.clientY - (r.top + r.height / 2)
    const deg = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360
    return Math.round(deg / 45) % 8
  }
  let dragging = false
  face.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return
    dragging = true
    try { face.setPointerCapture(e.pointerId) } catch (err) {}
    setIdx(angleToIdx(e))
  })
  face.addEventListener('pointermove', e => {
    if (!dragging) return
    setIdx(angleToIdx(e))
  })
  function stopDrag(e) {
    if (!dragging) return
    dragging = false
    try { face.releasePointerCapture(e.pointerId) } catch (err) {}
  }
  face.addEventListener('pointerup', stopDrag)
  face.addEventListener('pointercancel', stopDrag)
  face.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setIdx(idx + 1) }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setIdx(idx - 1) }
    else if (e.key === 'Home') { e.preventDefault(); setIdx(0) }
    else if (e.key === 'End') { e.preventDefault(); setIdx(7) }
    else if (e.key === 'PageUp') { e.preventDefault(); setIdx(idx + 2) }
    else if (e.key === 'PageDown') { e.preventDefault(); setIdx(idx - 2) }
  })

  modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)))

  wind.addEventListener('click', () => {
    enqueue('ivy', PROMPT.every, 'every weekly')
    command('One period later: check due work', 'bloody daemon --once')
  })
  fire.addEventListener('click', () => {
    enqueue('ivy', PROMPT.on, 'on review')
    command('Fire the local event', 'bloody emit draft')
  })
  daemon.addEventListener('click', () => {
    if (!queue.length) return
    queue.shift()
    handled += 1
    renderQueue(-1)
    command('Process at most one job', 'bloody daemon --once')
  })

  copyBtn.addEventListener('click', async () => {
    const text = cmdText.textContent
    let ok = false
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true }
    } catch (err) {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'; ta.style.opacity = '0'
        document.body.append(ta); ta.select()
        ok = document.execCommand('copy')
        ta.remove()
      } catch (err) {}
    }
    copyBtn.classList.toggle('done', ok)
    copyBtn.textContent = ok ? 'Copied' : 'Select and copy'
    setTimeout(() => { copyBtn.classList.remove('done'); copyBtn.textContent = 'Copy' }, 1800)
  })

  setIdx(idx)
  setMode('clock')
  renderQueue(-1)
})()
