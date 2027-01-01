(()=>{
'use strict'
const root = document.documentElement
const path = normalize(location.pathname)
const drop ='<svg aria-hidden="true" viewBox="0 0 58 80"><path d="M26 3Q29 -2 32 3L53 36A28 28 0 1 1 5 36Z"/></svg>'
const out ='<svg class="icon" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13L13 3M4 3H13V12"/></svg>'
const down ='<svg class="icon" aria-hidden="true" viewBox="0 0 16 16"><path d="M8 1V14M2 8L8 14L14 8"/></svg>'
const FEATURES =[
['voice','Voice','Speak a goal. Hex listens on your Mac.'],
['sight','Sight','Reads the screen, one frame per step.'],
['teammates','Teammates','Named agents with shared memory.'],
['approvals','Approvals','You confirm clicks, typing and Return.'],
['routines','Routines','Scheduled runs, headless on Linux.']
]
function normalize(p){
p =(p ||'/').replace(/\/index\.html$/,'/')
if (!p.startsWith('/')) p ='/'+ p
return p
}
const cur ={
home:path ==='/'|| path ==='/index.html',
features:path.startsWith('/features'),
feature:name => path ==='/features/'+ name +'/'|| path ==='/features/'+ name,
docs:path.startsWith('/docs'),
compare:path ==='/compare.html',
field:path ==='/field-notes.html'
}
function navMarkup(){
const featureLinks = FEATURES.map(([slug,name,note],i)=>
`<a href="/features/${slug}/"${cur.feature(slug) ? ' aria-current="page"' : ''}><b>0${i + 1}</b><span><strong>${name}</strong><small>${note}</small></span><em aria-hidden="true">→</em></a>`
).join('')
return `
<header class="site-head">
<nav class="site-nav" aria-label="Main">
<a class="nav-brand" href="/" aria-label="bloodyagent home"${cur.home ? ' aria-current="page"' : ''}>${drop}<span>bloodyagent</span></a>
<div class="nav-links" id="site-menu">
<div class="nav-more">
<button type="button" class="nav-more-btn${cur.features ? ' is-current' : ''}" aria-expanded="false" aria-controls="nav-feature-menu">Features<svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button>
<div class="nav-menu-panel" id="nav-feature-menu" hidden>${featureLinks}</div>
</div>
<a href="/docs/"${cur.docs ? ' aria-current="page"' : ''}>Docs</a>
<a href="/compare.html"${cur.compare ? ' aria-current="page"' : ''}>vs Skydive</a>
<a href="https://github.com/pkyanam/bloodyagent" rel="noopener">GitHub</a>
<button type="button" class="motion-btn" data-motion-toggle aria-pressed="false" aria-label="Pause motion"><i aria-hidden="true"></i><span class="mt-long">Pause motion</span><span class="mt-short" aria-hidden="true">Motion</span></button>
</div>
<a class="nav-dl" href="/#install">Download ${down}</a>
<button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-menu"><i aria-hidden="true"></i><span>Menu</span></button>
</nav>
</header>`
}
function footMarkup(){
return `
<footer class="site-foot">
<div class="foot-brand">
<a class="nav-brand" href="/" aria-label="bloodyagent home">${drop}<span>bloodyagent</span></a>
<p>Give your Mac a goal by voice. Built in <a class="textlink" href="https://blood-lang.org" rel="noopener">Blood</a>.</p>
</div>
<div class="foot-cols">
<div>
<h2>Features</h2>
<ul>${FEATURES.map(([slug, name]) => `<li><a href="/features/${slug}/">${name}</a></li>`).join('')}</ul>
</div>
<div>
<h2>Read</h2>
<ul>
<li><a href="/docs/">Docs</a></li>
<li><a href="/compare.html">vs Skydive</a></li>
<li><a href="/field-notes.html">Field notes</a></li>
</ul>
</div>
<div>
<h2>Get</h2>
<ul>
<li><a href="/#install">Download</a></li>
<li><a href="https://github.com/pkyanam/bloodyagent" rel="noopener">GitHub ${out}</a></li>
<li><a href="/LICENSE">MIT</a></li>
<li><a href="/THIRD-PARTY.md">Credits</a></li>
</ul>
</div>
</div>
<div class="foot-base">
<span>Early alpha. macOS app, Linux CLI headless.</span>
<span><a href="https://github.com/pkyanam/bloodyagent/releases/tag/v0.3.0" rel="noopener">Mac 0.3.0</a> · <a href="https://github.com/pkyanam/bloodyagent/releases/tag/v0.3.0" rel="noopener">Mac CLI 0.3.0</a> · <a href="https://github.com/pkyanam/bloodyagent/releases/tag/v0.2.0" rel="noopener">Linux CLI 0.2.0</a></span>
</div>
</footer>`
}
const KEY ='bloody.motion'
const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)'):{matches:false}
const store ={
get(){try {return localStorage.getItem(KEY)} catch (e){return null}},
set(v){try {localStorage.setItem(KEY,v)} catch (e){}}
}
let saved = store.get()
let state = saved ==='on'|| saved ==='off'? saved:(mq.matches ?'off':'on')
function applyMotion(announce){
root.dataset.motion = state
document.querySelectorAll('[data-motion-toggle]').forEach(b =>{
const paused = state ==='off'
b.setAttribute('aria-pressed',String(paused))
b.setAttribute('aria-label',paused ?'Resume motion':'Pause motion')
const l = b.querySelector('.mt-long'),s = b.querySelector('.mt-short')
if (l) l.textContent = paused ?'Resume motion':'Pause motion'
if (s) s.textContent = paused ?'Motion off':'Motion'
})
document.dispatchEvent(new CustomEvent('motionchange',{detail:{motion:state,announce:!!announce}}))
}
function setMotion(on,save = true){
const next = on === false || on ==='off'?'off':'on'
if (save) store.set(next)
state = next
applyMotion(true)
}
function toggleMotion(){setMotion(state ==='on'?'off':'on')}
function boot(){
const body = document.body
if (!body) return
const navSlot = document.querySelector('[data-nav]')
const footSlot = document.querySelector('[data-footer]')
if (navSlot) navSlot.innerHTML = navMarkup()
if (footSlot) footSlot.innerHTML = footMarkup()
const main = document.querySelector('main')
if (main &&!main.id) main.id ='main'
if (!document.querySelector('.skip')&& main){
const a = document.createElement('a')
a.className ='skip'
a.href ='#main'
a.textContent ='Skip to content'
body.insertBefore(a,body.firstChild)
}
applyMotion(false)
const nav = document.querySelector('.site-nav')
const more = document.querySelector('.nav-more')
const toggle = document.querySelector('.nav-toggle')
const btn = more && more.querySelector('.nav-more-btn')
const panel = more && more.querySelector('.nav-menu-panel')
const moreOpen =()=>!!more && more.classList.contains('open')
const menuOpen =()=>!!nav && nav.classList.contains('menu-open')
const setMore = open =>{
more.classList.toggle('open',open)
btn.setAttribute('aria-expanded',String(open))
panel.hidden =!open
}
const setMenu = open =>{
nav.classList.toggle('menu-open',open)
toggle.setAttribute('aria-expanded',String(open))
toggle.setAttribute('aria-label',open ?'Close menu':'Open menu')
if (!open && moreOpen()) setMore(false)
}
if (more){
btn.addEventListener('click',e =>{e.stopPropagation();setMore(!moreOpen())})
}
if (toggle) toggle.addEventListener('click',e =>{e.stopPropagation();setMenu(!menuOpen())})
document.addEventListener('pointerdown',e =>{
if (moreOpen()&&!more.contains(e.target)) setMore(false)
if (menuOpen()&&!nav.contains(e.target)) setMenu(false)
})
document.addEventListener('keydown',e =>{
if (e.key !=='Escape') return
if (moreOpen()){e.preventDefault();e.stopImmediatePropagation();setMore(false);btn.focus();return}
if (menuOpen()){e.preventDefault();e.stopImmediatePropagation();setMenu(false);toggle.focus()}
})
if (nav) nav.addEventListener('click',e =>{
if (menuOpen()&& e.target.closest && e.target.closest('a')) setMenu(false)
})
document.addEventListener('click',e =>{
const t = e.target.closest && e.target.closest('[data-motion-toggle]')
if (t) toggleMotion()
})
if (window.matchMedia){
const wide = matchMedia('(min-width: 960px)')
const onChange =()=>{if (wide.matches && menuOpen()) setMenu(false)}
if (wide.addEventListener) wide.addEventListener('change',onChange)
}
if (mq.addEventListener) mq.addEventListener('change',()=>{
if (!store.get()){state = mq.matches ?'off':'on';applyMotion(false)}
})
}
window.Motion ={
get state(){return state},
set:on => setMotion(on),
toggle:toggleMotion
}
window.setMotion = on => setMotion(on,false)
if (document.readyState ==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true})
else boot()
})()