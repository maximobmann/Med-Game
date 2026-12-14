const find = selector => document.querySelector(selector)
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
const modal = find('#modal')
const input = find('input')
const best = tiers.at(-1)
const points = n => n.toLocaleString('en-US')
const plural = n => n + (n === 1 ? ' answer' : ' answers')
const roundDate = new Date()
const day = Math.floor((roundDate - Date.UTC(2026,11,13)) / 86400000)
const start = (day % samples.length + samples.length) % samples.length
const round = [...samples.slice(start), ...samples.slice(0,start)]
const maximum = best.points * round.length
let entries, current, fromReview, summaryOpen
let audio, sound = false

function playTone(i) {
  if (!sound) return
  audio ??= new AudioContext()
  audio.resume()
  const root = [261.63,293.66,329.63,392,440,523.25][i]
  const notes = i === tiers.length-1 ? [1,1.25,1.5,2] : [1,1.5]
  notes.forEach((ratio, k) => {
    const osc = audio.createOscillator(), gain = audio.createGain()
    const t = audio.currentTime + k*.07
    osc.frequency.value = root*ratio
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(.065,t+.015)
    gain.gain.exponentialRampToValueAtTime(.0001,t+.62)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t+.63)
  })
}
find('#audio').onclick = () => {
  sound = !sound
  find('#audio').setAttribute('aria-pressed',sound)
  find('#audio').title = sound ? 'Mute sound' : 'Turn sound on'
  find('#audio use').setAttribute('href',sound ? '#sound' : '#muted')
  playTone(1)
}

// Coordinates are percentages of the free space on each background axis.
const artwork = {
  skull: ['0 0', 'Human skull', 'The skull has eight cranial bones and fourteen facial bones. Most of their joints are seams called sutures.'],
  pituitary: ['0 0', 'Pituitary gland', 'This pea-sized gland sits just below the brain. A thin stalk connects it to the hypothalamus.'],
  molecule: ['50% 0', 'Molecular models', 'In a ball-and-stick model, the spheres represent atoms and the connecting rods represent chemical bonds.'],
  brain: ['100% 0', 'Human brain', 'The brain’s outer layer folds into ridges and grooves, fitting more surface area inside the skull.'],
  citrus: ['0 100%', 'Citrus fruit', 'The sparkling pulp of a citrus slice is made of thousands of tiny juice sacs. Each sac grows from the inner wall of the fruit.'],
  capsule: ['50% 100%', 'Medicine capsule', 'Some capsules contain many tiny pellets. Coatings on the pellets can control when they release their contents.'],
  wrist: ['100% 100%', 'Bones of the wrist', 'The carpal bones form an arch that makes up the floor and sides of the carpal tunnel.']
}
function specimen(key, target) {
  const [position,title] = artwork[key]
  target.style.backgroundPosition = position
  target.classList.toggle('skull',key === 'skull')
  find('#specimen').setAttribute('aria-label','Inspect '+title.toLowerCase())
}
find('#specimen').onclick = () => {
  const key = round[current].art
  const [,title,fact] = artwork[key]
  dialog(title,'<div class="exhibit"><i class="sample"></i></div><p>'+fact+'</p>')
  specimen(key,find('.exhibit i'))
}

function displayModel(answer) {
  find('#model').hidden = !answer
  find('#specimen').hidden = !!answer
  cancelAnimationFrame(find('#cell').frame)
  if (!answer) return
  const level = tiers.indexOf(answer.tier)
  find('#replay').innerHTML = icon('again')+' Replay<span>'+answer.tier.name+'</span>'
  find('#model').onclick = () => { bloom(level); playTone(level) }
  bloom(level)
}
function plate(tier) {
  return '<img class="engraving" alt="" src="'+cellIcons[tiers.indexOf(tier)]+'">'
}

function dialog(title, content) {
  find('#dialogTitle').textContent = title
  find('#body').innerHTML = content
  if (!modal.open) modal.showModal()
}
find('#close').onclick = () => modal.close()
for (const pop of [modal]) {
  pop.onclick = e => {
    const r = pop.getBoundingClientRect()
    if (e.target === pop && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) pop.close()
  }
}
find('#rules').onclick = () => dialog('How to play',
  '<div class="rule">'+icon('bulb')+'<div><strong>Think beyond the obvious</strong><p>Give one answer per question. Try a hint or skip and return using the progress bars.</p></div></div>'+
  '<div class="rule">'+plate(best)+'<div><strong>Find a Singularity</strong><p>Only one or two answers per question earn 150 points. Synonyms share a tier. Skips earn zero.</p></div></div>'+
  '<div class="rule">'+plate(tiers[2])+'<div><strong>Aim your cell</strong><p>Each answer powers one launch. Tap the arena or use arrow keys to aim, then launch. Bounce off walls to collect up to five golden nutrients. Rarer answers give more range and a wider reach. Nutrients are a separate challenge.</p></div></div>')
find('#demo').onclick = () => dialog('About this demo',
  '<p>Play seven sample questions with a fixed answer key. Their order rotates at midnight UTC. Rarity is assigned by hand, so other players cannot change your score.</p>'+
  '<p>Try another spelling if an answer is missing. You can edit answers and replay the round. Refreshing clears your progress.</p>')
find('#hint').onclick = () => {
  const q = round[current]
  dialog(q.topic+' hint','<p>'+q.hint+'</p><details><summary>Show an example answer</summary><p>'+q.answers[0][1]+'</p></details>')
}
function total() {
  return entries.reduce((sum, e) => sum+(e.answer?.tier.points || 0), 0)
}
function stats() {
  const answered = entries.filter(e => e.answer).length
  const skipped = entries.filter(e => e.skipped).length
  const collected = new Set(entries.filter(e => e.answer).map(e => e.answer.tier))
  dialog('Round stats','<div class="statScore">'+points(total())+' <small>/ '+points(maximum)+' pts</small></div>'+
    '<dl><div><dt>Answered</dt><dd>'+answered+'</dd></div><div><dt>Skipped</dt><dd>'+skipped+
    '</dd></div><div><dt>Remaining</dt><dd>'+(round.length-answered-skipped)+'</dd></div></dl>'+
    '<div class="row"><strong>Cell collection</strong><span>'+collected.size+' / '+tiers.length+'</span></div>'+
    '<p>'+nutrients()+' of 35 nutrients collected</p>'+
    '<button class="primary" id="goReview">Review answers '+icon('arrow')+'</button>')
  find('#goReview').onclick = () => { modal.close(); recap() }
}
find('#stats').onclick = find('#score').onclick = stats

function explore(index) {
  const t = tiers[index]
  const description = [
    'The most familiar answers, often the first that come to mind.',
    'Familiar answers just beyond the obvious choices.',
    'Less common answers that reward a little extra recall.',
    'Specialized answers that take a deeper knowledge of the subject.',
    'Unusual details just short of the highest tier.',
    'Only one or two distinct answers per question earn this tier. Different names for the same answer count once.'
  ]
  const key = summaryOpen ? '' : '<p>This question has <b>'+plural(tierSize(round[current], t))+'</b> in this tier.</p>'
  dialog('Rarity spectrum','<div id="inspect" style="--tint:'+t.color+'"><button id="tryCell" aria-label="Replay growth"><canvas width="800" height="800"></canvas></button><h3>'+t.name+' · '+t.points+
    ' pts</h3><p>'+description[index]+'</p>'+key+'</div><div class="choices">'+
    tiers.map((tier,i) => '<button aria-label="'+tier.name+'" aria-pressed="'+(index===i)+'" style="--tint:'+tier.color+'">'+plate(tier)+'</button>').join('')+'</div>')
  find('.choices').querySelectorAll('button').forEach((button,i) => {
    button.onclick = () => { explore(i); find('.choices [aria-pressed=true]').focus() }
  })
  const preview = find('#tryCell')
  preview.onclick = () => { bloom(index, preview.firstChild); playTone(index) }
  bloom(index, preview.firstChild)
  previewTier(t)
  playTone(index)
}
function previewTier(tier) {
  const label = find('#previewLabel')
  label.hidden = !tier
  if (tier) {
    label.style.color = tier.color
    label.textContent = tier.name+' · '+tier.points+' pts'
  }

}
modal.onclose = () => previewTier(null)
find('#scaleHelp').onclick = () => explore(5)
const tierButtons = tiers.map((tier, i) => {
  const button = document.createElement('button')
  button.className = 'tier'
  button.style.setProperty('--tint',tier.color)
  button.innerHTML = '<div class="prize">'+plate(tier)+'</div><strong>'+tier.name+'</strong><span>'+tier.points+' pts</span><b class="quantity" hidden></b>'
  button.onpointerenter = e => { if (e.pointerType==='mouse') previewTier(tier) }
  button.onpointerleave = () => { if (!modal.open) previewTier(null) }
  button.onfocus = () => { if (button.matches(':focus-visible')) previewTier(tier) }
  button.onblur = button.onpointerleave
  button.onclick = () => explore(i)
  find('#tiers').append(button)
  return button
})

const steps = round.map((q,i) => {
  const button = document.createElement('button')
  button.onclick = () => show(i)
  find('#progress').append(button)
  return button
})

function updateCollection() {
  tierButtons.forEach((button,i) => {
    const count = entries.filter(e => e.answer?.tier === tiers[i]).length
    const quantity = button.querySelector('.quantity')
    quantity.hidden = count === 0
    quantity.textContent = '×'+count
    button.classList.toggle('collected', count>0)
    button.setAttribute('aria-label',tiers[i].name+', '+tiers[i].points+' points, '+count+' earned')
  })
  previewTier(null)
}

function nutrients(){
  return entries.reduce((sum,e)=>sum+(e.shot?.hits.length||0),0)
}
function complete(){
  return entries.every(e=>e.skipped || e.shot?.done)
}

function show(index, edit = false) {
  const changed = current !== undefined && current !== index
  current = index
  summaryOpen = false
  const q = round[index]
  const entry = entries[index]
  const answer = entry.answer
  const submitted = !!answer && !edit
  find('.scale').hidden = true
  find('#viewer').hidden = true
  document.body.classList.remove('reviewing')
  find('#play').hidden = false
  find('#recap').hidden = true
  find('#step').innerHTML = 'Question '+(index+1)+' <span>of '+round.length+'</span>'
  find('#skipButton').hidden = submitted
  find('#skipButton span').textContent = edit ? 'Cancel' : fromReview ? 'Back' : 'Skip'
  steps.forEach((button,i) => {
    const e = entries[i]
    const state = e.answer ? e.answer.tier.name : e.skipped ? 'Skipped' : 'Unanswered'
    button.setAttribute('aria-label','Question '+(i+1)+' · '+round[i].topic+' · '+state)
    button.dataset.tip = (i+1)+' · '+round[i].topic+(e.answer ? ' · '+e.answer.tier.points+' pts' : '')
    button.style.setProperty('--earned',e.answer?.tier.color || '')
    button.classList.toggle('answered',!!e.answer)
    button.classList.toggle('skipped',e.skipped)
    if (i === index) button.setAttribute('aria-current','step')
    else button.removeAttribute('aria-current')
  })
  specimen(q.art,find('#specimen i'))
  find('#topic').textContent = q.topic
  find('#caption').innerHTML = icon('expand')
  find('#prompt').textContent = q.prompt
  if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    find('#question').animate([{opacity:.25,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'})
  }
  find('#topCount').textContent = 'Only '+plural(tierSize(q,best))+' can earn 150 points here.'
  find('form').hidden = submitted
  find('#result').hidden = !submitted
  find('#score strong').textContent = points(total())
  find('#score').setAttribute('aria-label','Round score, '+total()+' points')
  find('#error').textContent = ''
  find('#submit span').textContent = edit ? 'Update answer' : 'Submit'
  input.value = entry.draft
  tierButtons.forEach((button, i) => button.classList.toggle('earned',submitted && answer.tier === tiers[i]))
  if (submitted) {
    const {label,tier} = answer
    const end = fromReview || current === round.length-1
    find('#result').innerHTML = '<div class="earnedRow" style="--tint:'+tier.color+'">'+plate(tier)+
      '<div><strong>'+label+'</strong><span>'+tier.name+'</span></div><b>+'+tier.points+' pts</b></div>'+
      '<div class="actions"><button id="edit">'+icon('pen')+'Edit answer</button><button class="primary" id="next">'+
      (end ? 'View results' : 'Next question')+icon('arrow')+'</button></div>'
    find('#edit').onclick = () => { show(index,true); input.select() }
    find('#next').onclick = () => entry.shot.done ? advance() : arena.launch()
  }
  arena.load(submitted ? entry : null,index)
}

function advance() {
  if (fromReview || complete()) return recap()
  if (current === round.length-1) return show(entries.findIndex(e=>!e.skipped && !e.shot?.done))
  show(current+1)
  if (!find('form').hidden && matchMedia('(pointer:fine)').matches) input.focus({preventScroll:true})
}

input.oninput = () => {
  find('#error').textContent = ''
  entries[current].draft = input.value
}
find('form').onsubmit = event => {
  event.preventDefault()
  const answer = matchAnswer(round[current],input.value)
  if (!answer) {
    if (!reducedMotion.matches) find('.input').animate([0,-4,4,-3,0].map(x => ({transform:'translateX('+x+'px)'})),{duration:250})
    find('#error').textContent = 'No match in this demo. Check the spelling or try the hint.'
    input.focus()
    return
  }
  entries[current] = {answer, draft:answer.label, skipped:false,shot:{hits:[],done:false}}
  input.blur()
  playTone(tiers.indexOf(answer.tier))
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    find('#score').animate([{transform:'scale(1)'},{transform:'scale(1.12)', color:answer.tier.color},{transform:'scale(1)'}],{duration:450})
  }
  show(current)
  updateCollection()
  find("#world").focus({preventScroll:true})
}
find('#skipButton').onclick = () => {
  const entry = entries[current]
  if (entry.answer) {
    entry.draft = entry.answer.label
    return show(current)
  }
  if (!fromReview) entry.skipped = true
  advance()
}

function recap() {
  arena.stop()
  document.body.classList.add('reviewing')
  find('#viewer').hidden = false
  find('.scale').hidden = !complete()
  summaryOpen = true
  displayModel(entries.map(e=>e.answer).filter(Boolean).sort((a,b)=>b.tier.points-a.tier.points)[0])
  fromReview = true
  find('#play').hidden = true
  find('#recap').hidden = false
  tierButtons.forEach(b => b.classList.remove('earned'))
  find('#topCount').textContent = '1–2 top answers per question'
  const answered = entries.filter(e => e.answer).length
  const remaining = entries.findIndex(e => !e.shot?.done)
  find('#recap h2').innerHTML = points(total())+' <small>/ '+points(maximum)+' pts</small>'
  const count = new Set(entries.filter(e => e.answer).map(e => e.answer.tier)).size
  find('#summary').textContent = answered+' of '+round.length+' answered · '+count+' of '+tiers.length+' cells collected · '+nutrients()+' / 35 nutrients'
  find('#review').replaceChildren()
  entries.forEach((entry,i) => {
    const row = document.createElement('button')
    const answer = entry.answer
    const t = answer?.tier
    row.innerHTML = '<span>'+(i+1)+'</span><strong>'+(answer?.label || round[i].topic)+'</strong>'+
      (t ? '<span class="graded" style="color:'+t.color+'">'+plate(t)+t.name+'</span><b>'+t.points+'</b>' :
      '<span>'+(entry.skipped ? 'Skipped' : 'Unanswered')+'</span><b>0</b>')
    row.onclick = () => show(i)
    find('#review').append(row)
  })
  find('#resume').hidden = remaining < 0
  find('#resume').onclick = () => { fromReview = false; show(remaining) }
  find('#save').hidden = !answered
  find('#reset').hidden = !entries.some(e => e.skipped || e.answer)
  find('#recap h2').focus({preventScroll:true})
}
function restart() {
  entries = round.map(() => ({answer:null, draft:'', skipped:false}))
  fromReview = false
  show(0)
  updateCollection()
}
find('#reset').onclick = restart

find('#save').onclick = () => {
  const output = document.createElement('canvas')
  output.width = 1080
  output.height = 1350
  const ctx = output.getContext('2d')
  ctx.fillStyle = '#eef8f3'
  ctx.fillRect(0,0,output.width,output.height)
  ctx.fillStyle = '#26231f'
  ctx.textAlign = 'center'
  ctx.font = '550 72px DM, sans-serif'
  ctx.fillText('H E L I X',540,134)
  ctx.fillStyle = '#087866'
  ctx.font = '500 25px DM, sans-serif'
  ctx.fillText('DAILY CHALLENGE    /    '+find('time').textContent.toUpperCase(),540,184)
  const highest = Math.max(...entries.map(e=>tiers.indexOf(e.answer?.tier)))
  drawCell(ctx,highest,540,550,275)
  ctx.font = '500 88px DM, sans-serif'
  ctx.fillText(points(total())+' / '+points(maximum)+' pts',540,975)
  ctx.fillStyle = '#37322c'
  ctx.font = 'italic 35px DM, sans-serif'
  ctx.fillText(nutrients()+' / 35 nutrients',540,1045)
  entries.forEach((e,i) => {
    const x = 540+(i-(entries.length-1)/2)*130
    if (e.answer) drawCell(ctx,tiers.indexOf(e.answer.tier),x,1150,55)
    ctx.font = '550 34px DM, sans-serif'
    ctx.fillText(String(e.answer?.tier.points || 0),x,1261)
  })
  const link = document.createElement('a')
  link.href = output.toDataURL()
  link.download = 'Helix-'+roundDate.toISOString().slice(0,10)+'.png'
  link.click()
}

function clock() {
  if (new Date().toISOString().slice(0,10) !== roundDate.toISOString().slice(0,10)) {
    find('.date div').textContent = 'Refresh for the next round'
    return
  }
  const seconds = 86400-Math.floor(Date.now()/1000)%86400
  find('#countdown').textContent = [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
    .map(n => String(n).padStart(2,'0')).join(':')
}
find('time').textContent = roundDate.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
clock()
setInterval(clock,1000)
restart()
