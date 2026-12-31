// Two-ink illustrations. The metalwork is drawn once and screened at a fixed
// resolution. Only the wave between the microphone and pointer changes.
(() => {
  const canvas = document.querySelector('#sound'), g = canvas.getContext('2d')
  const layer = document.createElement('canvas')
  layer.width = canvas.width
  layer.height = canvas.height
  const c = layer.getContext('2d',{willReadFrequently:true})
  const {sin,cos,PI,exp} = Math
  let seed = 8002
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  function plate(x,y,w,h,r,paint) {
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=paint;c.fill()
  }
  function metal(x,w,colors=[28,145,246,155,88,58,126,186,46,13]) {
    const l=c.createLinearGradient(x,0,x+w,0)
    colors.forEach((v,i)=>l.addColorStop(i/(colors.length-1),'rgb('+[v,v,v]+')'))
    return l
  }
  function disk(x,y,r,col){
    c.beginPath();c.arc(x,y,r,0,2*PI);c.fillStyle=col;c.fill()
  }
  function path(s,fill){c.fillStyle=fill;c.fill(new Path2D(s))}
  c.scale(2,2)
  c.translate(108,158);c.rotate(.31)
  // Cable, knurled connector, and a U-shaped cast aluminium yoke.
  c.lineCap='round'
  for(const [w,col] of [[9,'#444'],[5,'#111'],[1,'#aaa']]){
    c.lineWidth=w;c.strokeStyle=col
    c.stroke(new Path2D('M0 134 C-4 200 88 178 95 124 C103 75 49 88 60 135 C66 164 126 148 142 108'))
  }
  plate(-12,92,24,59,5,metal(-12,24))
  for(let j=124;j<148;j+=4)plate(-11,j,22,2,1,'#262626')
  plate(-20,95,40,20,5,metal(-20,40))
  for (const [w,col] of [[19,metal(-85,170)],[11,metal(-90,180,[200,90,28,55,243,100,68])],[3,'#ddd']]){
    c.lineWidth=w;c.strokeStyle=col
    c.stroke(new Path2D('M-78 -5 V47 Q-78 94 -29 94 H29 Q78 94 78 47 V-5'))
  }
  for(const x of [-78,78]){
    plate(x-12,-20,24,30,8,metal(x-12,24))
    disk(x,-5,10,'#444');disk(x,-5,8,'#aaa');plate(x-5,-6,10,2,0,'#111')
  }
  // Grille and polished ribs.
  const shell = metal(-64,128,[66,207,254,195,144,120,77,144,207,50,17])
  plate(-64,-116,128,190,54,shell)
  c.save()
  c.beginPath();c.roundRect(-60,-112,120,181,49);c.clip()
  plate(-65,-114,130,188,45,'#111')
  for(let i=-60;i<60;i+=3)for(let j=-110;j<70;j+=3)disk(i,j,.65,'#777')
  for(let j=-112;j<75;j+=14) {
    const lift=j*.053
    c.save();c.translate(0,j)
    path('M-66 0 Q-6 '+lift+' 66 -3 V4 Q-7 '+(lift+9)+' -66 8Z',shell)
    c.lineWidth=1;c.strokeStyle='#eee';c.stroke(new Path2D('M-66 0 Q-6 '+lift+' 66 -3'))
    c.restore()
  }
  for(const x of [-50,11,48])plate(x,-115,x===11?10:5,190,3,metal(x,10))
  c.restore()
  plate(-64,-34,128,23,5,shell)
  plate(-4,-41,37,37,10,metal(-4,37));disk(14,-23,14,'#111')
  c.fillStyle='#fff';path('M14 -33 Q2 -18 14 -16 Q26 -18 14 -33','#ddd')
  // Oversized pointer with a bevel.
  c.setTransform(2,0,0,2,0,0)
  c.translate(460,118);c.rotate(-.21)
  const arrow='M0 0 L120 98 L67 100 L94 157 L66 171 L37 112 L0 149 Z'
  c.save();c.translate(6,6);path(arrow,'#666');c.restore()
  path(arrow,metal(0,111,[250,244,234,162,116,199]))
  c.strokeStyle='#fff';c.lineWidth=2;c.stroke(new Path2D(arrow))
  // Dither in device-independent coordinates.
  const data=c.getImageData(0,0,1200,716), px=data.data
  const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
  for(let y=0;y<716;y++)for(let x=0;x<1200;x++){
    const k=4*(y*1200+x)
    if(!px[k+3])continue
    const tone=px[k]+35*(rand()-.5)>16*bayer[(x>>1&3)+(y>>1&3)*4]+11 ? 233 : 12
    px[k]=tone;px[k+1]=tone-2;px[k+2]=tone-4
  }
  c.putImageData(data,0,0)
  let aim=.53, hover=false, active=true, motion=true, last=-100, tick=0
  const params=Array.from({length:105},(_,i)=>[207+2.45*i,rand(),rand()])
  function draw(t){
    g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,600,358)
    for(let i=0;i<params.length;i++){
      const [x,offset,phase]=params[i],u=i/104
      const envelope=exp(-(((u-aim)*4.9)**2))+.33*exp(-(((u-.24)*9)**2))+.38*exp(-(((u-.74)*10)**2))
      const amplitude=(5+105*envelope)*(.33+.67*Math.abs(sin(u*14-t*3.5+phase*.95)))*(.45+offset*.55)
      const mid=162+sin(u*7+t)*3
      g.fillStyle='#f42645'
      for(let y=0;y<amplitude;y+=3){
        g.globalAlpha=.9-.59*y/amplitude
        g.fillRect(x,mid-y,1.7,1.9);g.fillRect(x,mid+y,1.7,1.9)
      }
      g.globalAlpha=.3
      for(let n=0;n<4;n++)g.fillRect(x,mid+sin(phase*410+n*11+t)*amplitude*1.38,1.2,1.2)
    }
    g.globalAlpha=1;g.drawImage(layer,0,0,600,358)
  }
  function animate(t){
    if(!motion||!active)return
    if(t-last>=40){tick+=.042;last=t;if(!hover)aim=.49+.18*sin(tick*1.8);draw(tick)}
    requestAnimationFrame(animate)
  }
  canvas.onpointermove=e=>{hover=true;aim=Math.min(.84,Math.max(.14,(e.offsetX/canvas.clientWidth*600-207)/254));if(!motion)draw(tick)}
  canvas.onpointerleave=()=>hover=false
  draw(0)
  new IntersectionObserver(([e])=>{active=e.isIntersecting;if(active&&motion)requestAnimationFrame(animate)}).observe(canvas)
  window.setMotion=on=>{if(on===motion)return;motion=on;if(on&&active)requestAnimationFrame(animate)}
  // Contour lines and a rocky skyline are generated locally.
  const bg=document.querySelector('#terrain'), b=bg.getContext('2d')
  b.fillStyle='#14090e';b.fillRect(0,0,bg.width,bg.height)
  for(let i=0;i<3800;i++){b.fillStyle='rgba(250,48,65,'+rand()*.5+')';b.fillRect(rand()*1460,rand()*620,2,2)}
  for(let j=0;j<98;j++){
    b.beginPath()
    for(let i=0;i<1460;i+=3){
      const q=i/1460,v=j/98
      const y=55+635*v+98*sin(q*10.5+v*3)+57*cos(q*13-v*4)-169*exp(-(((q-.87+v*.08)*6)**2))
      b.lineTo(i,y)
    }
    b.strokeStyle='rgba(246,37,62,'+(.31+.5*sin(j*.058)**2)+')';b.lineWidth=1.6;b.stroke()
  }
  const m=document.createElement('canvas');m.width=960;m.height=420
  const p=m.getContext('2d')
  let drift=0
  for(let x=0;x<m.width;x++){
    drift=drift*.95+(rand()-.5)*8
    const y=75+Math.abs(x-723)*.64+11*sin(x/28)+drift
    for(let h=y;h<420;h+=1.5) {
      const v=sin(x*.075+h*.106+sin(h*.06))*0.2+sin(x*.028+h*.029)*.13
      if(rand()<(x>720?.85:.28)+v+(h-y)*.0015) {
        p.fillStyle='#151515';p.fillRect(x,h,1.4,1.6)
      }
    }
  }
  for(const el of document.querySelectorAll('.mount'))el.style.backgroundImage='url('+m.toDataURL()+')'
})()
