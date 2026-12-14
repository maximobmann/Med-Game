// Each layer adds a ring of filaments around a shared nucleus.
function drawCell(ctx, level, x, y, radius, growth = 1, spin = 0) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(radius/100,radius/100)
  ctx.rotate(spin)
  const dark = '#07594e', green = '#18a88b', light = '#89e8c6'
  function circle(cx,cy,r,fill,stroke,width=1) {
    ctx.beginPath()
    ctx.arc(cx,cy,r,0,Math.PI*2)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  }
  function sphere(r,colors) {
    const gradient=ctx.createRadialGradient(-r*.32,-r*.36,0,0,0,r)
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color))
    circle(0,0,r,gradient,dark,1.7)
  }
  const rings = level+1
  for(let i=rings-1;i>=0;i--){
    const t=Math.max(0,Math.min(1,growth*rings-i))
    if(!t) continue
    ctx.save()
    ctx.scale(t,t)
    ctx.rotate((i%2?-1:1)*spin+i*.35)
    const n=6+i*5
    const r=54+7*i
    const length=level===0?0:9+i*2
    if(i>0){
      for(let j=0;j<n;j++){
        ctx.rotate(2*Math.PI/n)
        ctx.beginPath()
        ctx.moveTo(0,r-23)
        const w=i%2?9:15
        ctx.bezierCurveTo(-w,r-6,-w,r,0,r+length)
        ctx.bezierCurveTo(w,r,w,r-6,0,r-23)
        ctx.fillStyle=i%2?'#54c6aa80':'#d1fae8ac'
        ctx.fill()
        ctx.strokeStyle=i%2?dark:green
        ctx.lineWidth=1.7
        ctx.stroke()
        circle(0,r+length,3.4,i%2?dark:green)
      }
    }
    circle(0,0,r,'#b8f2d7a8',dark,2)
    ctx.restore()
  }
  sphere(49,['#ffffff','#c3f7dc','#64cbb3','#e5fff0'])
  for(let i=0;i<6+level*2;i++){
    ctx.rotate(2*Math.PI/(6+level*2))
    circle(0,36,i%2?2:4,i%2?dark:'#ffffff96',green)
  }
  sphere(22+level,['#99f6cc','#10a886',dark,'#023d38'])
  if(level===5){
    ctx.fillStyle='white'
    ctx.beginPath()
    for(let i=0;i<8;i++){
      ctx.lineTo(0,i%2?6:21)
      ctx.rotate(Math.PI/4)
    }
    ctx.fill()
  }
  ctx.restore()
}
const cellIcons=Array.from({length:6},(_,i)=>{
  const c=document.createElement('canvas')
  c.width=c.height=400
  drawCell(c.getContext('2d'),i,200,200,184)
  return c.toDataURL()
})
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
function bloom(level,canvas=document.querySelector('#cell')){
  cancelAnimationFrame(canvas.frame)
  const ctx=canvas.getContext('2d')
  const start=performance.now()
  function paint(now){
    const t=reducedMotion.matches?1:Math.min(1,(now-start)/(800+level*150))
    ctx.clearRect(0,0,800,800)
    const stage=1-(1-t)**3
    for(let i=0;i<(level+1)*12;i++){
      const a=i*2.4+t*.4
      const distance=(100+stage*300)*(.65+(i%7)*.055)
      ctx.fillStyle='rgba(14,147,119,'+Math.sin(Math.PI*t)+')'
      ctx.beginPath()
      ctx.arc(400+distance*Math.cos(a),400+distance*Math.sin(a),3+i%6,0,Math.PI*2)
      ctx.fill()
    }
    if(stage>0) drawCell(ctx,level,400,400,315*Math.min(1,stage*3),stage,(1-stage)*-1.3)
    if(t<1) canvas.frame=requestAnimationFrame(paint)
  }
  canvas.frame=requestAnimationFrame(paint)
}

// Positions in the arena are stored as fractions so a phone can rotate mid-shot.
const arena = (() => {
  const find=selector=>document.querySelector(selector)
  const canvas = document.querySelector('#world')
  const ctx = canvas.getContext('2d')
  const backdrop = document.createElement('canvas')
  const tau=Math.PI*2
  let w,h,box,entry,index,targets,angle,position,frame,last,flight,level,born,trail=[],effects=[]
  const rim=()=>Math.min(46,w*.064,box.h*.135)
  const start=()=>[.105,.54]
  const point=([x,y])=>[box.x+x*box.w,box.y+y*box.h]
  const range=()=>Math.hypot(box.w,box.h)*(.61+level*.235)
  const radius=()=>rim()*(.94+level*.135)
  function circle(c,x,y,r,fill,stroke,width=1){
    c.beginPath();c.arc(x,y,r,0,tau)
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
  }
  function glow(c,x,y,r,inner,outer){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,inner);g.addColorStop(1,outer)
    circle(c,x,y,r,g)
  }
  function landscape(){
    backdrop.width=canvas.width;backdrop.height=canvas.height
    const c=backdrop.getContext('2d')
    c.scale(canvas.width/w,canvas.height/h)
    let seed=317
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    const bg=c.createLinearGradient(0,0,0,h)
    bg.addColorStop(0,'#e9fbf5');bg.addColorStop(.52,'#bcf2e6');bg.addColorStop(1,'#74d9c7')
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    glow(c,w*.5,h*.24,w*.56,'#ffffffb0','#ffffff00')
    for(let i=0;i<170;i++){
      const x=random()*w,y=random()*h,r=random()**3*32+2
      glow(c,x,y,r,'#ffffff70','#ffffff00')
    }
    // Translucent folds of tissue with an outer cellular lining.
    for(const bottom of [false,true]){
      c.save()
      if(bottom){c.translate(0,h);c.scale(1,-1)}
      for(let layer=0;layer<3;layer++){
        const boundary=x=>{
          const u=x/w
          return h*((bottom?.265:.074)+(.16+layer*.025)*Math.pow(2*u-1,4)-layer*.077+.036*Math.sin(u*14+layer+bottom*4)+.012*Math.cos(u*31+layer))
        }
        c.beginPath();c.moveTo(0,0)
        for(let x=0;x<w+4;x+=3)c.lineTo(x,boundary(x))
        c.lineTo(w,0);c.closePath()
        c.fillStyle=bottom?['#45caba52','#13ac9e60','#008e867a'][layer]:['#78dbc442','#4dcab450','#1fae9f40'][layer]
        c.fill();c.lineWidth=2;c.strokeStyle='#ffffff83';c.stroke()
        for(let j=1;j<4;j++){
          c.beginPath()
          for(let x=0;x<w+4;x+=3)c.lineTo(x,boundary(x)-j*6)
          c.lineWidth=.8;c.strokeStyle='#138f842b';c.stroke()
        }
        for(let x=3;x<w;x+=9) circle(c,x,boundary(x)-5,2.6,'#ecfff97a')
      }
      c.restore()
    }
    for(let i=0;i<460;i++){
      const x=random()*w,y=random()*h
      circle(c,x,y,random()*1.8,random()>.5?'#ffffff9a':'#01827223')
    }
  }
  function resize(){
    if(!canvas.clientWidth || typeof entries==='undefined' || !entries) return
    w=canvas.clientWidth;h=canvas.clientHeight
    const scale=Math.min(devicePixelRatio,2)
    canvas.width=w*scale;canvas.height=h*scale
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    const top=find('#question').getBoundingClientRect().bottom-canvas.getBoundingClientRect().top
    const floor=find('#dock').getBoundingClientRect().top-canvas.getBoundingClientRect().top
    const pad=Math.min(60,w*.08,Math.max(10,(floor-top)*.14))
    box={x:pad,y:top+pad,w:w-2*pad,h:Math.max(50,floor-top-2*pad)}
    landscape()
  }
  const observer=new ResizeObserver(resize)
  for(const el of [canvas,document.querySelector('#question'),document.querySelector('#dock')])observer.observe(el)

  function microbe(x,y,r,t){
    ctx.save();ctx.translate(x,y);ctx.rotate(t);ctx.scale(r/60,r/60)
    ctx.globalAlpha=.45
    for(let i=0;i<32;i++){
      ctx.rotate(tau/32)
      ctx.beginPath();ctx.moveTo(0,54);ctx.quadraticCurveTo(4,65,Math.sin(i+t)*6,73)
      ctx.strokeStyle='#159e96';ctx.lineWidth=2;ctx.stroke()
      circle(ctx,Math.sin(i+t)*6,73,2.8,'#189b90')
    }
    circle(ctx,0,0,58,'#79dcca','#ffffff',3)
    circle(ctx,0,0,52,'#adf1da','#1cb69e',2)
    for(let i=0;i<18;i++)circle(ctx,Math.sin(i*4)*40,Math.cos(i*5)*28,2+i%5,'#15958170')
    circle(ctx,7,3,25,'#299f98','#ecfff0',3)
    circle(ctx,1,-5,9,'#77dac6')
    ctx.restore()
  }
  function nutrient(x,y,i,t){
    const r=Math.min(17,w*.033,box.h*.066)+Math.sin(t*3+i)*1.3
    glow(ctx,x,y,r*2.5,'#fff197','#fff29600')
    circle(ctx,x,y,r+3,'#ffffff75','#ffffff',1.5)
    const g=ctx.createRadialGradient(x-r*.3,y-r*.4,0,x,y,r)
    g.addColorStop(0,'#fff5a2');g.addColorStop(.6,'#ffcc50');g.addColorStop(1,'#ee9925')
    circle(ctx,x,y,r,g,'#df9324')
    ctx.save();ctx.translate(x,y);ctx.rotate(.15*Math.sin(t+i))
    ctx.beginPath()
    for(let j=0;j<8;j++){ctx.lineTo(0,r*(j%2?.27:.8));ctx.rotate(tau/8)}
    ctx.fillStyle='white';ctx.fill();ctx.restore()
  }
  function player(x,y,t,growth){
    const r=rim()
    ctx.save();ctx.translate(x,y)
    const size=r*(1+.03*Math.sin(3*t)+.055*(level+1)*growth)
    ctx.scale(size/50,size/50)
    glow(ctx,0,7,84,'#02766579','#007a7300')
    if(entry) drawCell(ctx,level,0,0,69,growth,t*.12)
    for(let i=0;i<15;i++){
      ctx.rotate(tau/15)
      circle(ctx,0,48,4+Math.sin(t*3+i),'#3dbe9d','#078778',1.7)
    }
    const g=ctx.createRadialGradient(-14,-22,0,0,0,49)
    g.addColorStop(0,'#adffdf');g.addColorStop(.68,'#4fdfb5');g.addColorStop(1,'#0ba691')
    circle(ctx,0,0,49,g,'#047466',3)
    circle(ctx,0,0,44,null,'#b0ffe6',2)
    for(let i=0;i<20;i++)circle(ctx,Math.cos(i*2)*37,Math.sin(i*2)*37,1.4+i%3,'#03786c43')
    circle(ctx,-18,-28,6,'#ffffffba');circle(ctx,-7,-33,3,'#ffffffba')
    const dx=5*Math.cos(angle),dy=5*Math.sin(angle)
    for(let side of [-1,1]){
      circle(ctx,dx+side*16,dy-2,7,'#073e41')
      circle(ctx,dx+side*16+2,dy-5,2.4,'white')
      circle(ctx,dx+side*24,dy+8,4,'#ffbaa0')
    }
    ctx.beginPath();ctx.moveTo(dx-7,dy+8);ctx.quadraticCurveTo(dx,dy+17,dx+7,dy+8)
    ctx.lineWidth=3;ctx.lineCap='round';ctx.strokeStyle='#06483e';ctx.stroke()
    ctx.restore()
  }
  function step(p,d,distance){
    for(let i=0;i<2;i++){
      p[i]+=distance*d[i]/(i?box.h:box.w)
      if(p[i]<0||p[i]>1){
        p[i]=p[i]<0?-p[i]:2-p[i];d[i]*=-1
      }
    }
  }
  function aimPath(){
    if(entry){
      ctx.save()
      ctx.strokeStyle='#118f802e'
      ctx.lineWidth=1.5
      ctx.setLineDash([6,7])
      ctx.strokeRect(box.x,box.y,box.w,box.h)
      ctx.restore()
    }
    const p=position.slice(),d=[Math.cos(angle),Math.sin(angle)]
    const length=entry?range():box.w*.27
    for(let s=0;s<length;s+=12){
      const [dx,dy]=d
      step(p,d,Math.min(12,length-s))
      if(entry && (dx!==d[0]||dy!==d[1])){
        const [x,y]=point(p)
        circle(ctx,x,y,8,'#ffffff','#087b72',2)
        circle(ctx,x,y,4,'#087b72')
      }else circle(ctx,...point(p),entry?3:2.5,entry?'#087b72ac':'#098b806d')
    }
    if(entry)circle(ctx,...point(p),8,'#ffffff82','#008372',2)
  }
  function updateHUD(){
    find('#food strong').textContent=nutrients()
    const done=entry?.shot.done
    find('#guide').textContent=!entry?'Rarer answers launch your cell farther.':flight?'Collecting nutrients…':done?
      (entry.shot.hits.length===5?'Perfect sweep! ': '')+entry.shot.hits.length+' / 5 nutrients collected':
      'Tap to aim, then launch. Bounce off the walls!'
    if(!entry)return
    for(const el of document.querySelectorAll('#progress button,#score,#stats,#edit'))el.disabled=!!flight
    const next=find('#next')
    next.disabled=!!flight
    next.innerHTML=(flight?'In flight':done?(fromReview||complete()?'View results':'Next question'):'Launch')+icon('arrow')
  }
  function launch(){
    if(!entry||entry.shot.done||flight)return
    flight={d:[Math.cos(angle),Math.sin(angle)],remaining:range()}
    updateHUD()
  }
  function move(dt){
    const distance=Math.min(flight.remaining,dt*Math.hypot(box.w,box.h)*.76)
    for(let left=distance;left>0;left-=5){
      step(position,flight.d,Math.min(left,5))
      const [x,y]=point(position)
      targets.forEach((p,i)=>{
        if(entry.shot.hits.includes(i))return
        const [tx,ty]=point(p)
        if(Math.hypot(tx-x,ty-y)<radius()+15){
          entry.shot.hits.push(i)
          effects.push({p,age:0})
          playTone(entry.shot.hits.length)
          updateHUD()
        }
      })
    }
    trail.push(position.slice())
    flight.remaining-=distance
    if(flight.remaining<=0){
      entry.shot.done=true
      entry.shot.position=position.slice()
      flight=null
      updateHUD()
      find('#next').focus({preventScroll:true})
    }
  }
  function paint(now){
    frame=requestAnimationFrame(paint)
    if(!w||modal.open||now-last<(flight?15:30))return
    const dt=Math.min(.12,(now-last)/1000)
    last=now
    const t=reducedMotion.matches?0:now/1000
    if(flight) move(dt)
    ctx.drawImage(backdrop,0,0,w,h)
    const s=Math.min(w/950,1)
    for(const [u,v,r] of [[.01,.27,85],[.94,.84,94],[.89,.095,31],[.28,.82,41],[.52,.35,17],[.12,.74,19],[.99,.39,39]]){
      microbe(w*u,h*v+Math.sin(t*.6+r)*8,r*s,t*.12+r)
    }
    for(let i=0;i<52;i++){
      const x=(i*251+Math.sin(t+i)*9)%w,y=(i*173+h-(t*9)%h)%h
      circle(ctx,x,y,1+i%6,'#ffffff32','#ffffffa0')
    }
    if(!entry?.shot.done&&!flight)aimPath()
    targets.forEach((p,i)=>{if(!entry?.shot.hits.includes(i))nutrient(...point(p),i,t)})
    trail=trail.slice(-28)
    trail.forEach((p,i)=>circle(ctx,...point(p),rim()*i/40,'#ffffff45'))
    if(!flight)trail.shift()
    effects=effects.filter(e=>e.age<.65)
    for(const e of effects){
      e.age+=dt
      const [x,y]=point(e.p)
      ctx.save();ctx.globalAlpha=Math.max(0,1-e.age/.65)
      for(let j=0;j<12;j++)circle(ctx,x+Math.sin(j*2.4)*100*e.age,y+Math.cos(j*2.4)*100*e.age,4,'#ffbd37')
      ctx.font='bold 22px DM';ctx.fillStyle='#046654';ctx.fillText('+1',x-10,y-80*e.age)
      ctx.restore()
    }
    const [x,y]=point(position)
    if(entry&&!entry.shot.done)circle(ctx,x,y,radius()+15,'#ffffff24','#ffffffc0',2)
    const age=(now-born)/1000
    player(x,y,t,reducedMotion.matches?1:Math.min(1,age/.7))
    if(!reducedMotion.matches && entry && !flight && !entry.shot.done && age<1.3){
      ctx.save()
      ctx.globalAlpha=Math.min(1,(1.3-age)*2)
      ctx.textAlign='center'
      ctx.fillStyle='#056456'
      ctx.font='bold 21px DM'
      ctx.fillText('+'+entry.answer.tier.points,x,y-radius()-22-age*30)
      ctx.restore()
    }
  }
  function aim(e){
    if(flight||entry?.shot.done)return
    const [x,y]=point(position),r=canvas.getBoundingClientRect()
    angle=Math.atan2(e.clientY-r.top-y,e.clientX-r.left-x)
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);aim(e)}
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))aim(e)}
  canvas.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Enter'].includes(e.key))return
    e.preventDefault()
    if(e.key===' '||e.key==='Enter')launch()
    else angle+=['ArrowUp','ArrowLeft'].includes(e.key)?-.055:.055
  }
  function stop(){cancelAnimationFrame(frame);flight=null}
  function load(e,i){
    stop()
    const keepAim=i===index && !entry && e
    entry=e;index=i;level=e?tiers.indexOf(e.answer.tier):-1
    position=e?.shot.position?.slice()||start()
    targets=[.31,.47,.61,.75,.9].map((x,j)=>[x,.5+.36*Math.sin(i*1.8+j*1.47-.6)])
    resize()
    if(!keepAim)angle=-.09
    effects=[];trail=[]
    last=born=performance.now()
    updateHUD()
    frame=requestAnimationFrame(paint)
  }
  return {launch,load,stop}
})()
