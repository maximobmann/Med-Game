const $ = selector => document.querySelector(selector)
const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const points = n => n.toLocaleString('en-US')
const modal = $('#modal')
const input = $('#answer')
const TIME = 30
const roundDate = new Date()
const dateLabel = roundDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const day = Math.floor((Date.now() - Date.UTC(2026, 11, 13)) / 86400000)
const round = dailyCases(day)
const maximum = tiers.at(-1).points * round.length
let entries = round.map(() => ({}))
let current = 0, phase = 'start', shown = 0
let relaxed = false
try { relaxed = localStorage.getItem('helix-relaxed') === '1' } catch {}

// Career: points bank once per UTC day, so replays are practice.
let career = { points: 0, lastDay: null, robots: 0 }
try { career = { ...career, ...JSON.parse(localStorage.getItem('helix-career') || '{}') } } catch {}
function saveCareer() { try { localStorage.setItem('helix-career', JSON.stringify(career)) } catch {} }

// ---------- sound ----------
let audio, sound = false
function synth() { audio ??= new AudioContext(); audio.resume(); return audio }
function blip(freq, dur, vol, type = 'sine', delay = 0, to = null) {
  const a = synth(), osc = a.createOscillator(), gain = a.createGain(), t = a.currentTime + delay
  osc.type = type; osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(vol, t + .01)
  gain.gain.exponentialRampToValueAtTime(.0001, t + dur)
  osc.connect(gain).connect(a.destination); osc.start(t); osc.stop(t + dur + .02)
}
function hiss(dur, from, to, vol, delay = 0) {
  const a = synth(), n = Math.ceil(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const src = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain(), t = a.currentTime + delay
  src.buffer = buf; filter.type = 'bandpass'; filter.Q.value = 1.2
  filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + dur)
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(vol, t + dur * .2); gain.gain.exponentialRampToValueAtTime(.0001, t + dur)
  src.connect(filter).connect(gain).connect(a.destination); src.start(t); src.stop(t + dur)
}
function chord(root, ratios, dur, vol) { ratios.forEach((r, k) => blip(root * r, dur, vol, 'sine', k * .07)) }
const sounds = {
  slap: () => hiss(.14, 900, 300, .35),
  pat: () => hiss(.07, 500, 300, .18),
  stitch: () => blip(1760, .06, .04, 'triangle'),
  snip: () => { blip(2900, .03, .04, 'square'); blip(3400, .03, .04, 'square', .07) },
  click: () => blip(1250, .05, .05, 'square'),
  servo: () => blip(170, .55, .025, 'sawtooth', 0, 420),
  whoosh: () => hiss(.4, 300, 2600, .16),
  chime: () => chord(784, [1, 1.25, 1.5], .9, .05),
  zip: () => blip(380, .95, .035, 'triangle', 0, 1700),
  laser: () => blip(950, .7, .02, 'square', 0, 280),
  cheer: () => { hiss(1.5, 900, 2200, .12); chord(523.25, [1, 1.25, 1.5, 2], 1.3, .045) },
  alarm: () => { blip(880, .14, .06, 'square'); blip(660, .14, .06, 'square', .17) },
  beep: () => blip(520, .3, .06),
  error: () => blip(170, .2, .05, 'sawtooth', 0, 120),
}
theatre.onSound = name => { if (sound) sounds[name]?.() }
function playTone(i) {
  if (!sound) return
  const root = [261.63, 293.66, 329.63, 392, 440, 523.25][Math.max(0, Math.min(5, i))]
  chord(root, i === 5 ? [1, 1.25, 1.5, 2] : [1, 1.5], .7, .06)
}
function tick() { if (sound) blip(880, .06, .03) }
$('#audio').onclick = () => {
  sound = !sound
  $('#audio').setAttribute('aria-pressed', sound)
  $('#audio').title = sound ? 'Mute sound' : 'Turn sound on'
  $('#audio use').setAttribute('href', sound ? '#sound' : '#muted')
  if (sound) sounds.chime()
}

// ---------- dialogs and small pieces ----------
function dialog(title, content) {
  $('#dialogTitle').textContent = title
  $('#body').innerHTML = content
  if (!modal.open) modal.showModal()
}
$('#close').onclick = () => modal.close()
modal.onclick = e => {
  const r = modal.getBoundingClientRect()
  if (e.target === modal && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) modal.close()
}
modal.onclose = () => { timer.last = performance.now(); if (phase === 'ask') input.focus({ preventScroll: true }) }

const badge = t => '<span class="badge" style="--c:' + t.color + ';--i:' + t.ink + '">' + icon(t.icon) + t.name + ' · ' + t.points + '</span>'
const procedureList = () => tiers.map(t =>
  '<li style="--c:' + t.color + ';--i:' + t.ink + '"><i>' + icon(t.icon) + '</i><strong>' + t.name + '</strong><span>' + t.note + '</span><b>' + t.points + '</b></li>').join('')
$('#procedures').innerHTML = procedureList()
$('.when time').textContent = dateLabel

const scoreEndpoint = document.querySelector('meta[name="helix-scores"]')?.content
if (scoreEndpoint) $('.when span').textContent = 'Anonymous scores'
function careerCard(gained) {
  const r = rankFor(career.points)
  const into = r.next ? (career.points - r.rank.points) / (r.next.points - r.rank.points) : 1
  const caption = r.next ? points(r.next.points - career.points) + ' pts to ' + r.next.name : 'Highest rank reached'
  const practice = gained === 0 && career.lastDay === day
  return '<button class="rank" aria-label="Career ranks. Current rank ' + r.rank.name + '">' +
    '<small>Your rank</small><strong>' + r.rank.name + '</strong>' +
    (gained ? '<b>+' + points(gained) + '</b>' : practice ? '<b>Practice</b>' : '') + icon('chevron') + '</button>' +
    '<div class="bar"><i style="width:' + (into * 100).toFixed(1) + '%"></i></div>' +
    '<p class="small">' + points(career.points) + ' banked · ' + caption + '</p>'
}
$('#career').innerHTML = careerCard(career.lastDay === day ? 0 : undefined)
document.addEventListener('click', e => {
  if (!e.target.closest('.rank')) return
  const current = rankFor(career.points).rank
  dialog('Career ranks', '<p>Your first round each UTC day counts towards your career. Practice rounds don’t add points.</p>' +
    '<ol class="ladder">' + ranks.map((r, i) => '<li' + (current === r ? ' aria-current="step"' : '') + '><span>' +
      (i + 1) + '</span><strong>' + r.name + '</strong><span>' + points(r.points) + ' pts</span></li>').join('') +
      '</ol><p class="small">Ranks reflect game progress only. They don’t measure medical qualifications.</p>')
})

function comparison(value, entry) {
  const box = $('.comparison')
  const reference = distribution(round)
  const model = compareScores(reference, value)
  let busy = false
  function show(bins = {}, status = '') {
    if (!box.isConnected) return
    const stats = compareScores(bins, value)
    const live = stats.count > 0 && stats.sigma > 0
    const title = live ? 'Today’s scores' : 'Reference curve'
    const summary = live ? 'Above ' + points(stats.below) + ' of ' + points(stats.count) :
      status || (stats.count ? 'Awaiting more scores' : 'Model, no player data')
    const chart = curveSVG(live ? stats : model, live ? bins : {}, value, maximum)
    box.innerHTML = '<span class="curve-title"><strong>' + title + '</strong><span>' + summary + '</span>' + icon('chevron') + '</span>' + chart
    box.onclick = () => {
      const message = stats.count ? '<p>Your ' + value + ' points beat ' + points(stats.below) + ' of ' + points(stats.count) +
        ' first rounds today. ' + points(stats.tied) + ' scored the same. The average is ' + Math.round(stats.mean) + '.</p>' : ''
      const details = live ? 'The bars group actual totals in 50-point ranges. The bell curve uses their mean and standard deviation. Ties are excluded from your count of scores beaten.' :
        'This reference assumes every listed answer is equally likely, with seven correct answers. Its average is ' + Math.round(model.mean) + ' points. It is not a player ranking.'
      dialog('Score comparison', '<p><strong>' + title + ' · ' + points(value) + ' pts</strong></p>' + chart.replaceAll('sea', 'seaDialog') +
        message + '<p>' + details + '</p><p class="small">' +
        (scoreEndpoint ? 'Only the first round on each browser counts. This includes timed and relaxed play on this server. A shared curve appears once two different totals are available.' :
          'This copy runs without a shared scoreboard. The hosted game can compare first rounds across players.') + '</p>' +
        (scoreEndpoint ? '<button class="primary" id="refreshScores">Refresh scores</button>' : ''))
      if (scoreEndpoint) $('#refreshScores').onclick = () => { modal.close(); load() }
    }
  }
  async function load() {
    if (busy) return
    busy = true
    show({}, 'Checking scores…')
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)
    try {
      const options = entry ? {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(entry)} : {}
      const res = await fetch(scoreEndpoint + '?day=' + day, {...options, signal: controller.signal})
      if (!res.ok) throw Error()
      const bins = await res.json()
      if (Object.entries(bins).some(([k,n]) => !Number.isInteger(+k) || +k < 0 || +k > maximum || !Number.isSafeInteger(n) || n < 1)) throw Error()
      show(bins)
    } catch { show({}, 'Scores unavailable') }
    finally { clearTimeout(timeout); busy = false }
  }
  if (scoreEndpoint) load()
  else show()
}

$('#rules').onclick = () => dialog('How to play',
  '<ol class="steps"><li><strong>Answer fast.</strong> Each case has ' + TIME + ' seconds. Type one answer and press Operate.</li>' +
  '<li><strong>Go rare.</strong> Every correct answer heals the patient, but rarer answers earn finer surgery and more points.</li>' +
  '<li><strong>Climb the ranks.</strong> Your first round each day adds to your career, from Average person through Med student to Chief of surgery.</li></ol>' +
  '<ol class="procedures">' + procedureList() + '</ol>' +
  (scoreEndpoint ? '<p class="small">Your first daily total and a random round ID are saved for the shared chart. Typed answers stay here.</p>' : '') +
  '<p class="small">Small typos are forgiven. Tap the theatre to skip an animation. Relaxed mode on the start screen turns the timer off.</p>')

const relaxedBox = $('#relaxed')
relaxedBox.checked = relaxed
function showPace() { $('#pace').textContent = relaxed ? 'No timer' : TIME + 's per case' }
showPace()
relaxedBox.onchange = () => {
  relaxed = relaxedBox.checked
  showPace()
  try { localStorage.setItem('helix-relaxed', relaxed ? '1' : '0') } catch {}
}

// ---------- layout ----------
const fullscreen = $('#fullscreen')
const root = document.documentElement
if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
  fullscreen.hidden = false
  const expanded = () => document.fullscreenElement || document.webkitFullscreenElement
  fullscreen.onclick = async () => {
    try {
      if (expanded()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root)
    } catch {
      dialog('Full screen unavailable', '<p>This browser blocked full screen. You can still play in this window.</p>')
    }
  }
  const changed = () => {
    fullscreen.title = expanded() ? 'Exit full screen' : 'Enter full screen'
    fullscreen.setAttribute('aria-label', fullscreen.title)
    fullscreen.querySelector('use').setAttribute('href', expanded() ? '#contract' : '#expand')
    frame()
  }
  document.addEventListener('fullscreenchange', changed)
  document.addEventListener('webkitfullscreenchange', changed)
}

// CSS lays out an empty grid cell for the scene. Measure that cell so the
// camera follows actual controls, including wrapping, font loads and rotation.
const stage = $('#stage'), view = $('#view')
function frame() {
  if (stage.dataset.scene !== phase) stage.dataset.scene = phase
  const r = view.getBoundingClientRect(), s = stage.getBoundingClientRect()
  theatre.layout({ left: r.left - s.left, top: r.top - s.top, width: r.width, height: r.height, phase })
}
const observer = new ResizeObserver(frame)
observer.observe(view)
observer.observe(stage)
function fitViewport() {
  // On some phones the keyboard shrinks only the visual viewport. Respect
  // pinch zoom instead of resizing the game to compensate for it.
  const v = window.visualViewport
  if (v && v.scale === 1) {
    root.style.setProperty('--height', v.height + 'px')
    root.style.setProperty('--offset', v.offsetTop + 'px')
  }
  frame()
}
window.visualViewport?.addEventListener('resize', fitViewport)
window.visualViewport?.addEventListener('scroll', fitViewport)
addEventListener('resize', fitViewport)

function board() {
  theatre.board(round.map((q, i) => {
    const e = entries[i], t = e.answer?.tier
    return {
      topic: q.name, name: t?.name, color: t?.color, ink: t?.ink, miss: e.status === 'timeout' ? 'Woke up' : 'Referred',
      state: t ? 'done' : e.status ? 'miss' : i === current && (phase === 'ask' || phase === 'operating') ? 'now' : 'todo',
    }
  }))
}

// ---------- timer ----------
const timer = { left: TIME, running: false, last: 0, whole: TIME }
function startTimer() {
  timer.left = TIME; timer.whole = TIME; timer.running = !relaxed; timer.last = performance.now()
  $('#timer').hidden = relaxed
  drawTimer()
}
document.addEventListener('visibilitychange', () => { timer.last = performance.now() })
function drawTimer() {
  $('#timer i').style.transform = 'scaleX(' + timer.left / TIME + ')'
  $('#timer span').textContent = Math.ceil(timer.left) + 's'
  $('#timer').classList.toggle('low', timer.left <= 7)
}
function clockFrame(now) {
  requestAnimationFrame(clockFrame)
  const dt = Math.max(0, now - timer.last) / 1000
  timer.last = now
  theatre.clock(timer.left, TIME, phase === 'ask' && !relaxed)
  if (!timer.running || modal.open || document.hidden) return
  timer.left = Math.max(0, timer.left - dt)
  const whole = Math.ceil(timer.left)
  if (whole !== timer.whole) { timer.whole = whole; if (whole <= 5 && whole > 0) tick() }
  drawTimer()
  if (timer.left === 0) finish(null, 'timeout')
}
requestAnimationFrame(clockFrame)

function total() { return entries.reduce((sum, e) => sum + (e.answer?.tier.points || 0), 0) }
let scoreFrame
function countScore() {
  cancelAnimationFrame(scoreFrame)
  const from = shown, to = total(), begin = performance.now()
  shown = to
  const el = $('#score strong')
  if (reducedMotion.matches) { el.textContent = points(to); return }
  const step = now => {
    const p = Math.min(1, (now - begin) / 700)
    el.textContent = points(Math.round(from + (to - from) * (1 - (1 - p) ** 3)))
    if (p < 1) scoreFrame = requestAnimationFrame(step)
  }
  scoreFrame = requestAnimationFrame(step)
  $('#score').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 500 })
}

function dots() {
  $('#dots').innerHTML = round.map((q, i) => {
    const e = entries[i], t = e.answer?.tier
    const state = t ? t.name + ', ' + t.points + ' points' : e.status === 'timeout' ? 'time ran out' : e.status === 'skipped' ? 'referred' : 'not played yet'
    return '<span role="listitem" class="' + (i === current && phase !== 'results' ? 'now ' : '') + (e.status && !t ? 'miss' : '') + '"' +
      (t ? ' style="--c:' + t.color + '"' : '') + ' aria-label="Case ' + (i + 1) + ': ' + state + '"></span>'
  }).join('')
}

function enter(el) {
  el.hidden = false
  if (!reducedMotion.matches) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 250, easing: 'cubic-bezier(.2,.8,.2,1)' })
}

// ---------- the round ----------
function ask(i) {
  current = i; phase = 'ask'
  for (const id of ['#start', '#results', '#reveal', '#fast']) $(id).hidden = true
  const q = round[i]
  $('#topic').textContent = 'Case ' + (i + 1) + ' of ' + round.length + ' · ' + q.topic
  $('#prompt').textContent = q.prompt
  input.value = ''
  $('.input').classList.remove('lit')
  $('#error').textContent = ''
  $('#score').hidden = false
  $('#dots').hidden = false
  enter($('#entry'))
  dots(); board()
  theatre.start(q.art)
  frame()
  startTimer()
  input.focus({ preventScroll: true })
}

// A burst of colour from the answer box when an answer lands. Rarer tiers
// get a bigger ring, more sparks and a longer glow; the robot gets a rainbow.
function aura(t) {
  if (reducedMotion.matches) return
  const level = tiers.indexOf(t), box = $('.input').getBoundingClientRect(), s = stage.getBoundingClientRect()
  const x = box.left - s.left + box.width / 2, y = box.top - s.top + box.height / 2
  const robot = level === tiers.length - 1
  const add = (cls, css, frames, options) => {
    const el = document.createElement('div')
    el.className = 'aura ' + cls
    el.style.cssText = '--c:' + (css.c || t.color) + ';--i:' + t.ink + ';left:' + x + 'px;top:' + y + 'px;' + (css.extra || '')
    if (css.html) el.innerHTML = css.html
    stage.append(el)
    el.animate(frames, { easing: 'cubic-bezier(.16,.84,.3,1)', fill: 'both', ...options }).onfinish = () => el.remove()
  }
  $('.input').style.setProperty('--c', t.color)
  $('.input').classList.add('lit')
  add('wash', { extra: 'left:0;top:0;--x:' + x + 'px;--y:' + y + 'px' },
    [{ opacity: 0 }, { opacity: .55 + level * .09, offset: .18 }, { opacity: 0 }], { duration: 900 + level * 180 })
  add('glow', { extra: '--s:' + (220 + level * 40) + 'px' },
    [{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 750 + level * 120 })
  const rings = robot ? tiers.map(r => r.color) : [t.color, ...(level >= 3 ? [t.color] : [])]
  rings.forEach((c, k) => add('ring', { c, extra: '--s:' + (120 + level * 26) + 'px' },
    [{ transform: 'scale(.25)', opacity: 1 }, { transform: 'scale(' + (2.1 + level * .3) + ')', opacity: 0 }], { duration: 760 + level * 90, delay: k * 110 }))
  const sparks = 8 + level * 5
  for (let i = 0; i < sparks; i++) {
    const a = i / sparks * Math.PI * 2 + Math.random() * .4, d = 90 + level * 22 + Math.random() * 70
    const c = robot ? tiers[i % tiers.length].color : i % 3 ? t.color : '#ffffff'
    add('spark', { c }, [{ transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) scale(.2)', opacity: 0 }], { duration: 600 + Math.random() * 400 + level * 60 })
  }
  add('pop', { html: '+' + t.points + '<small>' + t.name + (robot ? '!' : '') + '</small>' },
    [{ transform: 'translate(-50%,-30%) scale(.6)', opacity: 0, easing: 'cubic-bezier(.2,1.4,.4,1)' }, { transform: 'translate(-50%,-110%) scale(1.08)', opacity: 1, offset: .12 },
      { transform: 'translate(-50%,-150%) scale(1)', opacity: 1, offset: .7 }, { transform: 'translate(-50%,-190%) scale(.95)', opacity: 0 }], { duration: 1500 + level * 120, easing: 'linear' })
}

function jackpot() {
  if (reducedMotion.matches) return
  const t = tiers.at(-1)
  const add = (cls, html, frames, options) => {
    const el = document.createElement('div')
    el.className = 'fx ' + cls
    el.style.cssText = '--c:' + t.color + ';--i:' + t.ink
    el.innerHTML = html
    stage.append(el)
    el.animate(frames, { fill: 'both', ...options }).onfinish = () => el.remove()
  }
  add('sweep', '', [{ backgroundPosition: '120% 0', opacity: 0 }, { opacity: 1, offset: .15 }, { backgroundPosition: '-20% 0', opacity: 0 }], { duration: 1500, easing: 'ease-in-out' })
  add('flash', '', [{ opacity: 0 }, { opacity: .8, offset: .1 }, { opacity: 0 }], { duration: 1100 })
  add('banner', '<small>Top procedure</small><strong>Robotic surgery</strong><span>+' + t.points + '</span>',
    [{ transform: 'translate(-50%,-50%) scale(.4) rotate(-4deg)', opacity: 0, easing: 'cubic-bezier(.2,1.5,.4,1)' },
      { transform: 'translate(-50%,-50%) scale(1.06) rotate(-2deg)', opacity: 1, offset: .12 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(-2deg)', opacity: 1, offset: .2 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(-2deg)', opacity: 1, offset: .84 },
      { transform: 'translate(-50%,-50%) scale(1.04) rotate(-2deg)', opacity: 0 }],
    { duration: 2800, easing: 'linear' })
}
theatre.onCue = name => { if (name === 'jackpot') jackpot() }

function finish(answer, status) {
  if (phase !== 'ask') return
  phase = 'operating'
  timer.running = false
  entries[current] = { answer, status, typed: input.value.trim() }
  if (answer) aura(answer.tier)
  input.blur()
  $('#entry').hidden = true
  $('#fast').hidden = false
  dots(); board()
  frame()
  const i = current
  const done = () => {
    $('#fast').hidden = true
    if (answer) { countScore(); playTone(tiers.indexOf(answer.tier)) }
    board()
    reveal(i)
  }
  if (answer) theatre.perform(tiers.indexOf(answer.tier), answer.tier.color, done)
  else theatre.miss(status === 'timeout' ? 'timeout' : 'skip', done)
}

$('form').onsubmit = e => {
  e.preventDefault()
  if (phase !== 'ask') return
  const answer = matchAnswer(round[current], input.value)
  if (!answer) {
    if (!reducedMotion.matches) $('.input').animate([0, -6, 6, -4, 0].map(x => ({ transform: 'translateX(' + x + 'px)' })), { duration: 280 })
    const near = suggestions(round[current], input.value)
    $('#error').textContent = input.value.trim() ? 'That’s not on this list. Try another answer.' : 'Type an answer first.'
    if (near.length) {
      // A typo that sits between answers: offer each instead of guessing.
      $('#error').innerHTML = 'Did you mean ' + near.map(n => '<button type="button" class="suggest">' + esc(n) + '</button>').join(near.length > 2 ? ', ' : ' or ') + '?'
      for (const b of $('#error').querySelectorAll('.suggest')) b.onclick = () => { input.value = b.textContent; $('#error').textContent = ''; input.focus() }
    }
    if (input.value.trim()) theatre.fumble()
    input.focus()
    return
  }
  finish(answer, 'answered')
}
input.oninput = () => { $('#error').textContent = '' }
$('#skip').onclick = () => finish(null, 'skipped')
const fast = () => { if (phase === 'operating') theatre.skip() }
$('#fast').onclick = fast
$('#world').onclick = fast
addEventListener('keydown', e => { if (!modal.open && !e.repeat && phase === 'operating' && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); fast() } })

$('#hint').onclick = () => {
  const q = round[current]
  dialog(q.name + ' hint', '<p>' + esc(q.hint) + '</p><p class="small">The timer pauses while this is open. Still stuck? Use a common answer. It only earns first aid.</p>' +
    '<button class="primary" id="starter">Use a common answer</button>')
  $('#starter').onclick = () => {
    input.value = q.answers.find(a => a[0] === tiers[0].points)[1]
    $('#error').textContent = ''
    modal.close()
  }
}

// Every accepted answer as chips in collapsible tiers, with a search box.
function answerKey(q, mine) {
  const own = tiers.find(t => q.answers.some(a => a[1] === mine && a[0] === t.points))
  return '<label class="find">' + icon('search') + '<input type="search" id="find" placeholder="Search ' + q.answers.length + ' answers" autocomplete="off" spellcheck="false"></label>' +
    '<div class="key">' + [...tiers].reverse().map(t => {
      const rows = q.answers.filter(a => a[0] === t.points)
      return '<details class="tier" style="--c:' + t.color + ';--i:' + t.ink + '"' + (t === own || t === tiers.at(-1) ? ' open' : '') + '><summary>' + badge(t) +
        '<span class="count">' + rows.length + '</span>' + icon('chevron') + '</summary><ul class="chips">' +
        rows.map(([, label, ...more]) => '<li' + (label === mine ? ' class="mine"' : '') + ' data-k="' + esc([label, ...more].map(n => normalize(q, n)).join('|')) + '"' +
          (more.length ? ' title="Also: ' + esc(more.join(', ')) + '"' : '') + '>' + esc(label) + '</li>').join('') + '</ul></details>'
    }).join('') + '</div><p class="none small" hidden>No listed answer matches. Try fewer letters.</p>'
}
function bindKey(q) {
  const box = $('#find'), sections = [...document.querySelectorAll('#body .tier')]
  const defaults = sections.map(d => d.open)
  box.oninput = () => {
    const k = normalize(q, box.value)
    let total = 0
    sections.forEach((d, i) => {
      let n = 0
      for (const li of d.querySelectorAll('li')) { const hit = !k || li.dataset.k.includes(k); li.hidden = !hit; n += hit }
      d.hidden = !!k && !n
      d.open = k ? n > 0 : defaults[i]
      d.querySelector('.count').textContent = k ? n + ' of ' + d.querySelectorAll('li').length : d.querySelectorAll('li').length
      total += n
    })
    $('#body .none').hidden = total > 0
  }
}

function reveal(i) {
  phase = 'reveal'
  for (const el of stage.querySelectorAll('.aura,.fx')) el.remove()
  const q = round[i], e = entries[i], t = e.answer?.tier
  const last = i === round.length - 1
  const rarest = q.answers.filter(a => a[0] === tiers.at(-1).points).map(a => a[1])
  let head, body
  if (t) {
    head = '<div class="medal" style="--c:' + t.color + ';--i:' + t.ink + '">' + icon(t.icon) + '</div>' +
      '<div><small>Recovery: ' + t.recovery + '</small><strong>' + t.title + '</strong></div><b class="gain" style="--c:' + t.color + '">+' + t.points + '</b>'
    const typed = e.typed && e.typed.toLowerCase() !== e.answer.label.toLowerCase() ? '<span class="small typed">' + (e.answer.corrected ? 'Autocorrected from' : 'You typed') + ' “' + esc(e.typed) + '”</span>' : ''
    body = '<p>Your answer: <strong>' + esc(e.answer.label) + '</strong>' + typed + '</p>' +
      (t === tiers.at(-1) ? '<p class="small">Top procedure. ' + (rarest.length > 1 ? 'Only ' + rarest.length + ' answers earn' : 'This is the only answer that earns') + ' the robot.</p>' :
        '<p class="small">The robot was waiting for ' + rarest.map(esc).join(' or ') + '.</p>')
  } else {
    const timeout = e.status === 'timeout'
    head = '<div class="medal miss">' + icon(timeout ? 'clock' : 'skipIcon') + '</div><div><small>' + (timeout ? 'Out of time' : 'Case referred') + '</small><strong>' +
      (timeout ? 'Patient woke up' : 'Sent elsewhere') + '</strong></div><b class="gain">+0</b>'
    body = '<p>A common answer was <strong>' + esc(q.answers[0][1]) + '</strong>. The rarest: <strong>' + rarest.map(esc).join(' or ') + '</strong>.</p>'
  }
  const el = $('#reveal')
  el.innerHTML = '<div class="head">' + head + '</div>' + rarity(t) + body +
    '<button id="answers">' + icon('list') + 'All ' + q.answers.length + ' accepted answers' + icon('chevron') + '</button>' +
    '<button class="primary" id="next">' + (last ? 'See results' : 'Next case') + icon('arrow') + '</button>'
  enter(el)
  frame()
  $('#answers').onclick = () => showAnswers(i)
  $('#next').onclick = () => last ? results() : ask(i + 1)
  $('#next').focus({ preventScroll: true })
}

// How far up the six procedures this answer climbed.
function rarity(t) {
  const level = t ? tiers.indexOf(t) : -1, top = tiers.length - 1
  const steps = top - level
  const note = !t ? 'Any listed answer starts the climb' : steps === 0 ? 'Top of the ladder' : steps === 1 ? 'One step from the robot' : steps + ' steps from the robot'
  return '<div class="rarity" role="img" aria-label="' + (t ? t.name + ', step ' + (level + 1) + ' of ' + tiers.length : 'No procedure') + '. ' + note + '">' +
    '<div class="bars">' + tiers.map((x, k) => '<i class="' + (k === level ? 'you' : k < level ? 'past' : 'ahead') + (k === top ? ' robot' : '') +
      '" style="--c:' + x.color + ';--k:' + k + ';--h:' + (40 + k * 12) + '%">' + (k === level ? '<b>You</b>' : '') + '<span>' + x.points + '</span></i>').join('') + '</div>' +
    '<small>' + note + '</small></div>'
}

function showAnswers(i) {
  const q = round[i]
  dialog('Case ' + (i + 1) + ' · ' + q.name, '<p class="prompt">' + esc(q.prompt) + '</p>' + answerKey(q, entries[i].answer?.label))
  bindKey(q)
}

function rankName() { return rankFor(career.points).rank.name }
function shareText() {
  return 'Helix · Operating theatre · ' + dateLabel + '\n' +
    entries.map(e => e.answer ? e.answer.tier.emoji : '⬜').join('') + '\n' +
    points(total()) + ' / ' + points(maximum) + ' pts · ' + rankName()
}

function results() {
  phase = 'results'
  $('#reveal').hidden = true
  $('#start').hidden = true
  $('#score').hidden = true
  $('#dots').hidden = true
  dots(); board()
  theatre.idle()
  frame()
  // Re-read before banking so another open tab can't count a replay.
  try {
    const stored = JSON.parse(localStorage.getItem('helix-career'))
    if (stored && stored.lastDay >= career.lastDay) career = stored
  } catch {}
  let gained = 0
  const firstToday = career.lastDay == null || career.lastDay < day
  if (firstToday) {
    gained = total()
    career.points += gained
    career.robots += entries.filter(e => e.answer?.tier === tiers.at(-1)).length
    career.lastDay = day
    career.submission = scoreEndpoint ? {
      token: Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join(''),
      total: gained
    } : null
    saveCareer()
  }
  const answered = entries.filter(e => e.answer)
  const best = answered.reduce((d, e) => Math.max(d, tiers.indexOf(e.answer.tier)), -1)
  const sheet = $('#results .sheet')
  sheet.innerHTML = '<div class="summary"><p class="when">' + icon('calendar') + dateLabel + ' · Theatre list</p>' +
    '<h2 class="total">' + points(total()) + ' <span>/ ' + points(maximum) + ' pts</span></h2>' +
    '<p class="lede">' + (best < 0 ? 'No operations this time. Try again for a rare answer.' :
      answered.length + ' of ' + round.length + ' patients treated. Best: ' + badge(tiers[best])) + '</p><button class="comparison" aria-label="Score comparison and details"></button></div>' +
    '<div class="case-list"><h3>Case breakdown <small>Select a case to review</small></h3><ol class="schedule">' + entries.map((e, i) => {
      const t = e.answer?.tier
      return '<li><button data-i="' + i + '" aria-label="Case ' + (i + 1) + ', ' + esc(round[i].name) + ': ' + (t ? t.name + ', ' + t.points + ' points' : e.status === 'timeout' ? 'out of time' : 'referred') + '. Show answers">' +
        '<b>' + (i + 1) + '</b><span><strong>' + esc(round[i].name) + '</strong><small>' + esc(e.answer ? e.answer.label : round[i].topic) + '</small></span>' +
        (t ? badge(t) : '<span class="badge ghost">' + (e.status === 'timeout' ? 'Woke up' : 'Referred') + '</span>') +
        '<i class="mini-case" style="--c:' + (t?.color || '#e7eeee') + ';--i:' + (t?.ink || '#52666a') + '">' +
        icon(t?.icon || (e.status === 'timeout' ? 'clock' : 'skipIcon')) + (t?.points || 0) + '</i></button></li>'
    }).join('') + '</ol></div>' +
    '<div class="career">' + careerCard(firstToday ? gained || undefined : 0) + '</div>' +
    '<div class="actions"><button id="share">' + icon('copy') + 'Copy</button><button class="primary" id="replay">' + icon('again') + 'Play again</button></div>' +
    '<p class="next">' + icon('clock') + 'New list in <span id="countdown"></span></p>'
  comparison(total(), career.lastDay === day ? career.submission : null)
  enter($('#results'))
  clock()
  sheet.querySelectorAll('.schedule button').forEach(b => {
    b.onclick = () => showAnswers(+b.dataset.i)
  })
  $('#share').onclick = async () => {
    try { await navigator.clipboard.writeText(shareText()); $('#share').innerHTML = icon('copy') + 'Copied' }
    catch { dialog('Your result', '<textarea readonly rows="4">' + esc(shareText()) + '</textarea>'); $('#body textarea').select() }
  }
  $('#replay').onclick = () => restart()
  sheet.focus({ preventScroll: true })
}

function clock() {
  const el = $('#countdown')
  if (!el) return
  const seconds = 86400 - Math.floor(Date.now() / 1000) % 86400
  el.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
setInterval(clock, 1000)

function restart() {
  if (Math.floor((Date.now() - Date.UTC(2026, 11, 13)) / 86400000) !== day) {
    location.reload()
    return
  }
  cancelAnimationFrame(scoreFrame)
  entries = round.map(() => ({}))
  shown = 0
  $('#score strong').textContent = '0'
  ask(0)
}
$('#play').onclick = restart
dots(); board()
// Night shift: a dark theatre and interface. Follows the device until chosen.
let nightShift = matchMedia('(prefers-color-scheme: dark)').matches
try { const saved = localStorage.getItem('helix-night'); if (saved) nightShift = saved === '1' } catch {}
function applyShift() {
  root.dataset.shift = nightShift ? 'night' : 'day'
  theatre.night(nightShift)
  const b = $('#night')
  b.setAttribute('aria-pressed', nightShift)
  b.title = nightShift ? 'Day shift' : 'Night shift'
  b.querySelector('use').setAttribute('href', nightShift ? '#sun' : '#moon')
  $('meta[name=theme-color]').content = nightShift ? '#0b1428' : '#eff6f6'
}
$('#night').onclick = () => {
  nightShift = !nightShift
  try { localStorage.setItem('helix-night', nightShift ? '1' : '0') } catch {}
  applyShift()
}
applyShift()

theatre.start(round[0].art)
theatre.idle()
fitViewport()
