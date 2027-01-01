// Guarded fallback for the shared motion toggle. If kit.js binds its own
// [data-motion-toggle] click handler, the state changes before this microtask
// runs and this does nothing. If not, it calls window.Motion.toggle().
(() => {
  'use strict'
  if (!window.Motion) return
  document.addEventListener('click', e => {
    const btn = e.target && e.target.closest && e.target.closest('[data-motion-toggle]')
    if (!btn) return
    const now = document.documentElement.dataset.motion
    queueMicrotask(() => {
      if (document.documentElement.dataset.motion === now) window.Motion.toggle()
    })
  })
})()
