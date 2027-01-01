;(()=>{
let seed = 14287
const rand =()=>(seed = seed * 16807 % 2147483647)/ 2147483647
const {sin,abs,max}= Math
const W = 960,H = 420
const m = document.createElement('canvas');m.width = W;m.height = H
const p = m.getContext('2d')
const img = p.createImageData(W,H),d = img.data
const ridge = new Float32Array(W)
let drift = 0
for (let x = 0;x < W;x++){
drift = drift *.95 +(rand()-.5)* 7
ridge[x]= 82 + abs(x - 723)*.63 + 10 * sin(x / 31)+ 5 * sin(x / 13 + 1.3)+ drift
}
const sstep =(a,b,v)=>{let t =(v - a)/(b - a);t = t < 0 ? 0:t > 1 ? 1:t;return t * t *(3 - 2 * t)}
for (let x = 0;x < W;x++){
const top = ridge[x]
for (let h = Math.max(0,Math.ceil(top));h < H;h++){
const depth = h - top
const term = sstep(688,836,x + depth *.32 + 20 * sin(h *.031)+ 12 * sin(x *.021 + h *.045))
let light = 1 - term *.9
light *= 1 -.5 * sstep(120,330,depth)
const tex =.5 +.5 *(sin(x *.071 + h *.109 + sin(h *.061))*.55 + sin(x *.031 - h *.047)*.3 + sin(h *.022 + x *.014)*.25)
const snow = max(0,1 - depth /(30 + 16 * sin(x *.1)))*(.5 +.5 * sin(x *.23 + h *.02))
let dens =.05 +.7 * light *(.44 +.56 * tex)+.26 * snow * light
if (depth < 2.4) dens = max(dens,.74 - depth *.2)
if (rand()< dens){
const k =(h * W + x)* 4,t = 20 + Math.floor(rand()* 9)
d[k]= t;d[k + 1]= t - 2;d[k + 2]= t - 3;d[k + 3]= 255
}
}
}
p.putImageData(img,0,0)
for (const el of document.querySelectorAll('.mount')) el.style.backgroundImage ='url('+ m.toDataURL()+')'
})()