const $ = selector => document.querySelector(selector)
const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const points = n => n.toLocaleString('en-US')
const modal = $('#modal')
const input = $('#answer')
const TIME = 25
const roundDate = new Date()
const dateLabel = roundDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const day = Math.floor((Date.now() - Date.UTC(2026, 11, 13)) / 86400000)
const first = ((day % samples.length) + samples.length) % samples.length
const round = [...samples.slice(first), ...samples.slice(0, first)]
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
modal.onclose = () => { if (phase === 'ask') input.focus({ preventScroll: true }) }

const badge = t => '<span class="badge" style="--c:' + t.color + ';--i:' + t.ink + '">' + icon(t.icon) + t.name + ' · ' + t.points + '</span>'
const procedureList = () => tiers.map(t =>
  '<li style="--c:' + t.color + ';--i:' + t.ink + '"><i>' + icon(t.icon) + '</i><strong>' + t.name + '</strong><span>' + t.note + '</span><b>' + t.points + '</b></li>').join('')
$('#procedures').innerHTML = procedureList()
$('.when time').textContent = dateLabel

function careerCard(gained) {
  const r = rankFor(career.points)
  const into = r.next ? (career.points - r.rank.points) / (r.next.points - r.rank.points) : 1
  return '<div class="rank"><small>Your rank</small><strong>' + r.rank.name + '</strong>' +
    (gained ? '<b>+' + points(gained) + '</b>' : '') + '</div>' +
    '<div class="bar"><i style="width:' + (into * 100).toFixed(1) + '%"></i></div>' +
    '<p class="small">' + (r.next ? points(r.next.points - career.points) + ' career points to ' + r.next.name + '.' : 'Top of the ladder.') +
    ' ' + points(career.points) + ' banked so far.</p>'
}
$('#career').innerHTML = careerCard()

$('#rules').onclick = () => dialog('How to play',
  '<ol class="steps"><li><strong>Answer fast.</strong> Each case has ' + TIME + ' seconds. Type one answer and press Operate.</li>' +
  '<li><strong>Go rare.</strong> Every correct answer heals the patient, but rarer answers earn finer surgery and more points.</li>' +
  '<li><strong>Climb the ranks.</strong> Your first round each day adds to your career, from Med student to Chief of surgery.</li></ol>' +
  '<ol class="procedures">' + procedureList() + '</ol>' +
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
      topic: q.name, name: t?.name, color: t?.color, ink: t?.ink, miss: e.status === 'timeout' ? 'Walked out' : 'Referred',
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
function drawTimer() {
  $('#timer i').style.transform = 'scaleX(' + timer.left / TIME + ')'
  $('#timer span').textContent = Math.ceil(timer.left) + 's'
  $('#timer').classList.toggle('low', timer.left <= 7)
}
function clockFrame(now) {
  requestAnimationFrame(clockFrame)
  const dt = (now - timer.last) / 1000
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
function countScore() {
  const from = shown, to = total(), begin = performance.now()
  shown = to
  const el = $('#score strong')
  if (reducedMotion.matches) { el.textContent = points(to); return }
  const step = now => {
    const p = Math.min(1, (now - begin) / 700)
    el.textContent = points(Math.round(from + (to - from) * (1 - (1 - p) ** 3)))
    if (p < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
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

function finish(answer, status) {
  if (phase !== 'ask') return
  phase = 'operating'
  timer.running = false
  entries[current] = { answer, status, typed: input.value.trim() }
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
    $('#error').textContent = input.value.trim() ? 'Check the spelling or try another answer.' : 'Type an answer first.'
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
addEventListener('keydown', e => { if (phase === 'operating' && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); fast() } })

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

function answerKey(q, mine) {
  return '<div class="key">' + [...tiers].reverse().map(t => {
    const names = q.answers.filter(a => a[0] === t.points).map(a => a[1])
    return '<div class="row">' + badge(t) + '<p>' + names.map(n => n === mine ? '<mark>' + esc(n) + '</mark>' : esc(n)).join(', ') + '</p></div>'
  }).join('') + '</div>'
}

function reveal(i) {
  phase = 'reveal'
  const q = round[i], e = entries[i], t = e.answer?.tier
  const last = i === round.length - 1
  const rarest = q.answers.filter(a => a[0] === tiers.at(-1).points).map(a => a[1])
  let head, body
  if (t) {
    head = '<div class="medal" style="--c:' + t.color + ';--i:' + t.ink + '">' + icon(t.icon) + '</div>' +
      '<div><small>Recovery: ' + t.recovery + '</small><strong>' + t.title + '</strong></div><b class="gain" style="--c:' + t.color + '">+' + t.points + '</b>'
    const typed = e.typed && e.typed.toLowerCase() !== e.answer.label.toLowerCase() ? '<span class="small typed">You typed “' + esc(e.typed) + '”</span>' : ''
    body = '<p>Your answer: <strong>' + esc(e.answer.label) + '</strong>' + typed + '</p>' +
      (t === tiers.at(-1) ? '<p class="small">Top procedure. ' + (rarest.length > 1 ? 'Only ' + rarest.length + ' answers earn' : 'This is the only answer that earns') + ' the robot.</p>' :
        '<p class="small">The robot was waiting for ' + rarest.map(esc).join(' or ') + '.</p>')
  } else {
    const timeout = e.status === 'timeout'
    head = '<div class="medal miss">' + icon(timeout ? 'clock' : 'skipIcon') + '</div><div><small>' + (timeout ? 'Out of time' : 'Case referred') + '</small><strong>' +
      (timeout ? 'Patient walked out' : 'Sent elsewhere') + '</strong></div><b class="gain">+0</b>'
    body = '<p>A common answer was <strong>' + esc(q.answers[0][1]) + '</strong>. The rarest: <strong>' + rarest.map(esc).join(' or ') + '</strong>.</p>'
  }
  const el = $('#reveal')
  el.innerHTML = '<div class="head">' + head + '</div>' + body +
    '<button id="answers">' + icon('list') + 'All ' + q.answers.length + ' accepted answers' + icon('chevron') + '</button>' +
    '<button class="primary" id="next">' + (last ? 'See results' : 'Next case') + icon('arrow') + '</button>'
  enter(el)
  frame()
  $('#answers').onclick = () => showAnswers(i)
  $('#next').onclick = () => last ? results() : ask(i + 1)
  $('#next').focus({ preventScroll: true })
}

function showAnswers(i) {
  const q = round[i]
  dialog('Case ' + (i + 1) + ' · ' + q.name, '<p class="prompt">' + esc(q.prompt) + '</p>' + answerKey(q, entries[i].answer?.label))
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
  let gained = 0
  if (career.lastDay !== day) {
    gained = total()
    career.points += gained
    career.robots += entries.filter(e => e.answer?.tier === tiers.at(-1)).length
    career.lastDay = day
    saveCareer()
  }
  const answered = entries.filter(e => e.answer)
  const best = answered.reduce((d, e) => Math.max(d, tiers.indexOf(e.answer.tier)), -1)
  const sheet = $('#results .sheet')
  sheet.innerHTML = '<div class="summary"><p class="when">' + icon('calendar') + dateLabel + ' · Theatre list</p>' +
    '<h2 class="total">' + points(total()) + ' <span>/ ' + points(maximum) + ' pts</span></h2>' +
    '<p class="lede">' + (best < 0 ? 'No operations this time. Try again for a rare answer.' :
      answered.length + ' of ' + round.length + ' patients treated. Best: ' + badge(tiers[best])) + '</p></div>' +
    '<div class="case-list"><h3>Case breakdown <small>Select a case to review</small></h3><ol class="schedule">' + entries.map((e, i) => {
      const t = e.answer?.tier
      return '<li><button data-i="' + i + '" aria-label="Case ' + (i + 1) + ', ' + esc(round[i].name) + ': ' + (t ? t.name + ', ' + t.points + ' points' : e.status === 'timeout' ? 'out of time' : 'referred') + '. Show answers">' +
        '<b>' + (i + 1) + '</b><span><strong>' + esc(round[i].name) + '</strong><small>' + esc(e.answer ? e.answer.label : round[i].topic) + '</small></span>' +
        (t ? badge(t) : '<span class="badge ghost">' + (e.status === 'timeout' ? 'Walked out' : 'Referred') + '</span>') +
        '<i class="mini-case" style="--c:' + (t?.color || '#e7eeee') + ';--i:' + (t?.ink || '#52666a') + '">' +
        icon(t?.icon || (e.status === 'timeout' ? 'clock' : 'skipIcon')) + (t?.points || 0) + '</i></button></li>'
    }).join('') + '</ol></div>' +
    '<div class="career">' + careerCard(gained) + '</div>' +
    '<div class="actions"><button id="share">' + icon('copy') + 'Copy</button><button class="primary" id="replay">' + icon('again') + 'Play again</button></div>' +
    '<p class="next">' + icon('clock') + 'New list in <span id="countdown"></span></p>'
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
  entries = round.map(() => ({}))
  shown = 0
  $('#score strong').textContent = '0'
  ask(0)
}
$('#play').onclick = restart
dots(); board()
theatre.start(round[0].art)
theatre.idle()
fitViewport()
