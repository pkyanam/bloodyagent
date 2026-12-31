const $ = selector => document.querySelector(selector)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let paused = reduced.matches
function motion() {
  window.setMotion(!paused)
  $('#motion span').textContent = paused ? 'play motion' : 'pause motion'
  $('#motion').setAttribute('aria-pressed',String(paused))
  document.body.classList.toggle('still',paused)
}
motion()
$('#motion').onclick=()=>{paused=!paused;motion();if(paused)clearTimeout(pending)}
const dialog=$('dialog'), film=$('video')
$('#watch').onclick=()=>{dialog.showModal();film.currentTime=0;film.play().catch(()=>{})}
$('#close').onclick=()=>dialog.close()
dialog.onclose=()=>film.pause()
function choices(id,select){
  const buttons=[...$(id).querySelectorAll('button')]
  buttons.forEach((button,index)=>button.onclick=()=>{
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(button===b)))
    select(index)
  })
}
let scene=0, pending, started=false
function play(index){
  scene=index
  started=true
  clearTimeout(pending)
  const mac=$('#mac')
  const show=step=>{
    mac.className=['screen','screen down','screen ask'][step]
    $('#phrase').textContent=['Find the elevation','Scrolling down','Found it'][step]
  }
  if(index||paused){show(index||2);return}
  show(0)
  pending=setTimeout(()=>{
    show(1)
    pending=setTimeout(()=>show(2),1529)
  },1758)
}
choices('#commands',play)
$('#again').onclick=()=>play(scene)
const demo=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting)return
  demo.disconnect()
  if(!started&&!paused)play(0)
},{threshold:.6})
demo.observe($('#mac'))
let expiry
function review(state,visible=true){
  clearTimeout(expiry)
  const ready=state==='ready'
  $('#sent').textContent=state==='yes'?'Sent in demo':'Unsent'
  $('#verdict').textContent={ready:'Press Return to send?',yes:'Approved once.',no:'Cancelled. Draft kept.',takeover:'Paused. Draft kept.',expired:'Expired. Draft kept.'}[state]
  $('#yes').textContent=ready?'Confirm':'Try again'
  $('#yes').onclick=()=>review(ready?'yes':'ready')
  $('#stop').disabled=!ready
  $('.timer').style.transition='none'
  $('.timer').style.transform=ready?'scaleX(1)':'scaleX(0)'
  if(ready&&visible){
    void $('.timer').offsetWidth
    $('.timer').style.transition=paused?'none':'transform 15s linear'
    if(!paused)$('.timer').style.transform='scaleX(0)'
    expiry=setTimeout(()=>review('expired'),15000)
  }
}
$('#stop').onclick=()=>review('no')
$('.mail').onpointermove=()=>{if(!$('#stop').disabled)review('takeover')}
review("ready",false)
const gate=new IntersectionObserver(([e])=>{if(e.isIntersecting){if(!$('#stop').disabled)review('ready');gate.disconnect()}},{threshold:.5})
gate.observe($('.review'))
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open&&!$('#stop').disabled)review('no')})
const install=$('#code').textContent
choices('#methods',i=>{
  $('#code').textContent=i?'Build and install https://github.com/pkyanam/bloodyagent on this Mac. Follow the README, run the tests and open the app with the mic off.':install
  $('#copy').textContent='Copy'
})
$('#copy').onclick=async()=>{
  const code=$('#code')
  try{await navigator.clipboard.writeText(code.textContent);$('#copy').textContent='Copied'}
  catch{getSelection().selectAllChildren(code);$('#copy').textContent='⌘ C'}
  setTimeout(()=>$('#copy').textContent='Copy',1800)
}
