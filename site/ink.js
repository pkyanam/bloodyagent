(()=>{
'use strict'
const TAU = Math.PI * 2
const PI = Math.PI
const {sin,cos,abs,min,max,exp,sqrt,floor,round,atan2,hypot,pow}= Math
const BAYER =[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
const clamp =(v,a = 0,b = 1)=> v < a ? a:v > b ? b:v
const lerp =(a,b,t)=> a +(b - a)* t
const smooth = t =>{t = clamp(t);return t * t *(3 - 2 * t)}
const ease = t =>{t = clamp(t);return t <.5 ? 4 * t * t * t:1 - pow(-2 * t + 2,3)/ 2}
const G = v =>'rgb('+(v | 0)+','+(v | 0)+','+(v | 0)+')'
function lgrad(c,x0,y0,x1,y1,stops){
const g = c.createLinearGradient(x0,y0,x1,y1)
for (let i = 0;i < stops.length;i++) g.addColorStop(i /(stops.length - 1),G(stops[i]))
return g
}
const hg =(c,x,w,s)=> lgrad(c,x,0,x + w,0,s)
const vg =(c,y,h,s)=> lgrad(c,0,y,0,y + h,s)
function rg(c,x,y,r0,r1,stops){
const g = c.createRadialGradient(x,y,r0,x,y,r1)
for (let i = 0;i < stops.length;i++) g.addColorStop(i /(stops.length - 1),G(stops[i]))
return g
}
function rr(c,x,y,w,h,r,fill){
c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle = fill;c.fill()
}
function disk(c,x,y,r,fill){
c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle = fill;c.fill()
}
function ring(c,x,y,r,w,stroke){
c.beginPath();c.arc(x,y,r,0,TAU);c.strokeStyle = stroke;c.lineWidth = w;c.stroke()
}
function ell(c,x,y,rx,ry,rot,fill){
c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU);c.fillStyle = fill;c.fill()
}
function poly(c,pts,fill){
c.beginPath()
for (let i = 0;i < pts.length;i++) i ? c.lineTo(pts[i][0],pts[i][1]):c.moveTo(pts[i][0],pts[i][1])
c.closePath();c.fillStyle = fill;c.fill()
}
function seg(c,pts,color,w,cap ='round'){
c.beginPath()
for (let i = 0;i < pts.length;i++) i ? c.lineTo(pts[i][0],pts[i][1]):c.moveTo(pts[i][0],pts[i][1])
c.strokeStyle = color;c.lineWidth = w;c.lineCap = cap;c.lineJoin ='round';c.stroke()
}
function bez(c,pts,color,w,cap ='round'){seg(c,pts,color,w,cap)}
function dither(w,h,sx,sy,draw,seed){
const cv = document.createElement('canvas')
cv.width = w;cv.height = h
const c = cv.getContext('2d',{willReadFrequently:true})
c.setTransform(sx,0,0,sy,0,0)
draw(c)
const img = c.getImageData(0,0,w,h),d = img.data
let s =(seed | 0)|| 1
const rnd =()=>(s = s * 16807 % 2147483647)/ 2147483647
const cell = max(2,round((sx + sy)/ 2))
for (let y = 0;y < h;y++){
const brow =((y / cell)| 0)& 3
const th0 = BAYER[brow * 4]* 16 + 11,th1 = BAYER[brow * 4 + 1]* 16 + 11,th2 = BAYER[brow * 4 + 2]* 16 + 11,th3 = BAYER[brow * 4 + 3]* 16 + 11
let k = y * w * 4
for (let x = 0;x < w;x++,k += 4){
const a = d[k + 3]
if (!a) continue
const col =(x / cell)| 0
const th =(col & 3)=== 0 ? th0:(col & 3)=== 1 ? th1:(col & 3)=== 2 ? th2:th3
const v = d[k]
const tone = v > 26 && v + 35 *(rnd()-.5)> th ? 233:12
d[k]= tone;d[k + 1]= tone - 2;d[k + 2]= tone - 4;d[k + 3]= 255
}
}
c.putImageData(img,0,0)
return cv
}
function text(c,str,x,y,font,fill,align ='center',ls = 0){
c.save();c.font = font;c.fillStyle = fill;c.textAlign = align;c.textBaseline ='middle'
if (ls &&'letterSpacing' in c) c.letterSpacing = ls +'px'
c.fillText(str,x,y);c.restore()
}
function polar(r,a){return [cos(a)* r,sin(a)* r]}
function bezPt(p,t){
const u = 1 - t,a = u * u * u,b = 3 * u * u * t,d = 3 * u * t * t,e = t * t * t
return [a * p[0]+ b * p[2]+ d * p[4]+ e * p[6],a * p[1]+ b * p[3]+ d * p[5]+ e * p[7]]
}
function curve(p,n = 120){
const pts =[];let len = 0,prev = null
for (let i = 0;i <= n;i++){
const [x,y]= bezPt(p,i / n)
if (prev) len += hypot(x - prev[0],y - prev[1])
pts.push({x,y,s:len});prev =[x,y]
}
return {
len,pts,
at(s){
s = clamp(s,0,len);let lo = 0,hi = n
while (hi - lo > 1){const m =(lo + hi)>> 1;if (pts[m].s < s) lo = m;else hi = m}
const A = pts[lo],B = pts[hi],f =(s - A.s)/ max(1e-6,B.s - A.s)
return {x:lerp(A.x,B.x,f),y:lerp(A.y,B.y,f),a:atan2(B.y - A.y,B.x - A.x)}
}
}
}
function seedRand(seed){
let s = seed | 0 || 1
return ()=>(s = s * 16807 % 2147483647)/ 2147483647
}
const scenes ={}
const RED ='#f42a46'
scenes.mic ={
W:600,H:358,seed:8002,still:0,
alt:'A metal microphone sends a pulsing red sound wave to a computer pointer.',
build(mk){
const rim =[28,145,246,155,88,58,126,186,46,13]
const shell =[66,207,254,195,144,120,77,144,207,50,17]
return {
base:mk(c =>{
c.save();c.translate(300,179);c.scale(.92,.92);c.translate(-300,-179)
c.save();c.translate(108,158);c.rotate(.31);c.lineCap ='round'
for (const [w,col] of [[9,'#444'],[5,'#111'],[1,'#aaa']]){
c.lineWidth = w;c.strokeStyle = col
c.stroke(new Path2D('M0 134 C-4 200 88 178 95 124 C103 75 49 88 60 135 C66 164 126 148 142 108'))
}
rr(c,-12,92,24,59,5,hg(c,-12,24,rim))
for (let j = 124;j < 148;j += 4) rr(c,-11,j,22,2,1,G(38))
rr(c,-20,95,40,20,5,hg(c,-20,40,rim))
for (const [w,col] of [[19,hg(c,-85,170,rim)],[11,hg(c,-90,180,[200,90,28,55,243,100,68])],[3,G(221)]]){
c.lineWidth = w;c.strokeStyle = col
c.stroke(new Path2D('M-78 -5 V47 Q-78 94 -29 94 H29 Q78 94 78 47 V-5'))
}
for (const x of [-78,78]){
rr(c,x - 12,-20,24,30,8,hg(c,x - 12,24,rim))
disk(c,x,-5,10,G(68));disk(c,x,-5,8,G(170));rr(c,x - 5,-6,10,2,0,G(17))
}
rr(c,-64,-116,128,190,54,hg(c,-64,128,shell))
c.save();c.beginPath();c.roundRect(-60,-112,120,181,49);c.clip()
rr(c,-65,-114,130,188,45,G(17))
for (let i =-60;i < 60;i += 3) for (let j =-110;j < 70;j += 3) disk(c,i,j,.65,G(119))
for (let j =-112;j < 75;j += 14){
const lift = j *.053
c.save();c.translate(0,j)
c.fillStyle = hg(c,-64,128,shell)
c.fill(new Path2D('M-66 0 Q-6 '+ lift +' 66 -3 V4 Q-7 '+(lift + 9)+' -66 8Z'))
c.lineWidth = 1;c.strokeStyle = G(238);c.stroke(new Path2D('M-66 0 Q-6 '+ lift +' 66 -3'))
c.restore()
}
for (const x of [-50,11,48]) rr(c,x,-115,x === 11 ? 10:5,190,3,hg(c,x,10,rim))
c.restore()
rr(c,-64,-34,128,23,5,hg(c,-64,128,shell))
rr(c,-4,-41,37,37,10,hg(c,-4,37,rim));disk(c,14,-23,14,G(17))
c.fillStyle = G(221);c.fill(new Path2D('M14 -33 Q2 -18 14 -16 Q26 -18 14 -33'))
c.restore()
c.save();c.translate(460,118);c.rotate(-.21)
const arrow ='M0 0 L120 98 L67 100 L94 157 L66 171 L37 112 L0 149 Z'
c.save();c.translate(6,6);c.fillStyle = G(102);c.fill(new Path2D(arrow));c.restore()
c.fillStyle = hg(c,0,111,[250,244,234,162,116,199]);c.fill(new Path2D(arrow))
c.strokeStyle = G(255);c.lineWidth = 2;c.stroke(new Path2D(arrow))
c.restore()
c.restore()
})
}
},
under(c,e){
c.save();c.translate(300,179);c.scale(.92,.92);c.translate(-300,-179)
const rnd = seedRand(7719)
const params = e.state.params ||(e.state.params = Array.from({length:105},()=>[rnd(),rnd()]))
let aim =.49 +.18 * sin(e.t * 1.8)
if (e.progress !== undefined) aim =.14 +.7 * e.progress
else if (e.ptr.inside) aim = clamp(((e.ptr.x - 300)/.92 - 207)/ 254,.14,.84)
for (let i = 0;i < 105;i++){
const x = 207 + 2.45 * i,offset = params[i][0],phase = params[i][1],u = i / 104
const envelope = exp(-(((u - aim)* 4.9)** 2))+.33 * exp(-(((u -.24)* 9)** 2))+.38 * exp(-(((u -.74)* 10)** 2))
const amplitude = min(118,(5 + 105 * envelope)*(.33 +.67 * abs(sin(u * 14 - e.t * 3.5 + phase *.95)))*(.45 + offset *.55))
const mid = 162 + sin(u * 7 + e.t)* 3
c.fillStyle ='#f42645'
for (let y = 0;y < amplitude;y += 3){
c.globalAlpha =.9 -.59 * y / amplitude
c.fillRect(x,mid - y,1.7,1.9);c.fillRect(x,mid + y,1.7,1.9)
}
c.globalAlpha =.3
for (let n = 0;n < 4;n++) c.fillRect(x,clamp(mid + sin(phase * 410 + n * 11 + e.t)* amplitude * 1.38,26,300),1.2,1.2)
}
c.globalAlpha = 1
c.restore()
}
}
const EYE_TOP =[54,186,146,48,404,36,546,180]
const EYE_BOT =[54,186,176,326,430,322,546,180]
scenes.eye ={
W:600,H:360,seed:8210,still:1.3,cursor:'crosshair',
alt:'A halftone eye built from film frames and camera aperture blades; its red pupil follows the pointer.',
build(mk){
return {
base:mk(c =>{
const top = curve(EYE_TOP),bot = curve(EYE_BOT)
const eyePath =()=>{
c.beginPath();c.moveTo(54,186)
c.bezierCurveTo(146,48,404,36,546,180)
c.bezierCurveTo(430,322,176,326,54,186);c.closePath()
}
eyePath();c.fillStyle = rg(c,300,196,26,290,[82,52,34,22,13]);c.fill()
c.save();eyePath();c.clip()
c.fillStyle = rg(c,300,300,10,170,[120,90,60,20]);c.globalAlpha =.18
c.fillRect(40,200,520,140);c.globalAlpha = 1
c.restore()
const ix = 300,iy = 183
ring(c,ix,iy,102.5,3.5,G(16))
disk(c,ix,iy,101,lgrad(c,202,85,398,281,[250,212,164,116,76,50,58,92,144,110,64]))
c.beginPath();c.arc(ix,iy,99,-2.72,-1.32);c.strokeStyle ='rgba(255,255,255,.8)';c.lineWidth = 2.6;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(ix,iy,100,.25,1.5);c.strokeStyle ='rgba(0,0,0,.55)';c.lineWidth = 3.6;c.stroke()
disk(c,ix,iy,92,G(30))
c.save();c.beginPath();c.arc(ix,iy,92,0,TAU);c.clip()
const N = 8,step = TAU / N,R = 92,ri = 35
for (let i = 0;i < N;i++){
c.save();c.translate(ix,iy);c.rotate(i * step)
const a1 = step +.34,inner1 = step -.24
const O1 = polar(R,.28),O2 = polar(R,a1),I1 = polar(ri,inner1)
c.beginPath()
c.arc(0,0,R,.28,a1)
c.lineTo(I1[0],I1[1])
c.arc(0,0,ri,inner1,.28,true)
c.closePath()
const mid = step *.48,gx = cos(mid),gy = sin(mid)
c.fillStyle = lgrad(c,gx * R,gy * R,gx * ri,gy * ri,[204,174,134,94,60,38])
c.fill()
const tint =[0,.13,-.06,.09,-.05,.14,-.1,.06][i]
if (tint){c.fillStyle = tint > 0 ?'rgba(255,255,255,'+ tint +')':'rgba(0,0,0,'+-tint +')';c.fill()}
seg(c,[O2,I1],'rgba(248,248,248,.8)',1.6)
seg(c,[[O2[0]*.985,O2[1]*.985],[I1[0]* 1.03,I1[1]* 1.03]],'rgba(12,12,12,.45)',1,'butt')
c.beginPath();c.arc(0,0,R - 1,.28,a1);c.strokeStyle ='rgba(16,16,16,.6)';c.lineWidth = 2;c.stroke()
c.restore()
}
ring(c,ix,iy,38,6,G(30));ring(c,ix,iy,41,1.6,G(150));ring(c,ix,iy,35,2,G(8))
disk(c,ix,iy,34,G(9))
c.restore()
const ribbon =(crv,wf,stops)=>{
const N2 = 96,L =[],Rr =[]
for (let i = 0;i <= N2;i++){
const s = crv.len * i / N2,q = crv.at(s),w = wf(i / N2)/ 2
L.push([q.x - sin(q.a)* w,q.y + cos(q.a)* w]);Rr.push([q.x + sin(q.a)* w,q.y - cos(q.a)* w])
}
c.beginPath();L.forEach((p,i)=> i ? c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]))
for (let i = N2;i >= 0;i--) c.lineTo(Rr[i][0],Rr[i][1])
c.closePath();c.fillStyle = lgrad(c,54,0,546,0,stops);c.fill()
c.beginPath();Rr.forEach((p,i)=> i ? c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]))
c.strokeStyle ='rgba(255,255,255,.5)';c.lineWidth = 1.5;c.stroke()
c.beginPath();L.forEach((p,i)=> i ? c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]))
c.strokeStyle ='rgba(0,0,0,.6)';c.lineWidth = 1.8;c.stroke()
}
const wBot = u => 8 + 25 * pow(sin(PI * u),.85)
ribbon(bot,wBot,[26,56,96,136,104,72,48,72,104,74,28])
const wTop = u => 16 + 41 * pow(sin(PI * u),.55)
ribbon(top,wTop,[48,108,178,232,212,166,126,100,134,184,212,156,82,44])
const perfs =(crv,wf,from,to,gap,bw = 6.2,bh = 4.8)=>{
for (let s = from;s < to;s += gap){
const q = crv.at(s),w = wf(s / crv.len)
if (w < 22) continue
c.save();c.translate(q.x,q.y);c.rotate(q.a)
for (const side of [-1,1]){
rr(c,-bw / 2,side *(w / 2 - 5.4)- bh / 2,bw,bh,1.5,G(14))
rr(c,-bw / 2,side *(w / 2 - 5.4)- bh / 2,bw,1.3,.6,'rgba(255,255,255,.45)')
}
c.restore()
}
}
perfs(bot,wBot,10,bot.len - 10,13.5,5.6,4.2)
perfs(top,wTop,8,top.len - 8,14)
const frames =[.28,.418,.556,.694]
const cursors =[.34,.72,.52,.18],barSets =[[.52,.92,.64],[.82,.42,.72],[.44,.78,.56],[.68,.5,.88]]
for (let k = 0;k < frames.length;k++){
const s = top.len * frames[k],q = top.at(s),w = wTop(frames[k]),fh = w *.56,fw = fh * 1.44
c.save();c.translate(q.x,q.y);c.rotate(q.a)
rr(c,-fw / 2 - 2.4,-fh / 2 - 2.4,fw + 4.8,fh + 4.8,3.2,G(16))
rr(c,-fw / 2,-fh / 2,fw,fh,2.2,lgrad(c,0,-fh / 2,0,fh / 2,[44,32,24,18]))
c.save();c.beginPath();c.roundRect(-fw / 2 + 1,-fh / 2 + 1,fw - 2,fh - 2,2);c.clip()
rr(c,-fw *.36,-fh *.34,fw *.34,2.2,1.1,G(228))
rr(c,-fw *.36 + cursors[k]* fw *.62,-fh *.16,4.2,4.6,1,G(246))
for (let b = 0;b < 3;b++){
const bh = barSets[k][b]* fh *.34
rr(c,-fw *.34 + b * fw *.25,fh *.32 - bh,fw *.15,bh,1,G(b === 1 ? 236:170))
}
seg(c,[[-fw *.36,fh *.4],[fw *.36,fh *.4]],'rgba(236,236,236,.5)',1.2,'butt')
c.restore()
c.beginPath();c.roundRect(-fw / 2,-fh / 2,fw,fh,2.2);c.strokeStyle = G(238);c.lineWidth = 1.4;c.stroke()
c.restore()
}
})
}
},
over(c,e){
let tx =.42 * sin(e.t *.9),ty =.3 * sin(e.t * 1.37 +.6)
if (e.progress !== undefined){tx =(e.progress -.5)* 2;ty = 0}
else if (e.ptr.inside){tx = clamp((e.ptr.x - 300)/ 250,-1,1);ty = clamp((e.ptr.y - 183)/ 170,-1,1)}
const x = 300 + tx * 17,y = 183 + ty * 14
c.fillStyle = RED
disk(c,x,y,4.6,RED)
for (let ring = 0;ring < 6;ring++){
const rr2 = 8.4 + ring * 3.1,n = 8 + ring * 5
for (let k = 0;k < n;k++){
const a = k / n * TAU + ring *.52
const s = 3.2 - ring *.34
c.globalAlpha = 1 - ring *.11
c.fillRect(x + cos(a)* rr2 - s / 2,y + sin(a)* rr2 - s / 2,s,s)
}
}
c.globalAlpha =.55
for (let k = 0;k < 30;k++){const a = k / 30 * TAU;c.fillRect(x + cos(a)* 25.5 -.75,y + sin(a)* 25.5 -.75,1.7,1.7)}
c.globalAlpha = 1
disk(c,x - 2.6,y - 3.2,2.3,'#0c0a0a')
}
}
scenes.handoff ={
W:600,H:340,seed:8331,still:3.05,
alt:'A pneumatic mail tube between two cast-metal terminals, ATLAS on the left and IVY on the right. A red capsule travels through the glass arc.',
build(mk){
const W = 600,H = 340
const ARC ={cx:300,cy:230.7,R:158.7,th:1.08}
const S_TOT = 2 * ARC.th * ARC.R
const arcPt =(th,off = 0)=>[ARC.cx +(ARC.R + off)* sin(th),ARC.cy -(ARC.R + off)* cos(th)]
const HX =(c,x,w,stops)=> lgrad(c,x,0,x + w,0,stops)
const drawTerminal =(c,side)=>{
if (side > 0){c.save();c.translate(W,0);c.scale(-1,1)}
const H =(x,w,stops)=> HX(c,x,w,stops)
poly(c,[[52,286],[188,286],[200,300],[40,300]],lgrad(c,0,286,0,300,[222,190,150,108,66]))
rr(c,40,300,160,20,6,H(40,160,[70,132,190,226,196,142,84,38]))
seg(c,[[48,302],[192,302]],'rgba(255,255,255,.55)',1.5,'butt')
seg(c,[[48,317],[192,317]],'rgba(0,0,0,.5)',1.5,'butt')
for (const bx of [52,188]){disk(c,bx,310,3.8,G(38));disk(c,bx -.9,309,1.3,G(208))}
poly(c,[[68,262],[172,262],[182,272],[58,272]],lgrad(c,0,262,0,272,[232,202,162,118,72]))
rr(c,58,272,124,16,5,H(58,124,[168,132,94,60,36,22]))
seg(c,[[64,274.5],[176,274.5]],'rgba(255,255,255,.5)',1.4,'butt')
rr(c,66,168,104,104,24,H(66,104,[18,44,84,132,186,226,242,222,178,126,78,40,20]))
c.save();c.beginPath();c.roundRect(66,168,104,104,24);c.clip()
c.fillStyle ='rgba(0,0,0,.4)';c.fillRect(66,252,104,22)
c.fillStyle ='rgba(255,255,255,.42)';c.fillRect(76,168,7,104)
c.fillStyle ='rgba(255,255,255,.2)';c.fillRect(93,168,2.4,104)
c.fillStyle ='rgba(0,0,0,.28)';c.fillRect(150,168,22,104)
c.restore()
c.beginPath();c.roundRect(66,168,104,104,24);c.strokeStyle ='rgba(8,8,8,.7)';c.lineWidth = 1.6;c.stroke()
const band =(y,h,x,w)=>{
rr(c,x,y,w,h,h / 2 -.5,H(x,w,[36,104,184,234,240,190,122,62,28]))
seg(c,[[x + 4,y + 1.7],[x + w - 4,y + 1.7]],'rgba(255,255,255,.65)',1.3)
seg(c,[[x + 4,y + h - 1.6],[x + w - 4,y + h - 1.6]],'rgba(0,0,0,.55)',1.3)
}
band(248,8.5,62,112)
band(259,7,64,108)
const hx = 158,hy = 154
disk(c,hx,hy,39,H(119,78,[22,68,130,190,236,214,160,96,40]))
c.beginPath();c.arc(hx,hy,38,-2.72,-1.42);c.strokeStyle ='rgba(255,255,255,.68)';c.lineWidth = 2.4;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(hx,hy,38,.2,1.5);c.strokeStyle ='rgba(0,0,0,.55)';c.lineWidth = 3;c.stroke()
disk(c,hx,hy,28,H(130,56,[26,80,144,200,234,192,126,64,28]))
disk(c,hx,hy,22.5,H(135.5,45,[64,122,172,126,70,32]))
disk(c,hx,hy,20.5,rg(c,hx,hy - 4,2,24,[22,14,8,4]))
c.beginPath();c.arc(hx,hy,24.2,-2.6,-1.35);c.strokeStyle ='rgba(255,255,255,.62)';c.lineWidth = 2;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(hx,hy,25.8,.3,1.5);c.strokeStyle ='rgba(0,0,0,.55)';c.lineWidth = 2.2;c.stroke()
for (let i = 0;i < 8;i++){
const a = i * TAU / 8 +.39,bx = hx + cos(a)* 33.5,by = hy + sin(a)* 33.5
if (by > 186 && bx < hx + 2) continue
disk(c,bx,by,2.7,G(36));disk(c,bx -.8,by -.8,1.1,G(214))
}
const gx = 84,gy = 180
rr(c,74,195,20,13,3,H(74,20,[36,112,188,150,54]))
disk(c,gx,gy,18.5,H(65.5,37,[44,132,212,242,200,128,58]))
c.beginPath();c.arc(gx,gy,17,-2.7,-1.4);c.strokeStyle ='rgba(255,255,255,.7)';c.lineWidth = 2;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(gx,gy,18,.3,1.5);c.strokeStyle ='rgba(0,0,0,.5)';c.lineWidth = 2;c.stroke()
disk(c,gx,gy,14,rg(c,gx - 3,gy - 4,1,17,[252,242,226,204,180]))
for (let i = 0;i < 7;i++){
const a =-2.35 + i *.5,r0 = i === 0 || i === 6 ? 8:10
seg(c,[[gx + cos(a)* r0,gy + sin(a)* r0],[gx + cos(a)* 12.6,gy + sin(a)* 12.6]],G(i >= 5 ? 22:62),i === 6 ? 2.2:1.3,'butt')
}
disk(c,gx,gy,2.8,G(44))
rr(c,60,212,120,36,5,'rgba(0,0,0,.62)')
rr(c,60,210,120,36,5,H(60,120,[252,238,210,180,148,120]))
c.save();c.beginPath();c.roundRect(63.2,213.2,113.6,29.6,3);c.strokeStyle ='rgba(30,30,30,.55)';c.lineWidth = 1.4;c.stroke();c.restore()
for (const [rx,ry] of [[67,216],[173,216],[67,240],[173,240]]){disk(c,rx,ry,2.5,G(46));disk(c,rx -.7,ry -.7,1,G(212))}
if (side > 0) c.restore()
const label = side < 0 ?'ATLAS':'IVY',tx = side < 0 ? 120:W - 120
text(c,label,tx,230.4,'700 26px Impact, "Arial Narrow", sans-serif',G(250),'center',2.6)
text(c,label,tx,228.8,'700 26px Impact, "Arial Narrow", sans-serif',G(18),'center',2.6)
}
const base = mk(c =>{
const T = ARC.th,S0 = 40 / ARC.R,E0 =-T + S0,E1 = T - S0
const A0 =-PI / 2
const strokeArc =(off,a0,a1,w,style,cap)=>{
c.beginPath();c.arc(ARC.cx,ARC.cy,ARC.R + off,A0 + a0,A0 + a1);c.lineWidth = w;c.strokeStyle = style;c.lineCap = cap ||'butt';c.stroke()
}
strokeArc(19.6,E0,E1,2.2,G(8))
strokeArc(17.6,E0 +.01,E1 -.01,3,G(228),'round')
strokeArc(14.8,E0 +.02,E1 -.02,1.4,G(118),'round')
strokeArc(-19.6,E0,E1,2.2,G(8))
strokeArc(-17.6,E0 +.01,E1 -.01,2.6,G(168),'round')
strokeArc(-14.8,E0 +.02,E1 -.02,1.4,G(86),'round')
strokeArc(9.2,-T +.2,T -.2,2.6,G(244),'round')
strokeArc(5.4,-T +.26,T -.26,1.4,G(150),'round')
strokeArc(-9.4,-T +.24,T -.24,1.5,G(92),'round')
const collar =(s)=>{
const th =-T + s / ARC.R,[x,y]= arcPt(th)
c.save();c.translate(x,y);c.rotate(th)
rr(c,-4.5,-21.6,9,43.2,2.4,lgrad(c,0,-21.6,0,21.6,[20,58,112,186,228,244,214,156,98,52,22]))
seg(c,[[-4.5,-17.4],[4.5,-17.4]],'rgba(255,255,255,.82)',1.5,'butt')
seg(c,[[-4.5,15.6],[4.5,15.6]],'rgba(0,0,0,.5)',1.4,'butt')
c.strokeStyle ='rgba(6,6,6,.9)';c.lineWidth = 1.3;c.beginPath();c.roundRect(-4.5,-21.6,9,43.2,2.4);c.stroke()
c.restore()
}
for (let k = 0;k < 8;k++) collar(56.4 + k * 32.86)
drawTerminal(c,-1)
drawTerminal(c,1)
for (const [lx,ly] of [[125,142],[475,142]]){
disk(c,lx,ly,8.8,lgrad(c,lx - 9,ly - 9,lx + 9,ly + 9,[224,164,102,52,28]))
ring(c,lx,ly,8.8,1.6,G(234));disk(c,lx,ly,3.3,G(28))
}
for (const side of [-1,1]){
const th = side *(T - S0),[x,y]= arcPt(th)
c.save();c.translate(x,y);c.rotate(th)
rr(c,-8,-29.5,16,59,4,lgrad(c,0,-29.5,0,29.5,[16,50,106,176,228,252,214,156,98,46,16]))
c.strokeStyle ='rgba(4,4,4,.95)';c.lineWidth = 2.1;c.beginPath();c.roundRect(-8,-29.5,16,59,4);c.stroke()
seg(c,[[-5.2,-24.8],[5.2,-24.8]],'rgba(255,255,255,.88)',1.7,'butt')
seg(c,[[-5.2,22],[5.2,22]],'rgba(0,0,0,.52)',1.5,'butt')
for (const by of [-25,25]){disk(c,0,by,3.1,G(30));disk(c,-.6,by -.6,1,G(216))}
c.restore()
}
})
const rims = mk(c =>{
for (const hx of [158,442]){
const gx = hx === 158 ? 130:442 - 28
c.beginPath();c.arc(hx,154,28,0,TAU);c.arc(hx,154,20.4,0,TAU,true)
c.fillStyle = lgrad(c,gx,0,gx + 56,0,[26,80,144,200,234,192,126,64,28]);c.fill('evenodd')
c.beginPath();c.arc(hx,154,24,-2.62,-1.38);c.strokeStyle ='rgba(255,255,255,.7)';c.lineWidth = 2;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(hx,154,25.6,.3,1.5);c.strokeStyle ='rgba(0,0,0,.55)';c.lineWidth = 2.2;c.stroke()
c.beginPath();c.arc(hx,154,20.4,0,TAU);c.strokeStyle ='rgba(6,6,6,.85)';c.lineWidth = 1.4;c.stroke()
}
})
const drawDoor =(c,side)=>{
const hx = side < 0 ? 160:440,hy = 156
const hgx =(side < 0 ? 158:442)+ side * 33,hgy = 154 - 12
const armA = side < 0 ?.349:PI -.349
c.save();c.translate(hgx,hgy);c.rotate(armA)
rr(c,-3,-5.5,36,11,4,lgrad(c,0,-5.5,0,5.5,[196,230,182,114,56,28]))
seg(c,[[2,-3.2],[28,-3.2]],'rgba(255,255,255,.62)',1.3)
c.restore()
disk(c,hgx,hgy,6.8,rg(c,hgx - 2,hgy - 2,1,9,[246,200,132,66,30]))
disk(c,hgx,hgy,2.4,G(32))
disk(c,hx,hy,26,G(10))
disk(c,hx,hy,24.2,rg(c,hx - 7,hy - 8,2,32,[252,234,200,154,108,64,34]))
c.save();c.beginPath();c.arc(hx,hy,24.2,0,TAU);c.clip()
c.fillStyle ='rgba(0,0,0,.34)';c.beginPath();c.arc(hx + 10,hy + 12,26,0,TAU);c.fill()
c.restore()
c.beginPath();c.arc(hx,hy,22.8,-2.72,-1.42);c.strokeStyle ='rgba(255,255,255,.78)';c.lineWidth = 2.2;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(hx,hy,23.4,.25,1.5);c.strokeStyle ='rgba(0,0,0,.5)';c.lineWidth = 2.4;c.stroke()
ring(c,hx,hy,16.6,1.5,'rgba(24,24,24,.5)');c.beginPath();c.arc(hx,hy,16,-2.6,-1.5);c.strokeStyle ='rgba(255,255,255,.55)';c.lineWidth = 1.6;c.stroke()
disk(c,hx,hy,7.2,lgrad(c,hx - 7,hy - 7,hx + 7,hy + 7,[246,200,132,70,32]))
c.save();c.translate(hx,hy);c.rotate(armA);rr(c,0,-1.2,8,2.4,1.2,G(26));c.restore()
for (let i = 0;i < 4;i++){const a = Math.PI / 4 + i * Math.PI / 2;disk(c,hx + cos(a)* 20.2,hy + sin(a)* 20.2,2.3,G(42));disk(c,hx + cos(a)* 20.2 -.7,hy + sin(a)* 20.2 -.7,.9,G(216))}
const la = side < 0 ?.349:PI -.349
c.save();c.translate(hx + cos(la)* 19,hy + sin(la)* 19);c.rotate(la)
rr(c,-7,-4.6,20,9.2,4,lgrad(c,0,-4.6,0,4.6,[234,198,146,88,38]))
c.restore()
}
const doorL = mk(c => drawDoor(c,-1)),doorR = mk(c => drawDoor(c,1))
return {base,rims,doorL,doorR}
},
compose(g,e){
const ARC ={cx:300,cy:230.7,R:158.7,th:1.08}
const P = e.plate,W = 600,H = 340,sx = e.sx,sy = e.sy
g.drawImage(P.base,0,0)
const gOsc = d => d <= 0 ? 0:.8 * exp(-3.2 * d)* sin(20 * d)
let T
if (e.progress !== undefined){
const p = clamp(e.progress)
T = p <=.1 ?.5:p <=.15 ? 1 +(p -.1)/.05 *.5:p <=.85 ? 1.5 +(p -.15)/.7 * 1.4:2.9 +(p -.85)/.15 * 1.0
} else T =((e.t % 7.2)+ 7.2)% 7.2
let u = 0,hL = 0,hR = 0,gL = 0,gR = 0,dir = 0,travel = 0
if (T < 1) hL = 1
else if (T < 1.5) hL = 1 - smooth((T - 1)/.5)
else if (T < 2.9){u = ease((T - 1.5)/ 1.4);hR = smooth(clamp((T - 2.2)/.45));dir = 1;travel =(T - 1.5)/ 1.4}
else if (T < 3.9){u = 1;hR = 1;gR = gOsc(T - 2.9)}
else if (T < 4.4){u = 1;hR = 1 - smooth((T - 3.9)/.5);gR = gOsc(T - 2.9)}
else if (T < 5.8){u = 1 - ease((T - 4.4)/ 1.4);hL = smooth(clamp((T - 5.1)/.45));gR = gOsc(T - 2.9);dir =-1;travel =(T - 4.4)/ 1.4}
else {hL = 1;gL = gOsc(T - 5.8)}
g.save();g.scale(sx,sy)
const th = lerp(-ARC.th + 52 / ARC.R,ARC.th - 52 / ARC.R,u)
const px = ARC.cx + ARC.R * sin(th),py = ARC.cy - ARC.R * cos(th)
const speed = dir ? sin(PI * clamp(travel)):0
if (speed >.04){
const a0 = th - dir *.17,a1 = th - dir *(.17 +.16 * speed +.03)
for (const [off,w,al] of [[0,3.4,.6 * speed],[7,1.8,.32 * speed],[-7,1.6,.26 * speed]]){
g.beginPath();g.arc(ARC.cx,ARC.cy,ARC.R + off,min(a0,a1)- PI / 2,max(a0,a1)- PI / 2)
g.strokeStyle = RED;g.globalAlpha = al;g.lineWidth = w;g.lineCap ='round';g.stroke()
}
g.globalAlpha = 1
}
const CL = 54,CR = 12.8,cell = 1.55,dot = 1.44
const BAY =[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
g.save();g.translate(px,py);g.rotate(th)
const cols = Math.ceil(CL / cell),rows = Math.ceil(2 * CR / cell)
for (let j = 0;j < rows;j++) for (let i = 0;i < cols;i++){
const lx =-CL / 2 +(i +.5)* cell,ly =-CR +(j +.5)* cell
const ax = abs(lx),over = ax -(CL / 2 - CR)
if (over > 0 && ly * ly + over * over > CR * CR) continue
const b =(BAY[(i & 3)+(j & 3)* 4]+.5)/ 16
const t = 1 -(ly + CR)/(2 * CR)
if (ax > CL / 2 - 10.2){
let inten =.18 +.68 * exp(-(((ly + 3.6)/ 5.2)** 2))+.18 * t
if (abs(ax -(CL / 2 - 7.6))<.8) inten -=.42
if (ax > CL / 2 - 1.4) inten -=.2
g.fillStyle = inten > b ?'#efebe6':'#4a4543'
} else {
const inten =.34 +.56 * exp(-(((ly + 3.4)/ 5.4)** 2))+.14 * t -(ax > CL / 2 - 12.2 ?.18:0)
g.fillStyle = inten > b ? RED:'#8c1126'
}
g.fillRect(lx - dot / 2,ly - dot / 2,dot,dot)
}
g.restore()
const GA0 =-PI / 2 - ARC.th + 40 / ARC.R +.04,GA1 =-PI / 2 + ARC.th - 40 / ARC.R -.04
g.lineCap ='round'
g.beginPath();g.arc(ARC.cx,ARC.cy,ARC.R + 9,GA0,GA1);g.strokeStyle ='rgba(242,240,236,.5)';g.lineWidth = 2.2;g.stroke()
g.beginPath();g.arc(ARC.cx,ARC.cy,ARC.R - 10.5,GA0,GA1);g.strokeStyle ='rgba(8,8,8,.5)';g.lineWidth = 2.6;g.stroke()
g.restore()
g.drawImage(P.rims,0,0)
const door =(sprite,side,open)=>{
const hgx =(side < 0 ? 158:442)+ side * 33,hgy = 154 - 12
g.save();g.translate(hgx * sx,hgy * sy);g.rotate(side * 2.3 * open);g.scale(sx,sy);g.translate(-hgx,-hgy)
g.drawImage(sprite,0,0,W,H);g.restore()
}
door(P.doorL,-1,hL);door(P.doorR,1,hR)
g.save();g.scale(sx,sy);g.strokeStyle = RED;g.lineCap ='round'
const needle =(x,y,a)=>{
g.save();g.translate(x,y);g.rotate(a)
g.lineWidth = 2.4;g.beginPath();g.moveTo(-3.4,0);g.lineTo(10,0);g.stroke()
g.restore();disk(g,x,y,2.7,RED)
}
needle(84,180,-.95 + gL);needle(516,180,-Math.PI +.95 + gR)
g.restore()
}
}
scenes.clock ={
W:600,H:360,seed:8447,still:1.02,
alt:'A metal twin-bell alarm clock with a red second hand ticking.',
build(mk){
return {
base:mk(c =>{
c.save();c.translate(300,182);c.scale(.94,.94);c.translate(-300,-182)
const cx = 300,cy = 204
for (const side of [-1,1]){
c.save();c.translate(cx + side * 74,326);c.rotate(side *.74)
rr(c,-30,-9,68,18,9,lgrad(c,0,-9,0,9,[36,104,206,188,110,44]))
rr(c,-40,-12,22,24,10,lgrad(c,0,-12,0,12,[60,150,220,140,50]))
c.restore()
}
const bell =(x,y,rot)=>{
c.save();c.translate(x,y);c.rotate(rot)
c.save();c.rotate(-rot)
rr(c,4,8,13,54,4,hg(c,4,13,[34,140,216,120,38]))
c.restore()
c.beginPath();c.moveTo(-47,18);c.bezierCurveTo(-47,-28,-29,-46,0,-46)
c.bezierCurveTo(29,-46,47,-28,47,18);c.quadraticCurveTo(0,30,-47,18);c.closePath()
c.fillStyle = rg(c,-15,-24,2,74,[252,238,200,150,98,58,28]);c.fill()
c.save();c.clip();c.beginPath();c.ellipse(-6,20,56,15,0,0,TAU);c.fillStyle = G(42);c.fill();c.restore()
c.beginPath();c.ellipse(0,18,48,11,0,0,TAU);c.strokeStyle = G(212);c.lineWidth = 4;c.stroke()
c.beginPath();c.ellipse(0,20,46,9,0,.1,PI -.1);c.strokeStyle = G(54);c.lineWidth = 3;c.stroke()
c.beginPath();c.ellipse(-17,-24,13,7,-.7,0,TAU);c.fillStyle ='rgba(255,255,255,.5)';c.fill()
rr(c,-6,-58,12,14,5,hg(c,-6,12,[60,170,230,120,44]))
rr(c,-9,-62,18,7,4,hg(c,-9,18,[90,200,140,60]))
c.restore()
}
bell(222,78,-.42);bell(378,78,.42)
rr(c,295.5,42,9,62,4,hg(c,295,10,[40,150,228,120,42]))
disk(c,300,34,14,rg(c,296,29,2,16,[250,210,140,78,36]))
disk(c,300,34,3.4,G(40))
c.beginPath();c.arc(300,34,12,-2.5,-1.2);c.strokeStyle ='rgba(255,255,255,.55)';c.lineWidth = 2.4;c.stroke()
disk(c,cx,cy,119,lgrad(c,196,100,404,308,[236,186,128,84,52,38,54,88,132,98,54]))
c.beginPath();c.arc(cx,cy,117,-2.75,-1.25);c.strokeStyle ='rgba(255,255,255,.55)';c.lineWidth = 2.4;c.stroke()
disk(c,cx,cy,110,lgrad(c,206,112,394,296,[250,212,162,112,70,46,64,116,178,130,74]))
ring(c,cx,cy,110.5,1.6,G(240))
ring(c,cx,cy,101,2.4,G(44))
disk(c,cx,cy,97,rg(c,270,172,6,124,[246,236,220,202,186]))
c.save();c.beginPath();c.arc(cx,cy,97,0,TAU);c.clip()
c.beginPath();c.arc(cx,cy,97,0,TAU);c.strokeStyle ='rgba(0,0,0,.28)';c.lineWidth = 7;c.stroke()
c.restore()
for (let i = 0;i < 60;i++){
const a = i * TAU / 60,major = i % 5 === 0
const r0 = major ? 80:87,r1 = 92
seg(c,[[cx + sin(a)* r0,cy - cos(a)* r0],[cx + sin(a)* r1,cy - cos(a)* r1]],G(major ? 40:86),major ? 2.8:1.15,'butt')
}
ring(c,cx,cy,93.5,1,G(110))
text(c,'12',cx,cy - 65,'700 22px Arial, sans-serif',G(30))
text(c,'3',cx + 67,cy + 1,'700 22px Arial, sans-serif',G(30))
text(c,'6',cx,cy + 52,'700 22px Arial, sans-serif',G(30))
c.beginPath();c.arc(cx,cy + 66,2,0,TAU);c.fillStyle = G(60);c.fill()
text(c,'9',cx - 67,cy + 1,'700 22px Arial, sans-serif',G(30))
for (let i = 1;i < 12;i++){
if (i % 3 === 0) continue
const a = i * TAU / 12
disk(c,cx + sin(a)* 67,cy - cos(a)* 67,2.3,G(58))
}
const sx = cx,sy = cy + 54
disk(c,sx,sy,21,G(172));ring(c,sx,sy,21,2,G(64));ring(c,sx,sy,17.5,1,G(120))
for (let i = 0;i < 12;i++){
const a = i * TAU / 12,r0 = i % 3 === 0 ? 13:15
seg(c,[[sx + sin(a)* r0,sy - cos(a)* r0],[sx + sin(a)* 17,sy - cos(a)* 17]],G(58),i % 3 === 0 ? 1.8:1,'butt')
}
seg(c,[[sx,sy],[sx + sin(-1.05)* 13,sy - cos(-1.05)* 13]],G(44),2.4)
disk(c,sx,sy,2.6,G(50))
const hand =(ang,len,w,tail)=>{
c.save();c.translate(cx,cy);c.rotate(ang)
c.beginPath();c.moveTo(-w *.5,tail)
c.quadraticCurveTo(-w *.95,-len *.12,-w *.5,-len *.72)
c.quadraticCurveTo(-w * 1.45,-len *.84,0,-len)
c.quadraticCurveTo(w * 1.45,-len *.84,w *.5,-len *.72)
c.quadraticCurveTo(w *.95,-len *.12,w *.5,tail)
c.quadraticCurveTo(0,tail + w * 1.1,-w *.5,tail);c.closePath()
c.fillStyle = lgrad(c,-w * 1.4,0,w * 1.4,0,[166,60,28,52,22]);c.fill()
c.strokeStyle ='rgba(230,230,230,.5)';c.lineWidth = 1;c.stroke()
c.restore()
}
hand(5.323,60,5.6,16)
hand(1.047,84,4,18)
disk(c,cx,cy,10,rg(c,cx - 2,cy - 3,1,12,[246,190,110,48,26]))
disk(c,cx,cy,3.2,G(42))
c.restore()
})
}
},
over(c,e){
let ang
if (e.progress !== undefined) ang = 2.0 + e.progress * TAU
else {
const beat =.22,k = floor(e.t / beat),f = e.t / beat - k
ang = 2.0 + k * TAU / 60 +.075 * exp(-9 * f)
}
c.save();c.translate(300,182);c.scale(.94,.94);c.translate(-300,-182)
c.save();c.translate(300,204);c.rotate(ang)
seg(c,[[0,26],[0,-84]],RED,2,'round')
c.save();c.translate(0,28);c.rotate(PI / 2);c.beginPath();c.ellipse(0,0,8,3.4,0,0,TAU);c.fillStyle = RED;c.fill();c.restore()
poly(c,[[0,-90],[4,-79],[0,-75],[-4,-79]],RED)
c.restore()
disk(c,300,204,6,RED)
disk(c,300,204,2.2,'#0b0b0b')
c.restore()
}
}
scenes.compass ={
W:600,H:360,seed:8563,still:.8,cursor:'crosshair',
alt:'A metal pocket compass whose red needle points toward your pointer.',
build(mk){
return {
base:mk(c =>{
const cx = 300,cy = 196,R = 124
disk(c,cx,cy,131,G(16))
disk(c,cx,cy,127,lgrad(c,188,84,412,308,[250,202,144,96,56,34,48,88,142,106,54]))
c.beginPath();c.arc(cx,cy,122,-2.72,-1.22);c.strokeStyle ='rgba(255,255,255,.65)';c.lineWidth = 3;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(cx,cy,123,.22,1.42);c.strokeStyle ='rgba(0,0,0,.55)';c.lineWidth = 3.6;c.stroke()
ring(c,cx,cy,117,2,G(24))
c.beginPath();c.arc(cx,cy,108,0,TAU);c.strokeStyle = lgrad(c,190,86,410,306,[255,226,186,132,82,42,28,42,82,146,202,148,78]);c.lineWidth = 17;c.stroke()
c.beginPath();c.arc(cx,cy,100,0,TAU);c.strokeStyle = G(30);c.lineWidth = 2.6;c.stroke()
c.beginPath();c.arc(cx,cy,116,0,TAU);c.strokeStyle ='rgba(255,255,255,.4)';c.lineWidth = 1.4;c.stroke()
c.beginPath();c.arc(cx,cy,108,2.35,3.7);c.strokeStyle ='rgba(0,0,0,.4)';c.lineWidth = 3;c.stroke()
c.beginPath();c.arc(cx,cy,109,-2.65,-1.3);c.strokeStyle ='rgba(255,255,255,.75)';c.lineWidth = 2.2;c.stroke()
disk(c,cx,cy,99,rg(c,274,168,8,132,[243,230,212,194,176]))
c.save();c.beginPath();c.arc(cx,cy,99,0,TAU);c.clip()
c.beginPath();c.arc(cx,cy,99,0,TAU);c.strokeStyle ='rgba(0,0,0,.32)';c.lineWidth = 10;c.stroke()
c.restore()
for (let pass = 0;pass < 2;pass++){
for (let i = 0;i < 8;i++){
const a = i * TAU / 8 - PI / 2,long = pass === 0,L = long ? 56:38,W = long ? 7.5:6
const tip =[cx + cos(a)* L,cy + sin(a)* L]
const l =[cx + cos(a -.78)* W,cy + sin(a -.78)* W],r =[cx + cos(a +.78)* W,cy + sin(a +.78)* W]
poly(c,[[cx,cy],l,tip],G(176));poly(c,[[cx,cy],r,tip],G(104))
seg(c,[l,tip,r],'rgba(40,40,40,.4)',.8)
}
}
ring(c,cx,cy,63,1.1,G(118));ring(c,cx,cy,96,1.4,G(86))
for (let deg = 0;deg < 360;deg += 5){
const a = deg * PI / 180 - PI / 2,big = deg % 30 === 0
const r0 = big ? 79:deg % 10 === 0 ? 85:90,r1 = 95
seg(c,[[cx + cos(a)* r0,cy + sin(a)* r0],[cx + cos(a)* r1,cy + sin(a)* r1]],G(big ? 34:82),big ? 2.6:1.15,'butt')
}
const card =[['N',0],['E',90],['S',180],['W',270]]
for (const [ch,deg] of card){
const a = deg * PI / 180 - PI / 2,rr2 = 72
text(c,ch,cx + cos(a)* rr2,cy + sin(a)* rr2 + 1,'700 22px Arial, sans-serif',G(26))
}
c.save();c.beginPath();c.arc(cx,cy,98,0,TAU);c.clip()
c.save();c.translate(cx - 34,cy - 42);c.rotate(-.58)
c.beginPath();c.ellipse(0,0,76,30,0,0,TAU);c.fillStyle ='rgba(255,255,255,.2)';c.fill()
c.restore()
c.beginPath();c.arc(cx,cy,88,-2.85,-2.25);c.strokeStyle ='rgba(255,255,255,.65)';c.lineWidth = 5;c.lineCap ='round';c.stroke()
c.restore()
disk(c,cx,cy,12,rg(c,cx - 2,cy - 3,1,14,[246,190,110,52,28]))
ring(c,cx,cy,12,1.2,G(230))
c.beginPath();c.arc(300,48,20,0,TAU);c.strokeStyle = lgrad(c,280,28,320,70,[60,150,224,184,104,46]);c.lineWidth = 8;c.stroke()
c.beginPath();c.arc(300,48,22,-2.6,-1.5);c.strokeStyle ='rgba(255,255,255,.65)';c.lineWidth = 1.8;c.lineCap ='round';c.stroke()
rr(c,281,58,38,24,7,lgrad(c,281,58,319,82,[190,226,180,118,62,36]))
rr(c,289,65,22,10,4,lgrad(c,289,65,311,75,[26,104,164,82,28]))
seg(c,[[285,61],[315,61]],'rgba(255,255,255,.55)',1.4,'butt')
})
}
},
over(c,e){
const cx = 300,cy = 196
let target =.11 * sin(e.t *.85)
if (e.progress !== undefined) target = e.progress * TAU
else if (e.ptr.inside) target = atan2(e.ptr.y - cy,e.ptr.x - cx)+ PI / 2
let ang = e.state.ang === undefined ? target:e.state.ang
let diff =((target - ang + PI * 3)% TAU)- PI
ang += diff *(1 - exp(-(e.dt ||.016)* 7))
if (!e.ptr.inside && e.progress === undefined){
ang = lerp(ang,target,.06)
}
e.state.ang = ang
c.save();c.translate(cx,cy);c.rotate(ang)
poly(c,[[0,62],[7.5,10],[0,2],[-7.5,10]],'rgba(244,42,70,.5)')
seg(c,[[0,2],[0,62]],'rgba(244,42,70,.65)',1.3)
poly(c,[[0,-92],[9,-12],[0,4],[-9,-12]],RED)
poly(c,[[0,-92],[0,4],[-9,-12]],'rgba(120,8,28,.45)')
c.beginPath();c.arc(0,-18,3.2,0,TAU);c.fillStyle ='rgba(255,255,255,.75)';c.fill()
c.restore()
disk(c,cx,cy,6.5,RED)
disk(c,cx,cy,2.4,'#0b0b0b')
}
}
scenes.stamp ={
W:600,H:360,seed:8679,still:3.0,
alt:'A turned-handle rubber approval stamp presses a red APPROVED mark onto a sheet of paper.',
build(mk){
const bg = mk(c =>{
c.save();c.translate(300,242);c.rotate(-.06)
const PW = 412,PH = 188
rr(c,-PW / 2,-PH / 2,PW,PH,6,lgrad(c,-PW / 2,-PH / 2,PW / 2,PH / 2,[236,224,206,188,170]))
c.save();c.beginPath();c.roundRect(-PW / 2,-PH / 2,PW,PH,6);c.clip()
rr(c,-176,-74,118,10,3,G(62))
rr(c,-176,-58,72,5,2.5,G(112))
rr(c,110,-76,64,24,4,G(70));rr(c,116,-70,40,4,2,G(206));rr(c,116,-62,26,4,2,G(206))
seg(c,[[-176,-40],[176,-40]],G(62),2.4,'butt')
for (let k = 0;k < 4;k++){
seg(c,[[-158,-8 + k * 24],[176,-8 + k * 24]],'rgba(30,30,30,.3)',1.4,'butt')
rr(c,-176,-12 + k * 24,8,8,2,G(92))
rr(c,-150,4 + k * 24,[86,64,110,74][k],5,2,'rgba(30,30,30,.34)')
}
const sh =(inset,alpha)=>{
c.fillStyle ='rgba(18,14,12,'+ alpha +')'
c.beginPath();c.roundRect(-114 + inset,4 + inset *.32,228 - inset * 2,34 - inset *.62,9 - inset *.28);c.fill()
}
sh(0,.2);sh(7,.17);sh(15,.15);sh(23,.11)
c.beginPath();c.moveTo(PW / 2,PH / 2);c.quadraticCurveTo(PW / 2 - 34,PH / 2 - 4,PW / 2 - 4,PH / 2 - 34);c.closePath();c.fillStyle ='rgba(0,0,0,.18)';c.fill()
c.restore();c.restore()
})
const sprite = mk(c =>{
poly(c,[[194,140],[410,140],[422,156],[178,156]],lgrad(c,178,140,422,156,[228,198,160,118,78,48]))
rr(c,178,156,244,26,4,lgrad(c,180,158,424,184,[126,172,196,160,112,72,42]))
seg(c,[[182,157.5],[420,157.5]],'rgba(255,255,255,.72)',1.6,'butt')
seg(c,[[184,180.4],[418,180.4]],'rgba(0,0,0,.42)',1.4,'butt')
rr(c,252,162.5,96,14,2.5,lgrad(c,252,162.5,348,176.5,[248,228,194,162]))
for (const rx of [259,341]){disk(c,rx,169.5,2,G(52));disk(c,rx -.5,169,.7,G(222))}
rr(c,186,182,228,8,2,lgrad(c,188,182,414,190,[50,28,14,20,36]))
const steel =(x,w,stops)=> lgrad(c,x,0,x + w,0,stops)
rr(c,258,124,84,16,5,steel(258,84,[44,136,214,246,210,148,84,36]))
for (const x of [268,277,323,332]) seg(c,[[x,126.5],[x,137.5]],'rgba(20,20,20,.42)',1.2,'butt')
c.beginPath();c.moveTo(286,126);c.lineTo(280,106);c.lineTo(320,106);c.lineTo(314,126);c.closePath()
c.fillStyle = steel(280,40,[42,128,206,238,192,126,58]);c.fill()
c.beginPath();c.moveTo(289,108);c.bezierCurveTo(295,98,294,90,288,82)
c.bezierCurveTo(297,78,303,78,312,82);c.bezierCurveTo(306,90,305,98,311,108);c.closePath()
c.fillStyle = steel(286,28,[38,126,208,240,200,132,60]);c.fill()
ell(c,300,82,21,7.5,0,steel(279,42,[42,136,216,246,204,136,60]))
c.beginPath();c.moveTo(286,80);c.bezierCurveTo(292,70,292,62,287,54);c.lineTo(313,54)
c.bezierCurveTo(308,62,308,70,314,80);c.closePath()
c.fillStyle = steel(286,28,[40,130,212,242,198,130,58]);c.fill()
disk(c,300,38,22,rg(c,292,30,3,30,[250,226,188,140,92,52,28]))
c.beginPath();c.arc(300,38,21,-2.7,-1.3);c.strokeStyle ='rgba(255,255,255,.72)';c.lineWidth = 2.2;c.lineCap ='round';c.stroke()
c.beginPath();c.arc(300,38,22,.3,1.6);c.strokeStyle ='rgba(0,0,0,.5)';c.lineWidth = 2.4;c.stroke()
rr(c,295,11,10,10,4,steel(295,10,[58,178,236,140,54]))
})
return {bg,sprite}
},
compose(g,e){
g.drawImage(e.plate.bg,0,0)
let down,mark,lift = 0,since =-1
if (e.progress !== undefined){
const p = clamp(e.progress)
down = smooth(clamp(p /.55));mark = smooth(clamp((p -.55)/.18));lift = smooth(clamp((p -.75)/.25))
if (p >=.55 && p <.86) since =(p -.55)* 1.1
} else {
const P = 3.8,x =((e.t % P)+ P)% P
down = x <.55 ? 0:x <.9 ? pow((x -.55)/.35,1.8):x < 2.0 ? 1:x < 2.8 ? 1 - smooth((x - 2.0)/.8):0
mark = x <.9 ? 0:x < 3.3 ? smooth((x -.9)/.07):1 - smooth((x - 3.3)/.4)
if (x >=.9 && x < 1.5) since = x -.9
}
g.save();g.scale(e.sx,e.sy)
if (mark >.01){
g.save();g.translate(307,264);g.rotate(-.06);g.globalAlpha = mark *.94
g.strokeStyle = RED;g.lineJoin ='round'
g.lineWidth = 4.6;g.beginPath();g.roundRect(-99,-34,198,68,5);g.stroke()
g.globalAlpha = mark *.5;g.lineWidth = 2.2;g.beginPath();g.roundRect(-95,-30,190,60,3);g.stroke()
g.globalAlpha = mark *.96
g.lineWidth = 1.8;g.beginPath();g.roundRect(-86,-22,172,44,2);g.stroke()
text(g,'APPROVED',0,0,'700 30px Impact, "Arial Narrow", sans-serif',RED,'center',2)
g.restore()
}
g.restore()
const bounce = since >= 0 ?-3.2 * exp(-14 * since)* sin(34 * since):0
const dy = lerp(24,60,down)- lift * 22 + bounce
g.drawImage(e.plate.sprite,0,Math.round(dy * e.sy))
if (since >= 0){
const a = clamp(1 - since /.32)
if (a > 0){
g.save();g.scale(e.sx,e.sy);g.globalAlpha = a;g.strokeStyle = RED;g.lineCap ='round'
const r = 1 +(1 - a)*.35
for (const side of [-1,1]) for (let k = 0;k < 3;k++){
const x0 = 307 + side *(154 + k * 6)* r,y0 = 236 + k * 22
g.lineWidth = 2.6 - k *.4
g.beginPath();g.moveTo(x0,y0);g.lineTo(x0 + side *(14 + k * 4)* r,y0 - 5 + k * 5);g.stroke()
}
g.restore()
}
}
}
}
scenes.terminal ={
W:600,H:380,seed:8791,still:5.4,
alt:'A vintage CRT terminal types bloody history output in red on its screen.',
build(mk){
return {
base:mk(c =>{
c.save();c.translate(300,190);c.scale(.92,.92);c.translate(-300,-190)
poly(c,[[250,286],[350,286],[374,322],[226,322]],lgrad(c,0,286,0,322,[64,128,176,128,72]))
rr(c,178,318,244,18,9,lgrad(c,0,318,0,336,[186,150,108,62,38]))
poly(c,[[152,326],[448,326],[498,366],[102,366]],lgrad(c,0,326,0,366,[138,118,96,78,60]))
rr(c,102,362,396,15,4,lgrad(c,0,362,0,377,[116,82,56,36]))
seg(c,[[152,327],[448,327]],'rgba(255,255,255,.45)',1.5,'butt')
const rows =[[10,332.5,6.8],[10,341.5,6.9],[9,350.6,7],[8,359.8,7]]
for (let r = 0;r < rows.length;r++){
const n = rows[r][0],y0 = rows[r][1],h = rows[r][2]
const v =(y0 - 332)/ 32,L = lerp(174,134,v),R = lerp(426,466,v),kw =(R - L)/ n
for (let i = 0;i < n;i++){
if (r === 3 && i === 4) continue
const wide = r === 3 && i === 3
const xa = L + i * kw + 1.3,xb = xa + kw - 2.6 +(wide ? kw:0)
const z =(xa *.008)
poly(c,[[xa,y0],[xb,y0],[xb + 1.6,y0 + h],[xa - 1.6,y0 + h]],lgrad(c,0,y0,0,y0 + h + 1,[248,238,218,182,126]))
seg(c,[[xa +.8,y0 + h *.42],[xb -.8,y0 + h *.42]],'rgba(30,30,30,.35)',1.2,'butt')
}
}
rr(c,106,28,388,258,30,lgrad(c,110,32,490,284,[242,226,206,182,154,128,102,80,62]))
c.save();c.beginPath();c.roundRect(106,28,388,258,30);c.clip()
c.fillStyle ='rgba(255,255,255,.4)';rr(c,118,34,360,4,2,'rgba(255,255,255,.4)')
c.fillStyle ='rgba(0,0,0,.32)';rr(c,106,262,388,24,0,'rgba(0,0,0,.32)')
c.restore()
c.beginPath();c.roundRect(112,34,376,246,25);c.strokeStyle ='rgba(30,30,30,.45)';c.lineWidth = 1.6;c.stroke()
for (let k = 0;k < 4;k++) rr(c,392,43 + k * 4.5,72 - k * 6,2.2,1.1,'rgba(30,30,30,.55)')
rr(c,146,62,308,172,20,lgrad(c,146,62,454,234,[58,34,18,26,46,70]))
rr(c,153,69,294,158,14,lgrad(c,153,69,447,227,[30,16,10,14,24]))
rr(c,158,74,284,148,11,lgrad(c,158,80,442,222,[30,34,30,20,12]))
c.save();c.beginPath();c.roundRect(158,74,284,148,11);c.clip()
c.fillStyle ='rgba(255,255,255,.09)';poly(c,[[158,74],[266,74],[206,222],[158,222]],'rgba(255,255,255,.09)')
c.fillStyle ='rgba(255,255,255,.05)';poly(c,[[282,74],[322,74],[262,222],[222,222]],'rgba(255,255,255,.05)')
for (let y = 76;y < 222;y += 4){
c.fillStyle ='rgba(0,0,0,.3)';c.fillRect(158,y,284,1.3)
}
c.restore()
rr(c,156,242,92,17,4,lgrad(c,156,242,248,259,[70,138,204,168,106,54]))
rr(c,162,247.5,30,6,3,G(30));rr(c,200,247.5,38,6,3,G(30))
disk(c,416,250,8,lgrad(c,408,242,424,258,[70,160,210,120,48]))
disk(c,416,250,4.4,G(28));seg(c,[[416,250],[419,247]],G(180),1.4)
disk(c,440,250,8,lgrad(c,432,242,448,258,[70,160,210,120,48]))
disk(c,440,250,4.4,G(28));seg(c,[[440,250],[437,247]],G(180),1.4)
disk(c,472,250,5,G(30));disk(c,472,250,3.2,G(236));disk(c,471,249,1.2,G(255))
c.restore()
})
}
},
over(c,e){
const LINES =['> bloody history atlas','10:42  ivy   title draft','10:43  atlas approved','> ']
const total = LINES.reduce((a,l)=> a + l.length,0)+ LINES.length - 1
let typed,blink
if (e.progress !== undefined){typed = clamp(e.progress)* total;blink = true}
else {
const P = 7.6,x =((e.t % P)+ P)% P
typed = x <.3 ? 0:x < 4.4 ?(x -.3)/ 4.1 * total:x < 6.8 ? total:0
blink =(e.t * 1.7)% 1 <.58
}
let left = floor(typed)
c.save();c.translate(300,190);c.scale(.92,.92);c.translate(-300,-190)
c.save();c.beginPath();c.rect(166,84,270,132);c.clip()
c.font ='500 17px mono, ui-monospace, monospace'
c.textBaseline ='middle';c.textAlign ='left';c.fillStyle = RED
let curX = 180,curY = 103,done = false
for (let i = 0;i < LINES.length &&!done;i++){
const line = LINES[i]
const take = min(line.length,left)
if (take > 0){
const sub = line.slice(0,take)
c.fillText(sub,180,curY)
curX = 180 + c.measureText(sub).width
} else curX = 180
left -= take
if (take < line.length){done = true;break}
if (i < LINES.length - 1){left -= 1;curY += 29}
}
if (typed > 0 ||(e.progress === undefined && blink)){
if (blink){c.globalAlpha =.95;rr(c,curX + 1.5,curY - 10.5,10,21,1.5,RED);c.globalAlpha = 1}
}
for (let y = 86;y < 216;y += 4){c.fillStyle ='rgba(8,6,6,.34)';c.fillRect(166,y,272,1.3)}
c.restore()
c.restore()
}
}
scenes.mouse ={
W:600,H:360,seed:8903,still:.7,
alt:'A cast-metal computer mouse with polished ribs, two sculpted buttons and a knurled red scroll wheel.',
build(mk){
const M ={x:324,y:186,rot:-.4}
const world =(x,y)=>{const cs = cos(M.rot),sn = sin(M.rot);return [M.x + x * cs - y * sn,M.y + x * sn + y * cs]}
const exit = world(0,-149)
const cables =[
[[exit[0],exit[1]],[exit[0]- 30,exit[1]- 46],[152,6],[136,88]],
[[136,88],[126,154],[40,178],[62,250]]
]
const base = mk(c =>{
const cub =(cb,t)=>{
const u = 1 - t,p0 = cb[0],p1 = cb[1],p2 = cb[2],p3 = cb[3]
return [u * u * u * p0[0]+ 3 * u * u * t * p1[0]+ 3 * u * t * t * p2[0]+ t * t * t * p3[0],
u * u * u * p0[1]+ 3 * u * u * t * p1[1]+ 3 * u * t * t * p2[1]+ t * t * t * p3[1]]
}
for (const [w,col] of [[11.5,G(8)],[8.6,G(52)],[5.4,G(100)],[2,G(30)]]){
c.lineWidth = w;c.strokeStyle = col;c.lineCap ='round';c.lineJoin ='round'
c.beginPath();c.moveTo(cables[0][0][0],cables[0][0][1])
c.bezierCurveTo(cables[0][1][0],cables[0][1][1],cables[0][2][0],cables[0][2][1],cables[0][3][0],cables[0][3][1])
c.bezierCurveTo(cables[1][1][0],cables[1][1][1],cables[1][2][0],cables[1][2][1],cables[1][3][0],cables[1][3][1])
c.stroke()
}
for (const cb of cables){
for (let i = 1;i < 46;i++){
const t = i / 46,p = cub(cb,t),q = cub(cb,min(1,t +.012)),a = atan2(q[1]- p[1],q[0]- p[0]),side = i % 2 ? 1:-1
c.save();c.translate(p[0],p[1]);c.rotate(a)
c.strokeStyle = side > 0 ? G(196):G(158);c.lineWidth = 1.5;c.lineCap ='round'
c.beginPath();c.moveTo(-2.4,-4.4 * side);c.lineTo(2.6,4.4 * side);c.stroke()
c.restore()
}
}
c.save();c.translate(62,250);c.rotate(1.30)
rr(c,-9,-7.5,15,15,4,lgrad(c,0,-7.5,0,7.5,[34,108,178,118,46]))
rr(c,2,-10,11,20,4,lgrad(c,0,-10,0,10,[150,226,238,162,72,28]))
rr(c,11,-11.5,20,23,5,lgrad(c,0,-11.5,0,11.5,[40,100,168,220,238,192,122,58,24]))
seg(c,[[15,-7.6],[28,-7.6]],'rgba(255,255,255,.6)',1.4)
rr(c,28,-12.5,13,25,3,lgrad(c,0,-12.5,0,12.5,[96,190,232,176,86,34]))
for (let x = 30.2;x < 40;x += 2.4) seg(c,[[x,-10],[x,10]],'rgba(16,16,16,.55)',1.1,'butt')
rr(c,40,-9,9,18,2,lgrad(c,0,-9,0,9,[214,238,200,120,54]))
disk(c,46.6,-3.6,1.9,G(26));disk(c,46.6,3.6,1.9,G(26))
c.restore()
c.save();c.translate(M.x,M.y);c.rotate(M.rot)
const shell =()=>{
c.beginPath()
c.moveTo(0,-132);c.bezierCurveTo(34,-132,60,-106,64,-60)
c.bezierCurveTo(69,-4,68,56,50,98);c.bezierCurveTo(34,124,14,132,0,132)
c.bezierCurveTo(-14,132,-34,124,-50,98);c.bezierCurveTo(-68,56,-69,-4,-64,-60)
c.bezierCurveTo(-60,-106,-34,-132,0,-132);c.closePath()
}
shell();c.fillStyle = lgrad(c,-66,0,66,0,[16,46,92,148,204,240,232,198,152,100,52,22]);c.fill()
c.save();shell();c.clip()
c.fillStyle ='rgba(0,0,0,.4)';c.fillRect(-80,86,160,54)
c.fillStyle ='rgba(0,0,0,.34)';c.fillRect(-80,-140,18,280);c.fillRect(54,-140,24,280)
c.fillStyle ='rgba(255,255,255,.5)'
c.beginPath();c.ellipse(-30,-84,9,36,.22,0,TAU);c.fill()
c.beginPath();c.ellipse(22,-96,5,20,-.18,0,TAU);c.fill()
c.beginPath();c.moveTo(-70,-56);c.quadraticCurveTo(0,-46,70,-56)
c.strokeStyle ='rgba(4,4,4,.95)';c.lineWidth = 3.2;c.stroke()
c.beginPath();c.moveTo(-70,-52.4);c.quadraticCurveTo(0,-42.4,70,-52.4)
c.strokeStyle ='rgba(255,255,255,.5)';c.lineWidth = 1.3;c.stroke()
seg(c,[[0,-132],[0,-52]],'rgba(4,4,4,.95)',3.2,'butt')
seg(c,[[2.8,-127],[2.8,-54]],'rgba(255,255,255,.34)',1.1,'butt')
c.restore()
shell();c.strokeStyle ='rgba(6,6,6,.85)';c.lineWidth = 2;c.stroke()
const rib =(pts,w)=>{
seg(c,pts,G(10),w + 4.8);seg(c,pts,G(234),w);seg(c,pts.map(p =>[p[0]-.7,p[1]- 1.4]),G(255),max(1.2,w *.38))
}
rib([[-49,84],[-55,50],[-57,12],[-55,-22]],4)
rib([[49,84],[55,50],[57,12],[55,-22]],4)
rib([[-36,54],[-18,58],[0,59.5],[18,58],[36,54]],3.8)
rib([[-38,74],[-19,79],[0,80.5],[19,79],[38,74]],4)
rib([[-32,94],[-16,99],[0,100.5],[16,99],[32,94]],3.6)
rr(c,-17,-106,34,56,17,lgrad(c,-17,0,17,0,[236,190,126,64,26,36,84,150,206]))
rr(c,-13.5,-102,27,48,13.5,G(7))
c.beginPath();c.arc(0,-78,16.8,-2.75,-1.25);c.strokeStyle ='rgba(255,255,255,.72)';c.lineWidth = 1.8;c.lineCap ='round';c.stroke()
rr(c,-12,-152,24,21,5,lgrad(c,0,-152,0,-131,[54,132,204,224,176,108,48]))
for (const y of [-147,-142,-137]) seg(c,[[-11,y],[11,y]],'rgba(16,16,16,.5)',1.5)
c.restore()
})
return {base,M}
},
over(c,e){
const M = e.plate.M
const cs = cos(M.rot),sn = sin(M.rot)
const wx = M.x + 78 * sn,wy = M.y - 78 * cs
const phase = e.progress !== undefined ? e.progress * 42:e.t * 17
const R = 7.3,halfL = 23.6,cell = 1.5,dot = 1.36
const BAY =[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
c.save();c.translate(wx,wy);c.rotate(M.rot)
c.save();c.beginPath();c.roundRect(-R,-halfL,2 * R,2 * halfL,R);c.clip()
const cols = Math.ceil(2 * R / cell),rows = Math.ceil(2 * halfL / cell)
for (let j = 0;j < rows;j++) for (let i = 0;i < cols;i++){
const lx =-R +(i +.5)* cell,ly =-halfL +(j +.5)* cell
const u =(lx + R)/(2 * R)
const shade =.42 +.58 * exp(-(((u -.34)/.4)** 2))
const ridge =.5 +.5 * sin((ly * 1.15 + lx *.55 + phase)*(TAU / 6.2))
const inten = shade *(.6 +.4 * ridge)
const b =(BAY[(i & 3)+(j & 3)* 4]+.5)/ 16
c.fillStyle = inten > b ? RED:'#7c1022'
c.fillRect(lx - dot / 2,ly - dot / 2,dot,dot)
}
c.restore();c.restore()
}
}
scenes.crate ={
W:600,H:360,seed:9017,still:2.0,
alt:'A corrugated shipping container with a small sleeping boat bobbing on red water while z marks drift up.',
build(mk){
const bg = mk(c =>{
poly(c,[[402,118],[512,110],[512,280],[402,272]],lgrad(c,0,110,0,280,[26,15,11,16,24]))
poly(c,[[402,118],[512,110],[512,124],[402,132]],G(48))
poly(c,[[470,116],[512,110],[512,280],[470,270]],lgrad(c,0,110,0,280,[22,13,15,24]))
poly(c,[[402,118],[432,124],[432,270],[402,272]],lgrad(c,402,0,432,0,[56,40,22]))
seg(c,[[470,118],[470,272]],'rgba(255,255,255,.14)',1.4,'butt')
seg(c,[[486,130],[486,268]],'rgba(255,255,255,.08)',1.4,'butt')
rr(c,60,118,336,154,0,lgrad(c,0,118,0,272,[70,94,102,86,58]))
const n = 18,x0 = 64,span = 326,step = span / n
for (let i = 0;i < n;i++){
const x = x0 + i * step
rr(c,x,120,step - 2.2,150,4,lgrad(c,x,0,x + step - 2.2,0,[32,92,172,224,240,200,132,76,36]))
seg(c,[[x + 2,128],[x + 2,262]],'rgba(255,255,255,.26)',1.2,'butt')
seg(c,[[x + step - 5,128],[x + step - 5,262]],'rgba(0,0,0,.42)',1.4,'butt')
}
c.save();c.beginPath();c.rect(60,118,336,154);c.clip()
let og = c.createLinearGradient(0,118,0,272)
og.addColorStop(0,'rgba(0,0,0,.55)');og.addColorStop(.16,'rgba(0,0,0,0)');og.addColorStop(.84,'rgba(0,0,0,0)');og.addColorStop(1,'rgba(0,0,0,.5)')
c.fillStyle = og;c.fillRect(60,118,336,154)
og = c.createLinearGradient(60,0,396,0)
og.addColorStop(0,'rgba(0,0,0,.4)');og.addColorStop(.1,'rgba(0,0,0,0)');og.addColorStop(.88,'rgba(0,0,0,0)');og.addColorStop(1,'rgba(0,0,0,.35)')
c.fillStyle = og;c.fillRect(60,118,336,154)
c.restore()
rr(c,82,136,178,94,6,lgrad(c,82,136,260,230,[124,160,186,168,128,86,54]))
c.beginPath();c.roundRect(88,142,166,82,4);c.strokeStyle ='rgba(10,10,10,.55)';c.lineWidth = 2;c.stroke()
c.beginPath();c.roundRect(89.5,143.5,163,79,4);c.strokeStyle ='rgba(255,255,255,.38)';c.lineWidth = 1.2;c.stroke()
for (const [rx,ry] of [[90,144],[252,144],[90,222],[252,222]]){disk(c,rx,ry,3.6,G(44));disk(c,rx - 1,ry - 1,1.4,G(210))}
text(c,'BLOODY',171,172,'700 37px Impact, "Arial Narrow", sans-serif','rgba(22,22,22,.86)','center',3)
text(c,'042',171,204,'700 30px Impact, "Arial Narrow", sans-serif','rgba(22,22,22,.86)','center',3)
rr(c,104,216,62,3.4,1.7,'rgba(22,22,22,.55)')
rr(c,300,140,58,34,3,lgrad(c,300,140,358,174,[236,208,170,132,96]))
for (let k = 0;k < 4;k++) rr(c,305,145 + k * 6.5,34 -(k === 2 ? 12:0),2.4,1,G(36))
rr(c,344,145,9,24,2,G(52))
rr(c,42,100,362,20,4,lgrad(c,0,100,0,120,[198,224,178,118,64,38]))
seg(c,[[48,102.5],[398,102.5]],'rgba(255,255,255,.55)',1.6,'butt')
rr(c,42,270,362,20,5,lgrad(c,0,270,0,290,[128,168,158,108,58,34]))
seg(c,[[48,272],[398,272]],'rgba(255,255,255,.4)',1.5,'butt')
for (const y of [95,264]){
rr(c,38,y,30,31,4,lgrad(c,38,y,68,y + 31,[66,168,228,152,62,34]))
ell(c,53,y + 15,5.5,8,0,G(12));ell(c,52,y + 14,5.5,8,0,'rgba(255,255,255,.14)')
}
rr(c,390,98,20,194,4,lgrad(c,390,0,410,0,[56,154,226,170,94,38]))
for (const y of [94,262]){
rr(c,386,y,30,31,4,lgrad(c,386,y,416,y + 31,[66,168,228,152,62,34]))
ell(c,401,y + 15,5.5,8,0,G(12));ell(c,400,y + 14,5.5,8,0,'rgba(255,255,255,.14)')
}
poly(c,[[408,108],[512,100],[512,118],[408,124]],lgrad(c,0,100,0,124,[200,178,130,84,46]))
poly(c,[[408,272],[512,278],[512,291],[408,287]],lgrad(c,0,272,0,291,[154,128,92,58,34]))
seg(c,[[410,110],[512,102]],'rgba(255,255,255,.5)',1.4,'butt')
poly(c,[[512,104],[564,86],[577,262],[512,280]],lgrad(c,512,100,577,260,[52,104,158,182,142,88,44,26]))
c.save();c.beginPath();c.moveTo(512,104);c.lineTo(564,86);c.lineTo(577,262);c.lineTo(512,280);c.closePath();c.clip()
c.beginPath();c.moveTo(522,112);c.lineTo(556,100);c.lineTo(568,250);c.lineTo(522,264);c.closePath()
c.strokeStyle ='rgba(10,10,10,.42)';c.lineWidth = 2.4;c.stroke()
c.beginPath();c.moveTo(525,116);c.lineTo(554,105);c.lineTo(565,246);c.lineTo(525,258);c.closePath()
c.strokeStyle ='rgba(255,255,255,.28)';c.lineWidth = 1.3;c.stroke()
c.restore()
seg(c,[[512,106],[564,88]],'rgba(255,255,255,.62)',2.2,'round')
seg(c,[[565,90],[578,260]],'rgba(10,10,10,.55)',2.6,'round')
for (const [xa,ya,xb,yb] of [[526,104,531,276],[548,94,560,264]]){
seg(c,[[xa,ya],[xb,yb]],G(24),5.5,'round');seg(c,[[xa - 1,ya],[xb - 1,yb]],G(198),1.6,'round')
rr(c,xb - 11,yb - 16,22,8,3,lgrad(c,xb - 11,0,xb + 11,0,[70,190,230,120,44]))
}
})
const boat = mk(c =>{
c.save();c.translate(456,286);c.scale(1.15,1.15);c.translate(-456,-286)
c.beginPath();c.moveTo(394,262);c.lineTo(518,251)
c.quadraticCurveTo(516,274,486,288);c.lineTo(428,288)
c.quadraticCurveTo(406,283,394,262);c.closePath()
c.fillStyle = lgrad(c,394,252,520,288,[36,108,180,224,238,198,132,68,34]);c.fill()
c.save();c.clip()
c.fillStyle ='rgba(0,0,0,.45)';c.fillRect(390,276,140,14)
c.fillStyle ='rgba(0,0,0,.28)';c.fillRect(488,248,36,44)
c.restore()
seg(c,[[394,262],[518,251]],G(246),3.2,'round')
seg(c,[[397,265.5],[514,255]],G(54),1.6,'round')
seg(c,[[514,252],[521,224]],G(216),2.6,'round')
disk(c,521,223,3,G(236))
rr(c,428,224,48,40,4,lgrad(c,428,0,476,0,[56,146,214,206,148,88,42]))
rr(c,423,216,58,10,4,lgrad(c,423,0,481,0,[226,240,190,122,64]))
rr(c,438,232,15,14,2.5,G(14));rr(c,459,232,11,14,2.5,G(14))
seg(c,[[440,234],[449,243]],G(160),1.2)
rr(c,470,248,30,12,2,'rgba(255,255,255,.22)')
rr(c,481,232,14,34,3,lgrad(c,481,0,495,0,[44,142,212,132,42]))
rr(c,480,232,16,7,2,G(22))
disk(c,414,272,5.6,G(206));disk(c,414,272,3.6,G(22));disk(c,412.6,270.6,1.2,G(240))
c.restore()
})
return {bg,boat}
},
compose(g,e){
g.drawImage(e.plate.bg,0,0)
const tc = e.progress !== undefined ? e.progress * 5.6:e.t
const dy = 3.6 * sin(tc * 1.15),rot =.032 * sin(tc * 1.15 +.8)
const sx = e.sx,sy = e.sy,px = 456 * sx,py = 270 * sy
g.save();g.translate(px,py + dy * sy);g.rotate(rot)
g.drawImage(e.plate.boat,-px,-py)
g.restore()
g.save();g.scale(sx,sy)
g.lineCap ='round'
g.fillStyle = RED;g.globalAlpha =.22
g.beginPath();g.ellipse(456,294 + dy *.3,52,5,0,0,TAU);g.fill();g.globalAlpha = 1
const wave =(yB,amp,k,speed,xa,xb,w,alpha)=>{
g.beginPath()
for (let x = xa;x <= xb;x += 4){
const y = yB + amp * sin(x *.075 - tc * speed + k)+ amp *.38 * sin(x *.19 + tc * speed *.6 + k * 2)
x === xa ? g.moveTo(x,y):g.lineTo(x,y)
}
g.strokeStyle = RED;g.globalAlpha = alpha;g.lineWidth = w;g.stroke()
}
wave(290,4,0,1.7,380,570,2.6,.95)
wave(298,4.4,1.4,1.3,396,572,1.9,.62)
wave(305,3.4,2.6,1.0,418,568,1.5,.4)
wave(283,1.6,.7,2.0,398,432,1.4,.7)
g.globalAlpha = 1
if (tc >= 0){
for (let i = 0;i < 3;i++){
const u =(((tc *.27 + i / 3)% 1)+ 1)% 1
const size = 18 + u * 14
g.globalAlpha = sin(PI * u)*.96
text(g,'z',462 + u * 26 + i * 2,214 - u * 66,'700 '+ size +'px "Arial Narrow", Arial, sans-serif',RED)
}
g.globalAlpha = 1
}
g.restore()
}
}
const instances = new WeakMap()
const list =[]
const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)'):{matches:false}
let motion =(document.documentElement.dataset.motion ||(reduce.matches ?'off':'on'))==='on'
let rafId = 0,lastNow = 0,running = false
function effectiveDpr(){return min(window.devicePixelRatio || 1,2.5)}
function mount(canvas,name,opts){
name = name || canvas.dataset.ink ||'mic'
const scene = scenes[name]
if (!scene) return null
let inst = instances.get(canvas)
if (inst){
if (opts && opts.progress !== undefined){inst.progress = clamp(+opts.progress);if (inst.ready) paint(inst)}
return inst
}
if (!canvas.hasAttribute('role')) canvas.setAttribute('role','img')
if (!canvas.getAttribute('aria-label')) canvas.setAttribute('aria-label',scene.alt || name)
if (scene.cursor &&!canvas.closest('a')) canvas.style.cursor = scene.cursor
inst ={
canvas,name,scene,g:canvas.getContext('2d'),
w:0,h:0,pxW:0,pxH:0,sx:1,sy:1,plate:null,ready:false,
clock:motion ? 0:(scene.still ?? 0),visible:false,builtW:0,
ptr:{x:scene.W / 2,y:scene.H / 2,inside:false},
state:{},progress:opts && opts.progress !== undefined ? clamp(+opts.progress):undefined,
alive:true,resizeTimer:0
}
instances.set(canvas,inst)
list.push(inst)
canvas.addEventListener('pointermove',e =>{
const r = canvas.getBoundingClientRect()
if (!r.width) return
inst.ptr.x = clamp((e.clientX - r.left)/ r.width)* scene.W
inst.ptr.y = clamp((e.clientY - r.top)/ r.height)* scene.H
inst.ptr.inside = true
if (inst.ready &&(!motion ||!inst.visible)) paint(inst,.14)
},{passive:true})
const leave =()=>{
inst.ptr.inside = false
if (inst.ready &&(!motion ||!inst.visible)) paint(inst,.14)
}
canvas.addEventListener('pointerleave',leave)
canvas.addEventListener('pointercancel',leave)
if (window.ResizeObserver){
inst.ro = new ResizeObserver(()=>{
if (!inst.ready) return
const w = round(canvas.clientWidth * effectiveDpr())
if (abs(w - inst.builtW)> 2){clearTimeout(inst.resizeTimer);inst.resizeTimer = setTimeout(()=>{if (build(inst)) paint(inst)},140)}
})
inst.ro.observe(canvas)
}
return inst
}
function build(inst){
const {canvas,scene}= inst
const cw = canvas.clientWidth,ch = canvas.clientHeight
if (!cw ||!ch) return false
const dpr = effectiveDpr()
let pw = max(round(cw * dpr),scene.W * 2)
if (pw > 1900) pw = 1900
const ph = max(16,round(pw * scene.H / scene.W))
inst.pxW = pw;inst.pxH = ph;inst.builtW = pw
inst.sx = pw / scene.W;inst.sy = ph / scene.H
if (canvas.width !== pw) canvas.width = pw
if (canvas.height !== ph) canvas.height = ph
const mk =(draw,offset = 0)=> dither(pw,ph,inst.sx,inst.sy,draw,(scene.seed || 1)+ offset)
inst.plate = scene.build(mk,inst,scene)
inst.state ={}
inst.ready = true
return true
}
function paint(inst,dt){
if (!inst.ready ||!inst.plate) return
const g = inst.g,scene = inst.scene,pw = inst.pxW,ph = inst.pxH
if (g.canvas.width !== pw) return
const env ={
t:inst.clock,dt:dt || 0,ptr:inst.ptr,state:inst.state,progress:inst.progress,
W:scene.W,H:scene.H,sx:inst.sx,sy:inst.sy,plate:inst.plate,g
}
g.setTransform(1,0,0,1,0,0)
g.globalAlpha = 1;g.globalCompositeOperation ='source-over'
g.clearRect(0,0,pw,ph)
if (scene.compose) scene.compose(g,env)
else {
if (scene.under){g.save();g.scale(env.sx,env.sy);scene.under(g,env);g.restore()}
if (env.plate.base) g.drawImage(env.plate.base,0,0)
if (scene.over){g.save();g.scale(env.sx,env.sy);scene.over(g,env);g.restore()}
}
}
function initInstance(inst){
if (inst.ready) return
build(inst)
inst.clock = motion ? 0:(inst.scene.still ?? 0)
paint(inst)
}
function frame(now){
running = false
if (!motion){lastNow = 0;return}
const dt = lastNow ? min(.05,max(0,(now - lastNow)/ 1000)):0
lastNow = now
let again = false
for (let i = 0;i < list.length;i++){
const inst = list[i]
if (!inst.ready ||!inst.visible) continue
inst.clock += dt
paint(inst,dt)
again = true
}
if (again && motion){running = true;rafId = requestAnimationFrame(frame)} else lastNow = 0
}
function kick(){
if (running ||!motion) return
running = true;lastNow = 0
rafId = requestAnimationFrame(frame)
}
document.addEventListener('motionchange',e =>{
const state =(e.detail && e.detail.motion)|| document.documentElement.dataset.motion ||'on'
const on = state ==='on'
if (on === motion && list.length){}
motion = on
for (let i = 0;i < list.length;i++){
const inst = list[i]
if (!inst.ready) continue
inst.state ={}
if (on) inst.clock = 0
else {inst.clock = inst.scene.still ?? 0;paint(inst)}
}
if (on) kick();else if (running){cancelAnimationFrame(rafId);running = false;lastNow = 0}
})
function refresh(){
for (let i = 0;i < list.length;i++){
const inst = list[i]
if (inst.ready) paint(inst)
}
}
let ioInit = null,ioVis = null
function scan(){
const nodes =[...document.querySelectorAll('canvas[data-ink]:not([data-ink-bound])')]
if (!nodes.length) return
if (!ioInit &&'IntersectionObserver' in window){
ioInit = new IntersectionObserver(entries =>{
for (const en of entries){
const inst = instances.get(en.target)
if (inst && en.isIntersecting){initInstance(inst);ioInit.unobserve(en.target)}
}
},{rootMargin:'420px 0px'})
ioVis = new IntersectionObserver(entries =>{
for (const en of entries){
const inst = instances.get(en.target)
if (!inst) continue
inst.visible = en.isIntersecting
if (inst.visible){initInstance(inst);if (motion) kick()}
}
},{threshold:0})
}
for (const canvas of nodes){
canvas.dataset.inkBound ='1'
const name = canvas.dataset.ink ||'mic'
const scene = scenes[name]
if (!scene){canvas.dataset.inkError = name;continue}
if (!canvas.hasAttribute('width')||!canvas.hasAttribute('height')){
canvas.width = scene.W * 2;canvas.height = scene.H * 2
}
const inst = mount(canvas,name)
if (ioInit){ioInit.observe(canvas);ioVis.observe(canvas)}
else {inst.visible = true;initInstance(inst);if (motion) kick()}
}
}
function boot(){
scan()
if ('MutationObserver' in window){
let queued = false
new MutationObserver(()=>{
if (queued) return
queued = true
queueMicrotask(()=>{queued = false;scan()})
}).observe(document.body,{childList:true,subtree:true})
}
document.addEventListener('visibilitychange',()=>{
if (document.hidden){if (running){cancelAnimationFrame(rafId);running = false;lastNow = 0}}
else if (motion) kick()
})
window.addEventListener('resize',()=>{
for (const inst of list){
if (!inst.ready) continue
const w = round(inst.canvas.clientWidth * effectiveDpr())
if (abs(w - inst.builtW)> 2){clearTimeout(inst.resizeTimer);inst.resizeTimer = setTimeout(()=>{build(inst);paint(inst)},160)}
}
},{passive:true})
if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh)
}
window.Ink ={
scenes,
scan,
draw(canvas,name,opts ={}){
const inst = mount(canvas,name,opts)
if (!inst) return null
if (!inst.ready) initInstance(inst)
if (opts.progress !== undefined) inst.progress = clamp(+opts.progress)
else if ('progress' in opts) inst.progress = undefined
paint(inst)
return inst
},
redraw(canvas){
const inst = instances.get(canvas)
if (inst && inst.ready) paint(inst)
}
}
if (document.readyState ==='complete') boot()
else document.addEventListener('DOMContentLoaded',boot,{once:true})
})()