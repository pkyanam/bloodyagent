// Teammates: drag the task card (or press Pass) and show exactly which context travels.
(() => {
  'use strict'
  const $ = s => document.querySelector(s)
  const task = $('#task'), passBtn = $('#pass'), grid = $('#grid')
  const slots = { atlas: $('[data-slot="atlas"]'), ivy: $('[data-slot="ivy"]') }
  const people = document.querySelectorAll('.person')
  const slipEls = [...document.querySelectorAll('.slip')]
  const crosses = $('#crosses'), stays = $('#stays')
  const mTag = $('#mTag'), mTitle = $('#mTitle'), mNote = $('#mNote'), crossTitle = $('#crossTitle'), stayTitle = $('#stayTitle')
  const taskWhere = $('#taskWhere'), taskFrom = $('#taskFrom')

  const peopleData = {
    atlas: { name: 'Atlas', role: 'Personal assistant', notes: [['tone', 'direct'], ['outline', 'three chapters']] },
    ivy: { name: 'Ivy', role: 'Design reviewer', notes: [['style', 'Prefer concrete examples']] }
  }
  const shared = [['project', 'We are building a field guide']]
  const request = 'Review the title'

  // holder: whose slot holds the card. from/to: the handoff shown in the manifest.
  const state = { holder: 'atlas', from: 'atlas', to: 'ivy', handed: false }
  const motionOn = () => document.documentElement.dataset.motion !== 'off'

  function addLine(ul, label, value) {
    const li = document.createElement('li')
    const b = document.createElement('b')
    b.textContent = label
    const span = document.createElement('span')
    span.textContent = value
    li.append(b, span)
    ul.append(li)
  }

  function render() {
    const to = state.to, from = state.from
    const pTo = peopleData[to], pFrom = peopleData[from]
    mTag.textContent = state.handed ? 'Handed off' : 'Next handoff'
    mTitle.textContent = pFrom.name + ' → ' + pTo.name
    mNote.textContent = state.handed
      ? 'Only these parts reached ' + pTo.name + '.'
      : 'Drag the card to ' + pTo.name + ', or press Pass to ' + pTo.name + '.'
    crossTitle.textContent = pTo.name + ' receives'
    stayTitle.textContent = 'Stays with ' + pFrom.name

    crosses.textContent = ''
    addLine(crosses, 'Teammate', '@' + to + ' · Role: “' + pTo.role + '”')
    for (const [k, v] of pTo.notes) addLine(crosses, 'Memory ' + k, '“' + v + '” · ' + pTo.name + '’s note')
    for (const [k, v] of shared) addLine(crosses, 'Memory ' + k, '“' + v + '” · shared')
    addLine(crosses, 'Recent', 'Up to 12 messages from ' + pTo.name + '’s chat')
    addLine(crosses, 'Request', '“' + request + '”')
    addLine(crosses, 'Handed off by', '@' + from)

    stays.textContent = ''
    for (const [k, v] of pFrom.notes) addLine(stays, 'Memory ' + k, '“' + v + '” · ' + pFrom.name + '’s note')
    addLine(stays, 'Conversation', pFrom.name + '’s messages stay in ' + pFrom.name + '’s chat')

    people.forEach(p => {
      const who = p.dataset.who
      p.dataset.holder = String(who === state.holder)
    })
    passBtn.firstChild.textContent = 'Pass to ' + peopleData[state.holder === 'atlas' ? 'ivy' : 'atlas'].name + ' '
    taskWhere.textContent = 'On ' + peopleData[state.holder].name
    taskFrom.textContent = state.handed ? 'Handed off by @' + state.from : 'Ask from ' + state.from
    passBtn.setAttribute('aria-label', passBtn.textContent.trim() + ' (task on ' + peopleData[state.holder].name + ')')

    slipEls.forEach(slip => {
      const owner = slip.dataset.owner
      const em = slip.querySelector('em')
      slip.classList.remove('is-in', 'is-out')
      if (owner === 'shared') { em.textContent = 'shared'; return }
      if (owner === to) { slip.classList.add('is-in'); em.textContent = owner === state.holder && state.handed ? 'in context' : 'in context' }
      else { slip.classList.add('is-out'); em.textContent = 'stays private' }
    })
  }

  function moveTask() {
    const dest = slots[state.holder]
    if (task.parentElement !== dest) dest.append(task)
    Object.keys(slots).forEach(k => { slots[k].dataset.active = String(k === state.holder) })
  }

  function flip(oldRect, mutate) {
    mutate()
    const newRect = task.getBoundingClientRect()
    if (!motionOn() || !oldRect || !newRect.width) return
    const dx = oldRect.left - newRect.left, dy = oldRect.top - newRect.top
    if (Math.abs(dx) + Math.abs(dy) < 1) return
    task.style.transition = 'none'
    task.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
    void task.offsetWidth
    task.style.transition = ''
    task.style.transform = ''
  }

  function pass() {
    if (task.classList.contains('dragging')) return
    const oldRect = task.getBoundingClientRect()
    state.from = state.holder
    state.holder = state.holder === 'atlas' ? 'ivy' : 'atlas'
    state.to = state.holder
    state.handed = true
    flip(oldRect, () => { moveTask(); render() })
  }

  // ----- drag (pointer events: mouse, pen and touch) -----
  let drag = null
  task.addEventListener('pointerdown', e => {
    if (e.target.closest('.pass')) return
    if (e.button !== undefined && e.button !== 0) return
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, target: null }
    try { task.setPointerCapture(e.pointerId) } catch (err) {}
  })
  task.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true
      task.classList.add('dragging')
    }
    if (!drag.moved) return
    e.preventDefault()
    task.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + Math.max(-4, Math.min(4, dx / 34)) + 'deg)'
    const other = peopleData[state.holder === 'atlas' ? 'ivy' : 'atlas']
    const col = document.querySelector('.person[data-who="' + (state.holder === 'atlas' ? 'ivy' : 'atlas') + '"]')
    const r = col.getBoundingClientRect()
    const inside = e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12
    drag.target = inside ? col : null
    people.forEach(p => { p.dataset.drop = inside && p === col ? 'on' : 'off' })
  })
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return
    const d = drag
    drag = null
    people.forEach(p => { p.dataset.drop = 'off' })
    if (!d.moved) return
    if (d.target) {
      const droppedRect = task.getBoundingClientRect()
      task.classList.remove('dragging')
      task.style.transform = ''
      state.from = state.holder
      state.holder = state.holder === 'atlas' ? 'ivy' : 'atlas'
      state.to = state.holder
      state.handed = true
      flip(droppedRect, () => { moveTask(); render() })
      passBtn.focus({ preventScroll: true })
    } else {
      task.classList.remove('dragging')
      task.style.transform = ''
    }
  }
  task.addEventListener('pointerup', endDrag)
  task.addEventListener('pointercancel', endDrag)
  passBtn.addEventListener('click', pass)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drag) { drag = null; task.classList.remove('dragging'); task.style.transform = ''; people.forEach(p => { p.dataset.drop = 'off' }) }
  })
  document.addEventListener('motionchange', () => { task.style.transition = '' })

  moveTask()
  render()
})()
