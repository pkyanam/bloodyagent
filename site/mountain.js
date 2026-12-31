;(()=>{
  let seed=14287
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const {sin}=Math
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
