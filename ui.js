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
const marks = ['🟧', '🟥', '🩸', '🟪', '🟦', '🧬']
let entries = round.map(() => ({}))
let current = 0, phase = 'start', shown = 0
let relaxed = false
try { relaxed = localStorage.getItem('helix-relaxed') === '1' } catch {}

// Sound: a short chord, pitched higher for each layer the cell passes.
let audio, sound = false
function playTone(i, short) {
  if (!sound) return
  audio ??= new AudioContext()
  audio.resume()
  const root = [261.63, 293.66, 329.63, 392, 440, 523.25][Math.max(0, Math.min(5, i))]
  const notes = short ? [1] : i === 5 ? [1, 1.25, 1.5, 2] : [1, 1.5]
  notes.forEach((ratio, k) => {
    const osc = audio.createOscillator(), gain = audio.createGain()
    const t = audio.currentTime + k * .08
    osc.type = short ? 'triangle' : 'sine'
    osc.frequency.value = root * ratio
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(short ? .05 : .07, t + .015)
    gain.gain.exponentialRampToValueAtTime(.0001, t + (short ? .25 : .7))
    osc.connect(gain).connect(audio.destination)
    osc.start(t); osc.stop(t + .72)
  })
}
function tick() {
  if (!sound || !audio) return
  const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime
  osc.frequency.value = 880
  gain.gain.setValueAtTime(.03, t); gain.gain.exponentialRampToValueAtTime(.0001, t + .06)
  osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + .07)
}
$('#audio').onclick = () => {
  sound = !sound
  $('#audio').setAttribute('aria-pressed', sound)
  $('#audio').title = sound ? 'Mute sound' : 'Turn sound on'
  $('#audio use').setAttribute('href', sound ? '#sound' : '#muted')
  playTone(2)
}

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

const badge = t => '<span class="badge" style="--c:' + t.color + ';--i:' + t.ink + '">' + t.name + ' · ' + t.points + '</span>'
const layerList = () => tiers.map((t, i) =>
  '<li style="--c:' + t.color + ';--d:' + (i + 1) + '"><i></i><strong>' + t.name + '</strong><span>' + t.note + '</span><b>' + t.points + '</b></li>').join('')
$('#layers').innerHTML = layerList()
$('.when time').textContent = dateLabel

$('#rules').onclick = () => dialog('How to play',
  '<ol class="steps"><li><strong>Answer fast.</strong> Each question has ' + TIME + ' seconds. Type one answer and press Dive.</li>' +
  '<li><strong>Go rare.</strong> Every correct answer counts, but rarer answers send your cell deeper and score more.</li>' +
  '<li><strong>See what you missed.</strong> After each dive, check every accepted answer, from the skin down to the helix.</li></ol>' +
  '<ol class="layers">' + layerList() + '</ol>' +
  '<p class="small">Small typos are forgiven. Relaxed mode on the start screen turns the timer off.</p>')

const relaxedBox = $('#relaxed')
relaxedBox.checked = relaxed
relaxedBox.onchange = () => {
  relaxed = relaxedBox.checked
  try { localStorage.setItem('helix-relaxed', relaxed ? '1' : '0') } catch {}
}

// Timer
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
    const state = t ? t.name + ', ' + t.points + ' points' : e.status === 'timeout' ? 'time ran out' : e.status === 'skipped' ? 'skipped' : 'not played yet'
    return '<span role="listitem" class="' + (i === current && phase !== 'results' ? 'now ' : '') + (e.status && !t ? 'miss' : '') + '"' +
      (t ? ' style="--c:' + t.color + '"' : '') + ' aria-label="Question ' + (i + 1) + ': ' + state + '"></span>'
  }).join('')
}

function enter(el) {
  el.hidden = false
  if (!reducedMotion.matches) el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' })
}

function ask(i) {
  current = i; phase = 'ask'
  for (const id of ['#start', '#results', '#reveal']) $(id).hidden = true
  const q = round[i]
  $('#topic').textContent = 'Question ' + (i + 1) + ' of ' + round.length + ' · ' + q.topic
  $('#prompt').textContent = q.prompt
  input.value = ''
  $('#error').textContent = ''
  $('#score').hidden = false
  $('#dots').hidden = false
  enter($('#question')); enter($('#dock'))
  dots()
  world.layout()
  world.rise()
  startTimer()
  input.focus({ preventScroll: true })
}

function finish(answer, status) {
  if (phase !== 'ask') return
  phase = 'diving'
  timer.running = false
  entries[current] = { answer, status, typed: input.value.trim() }
  input.blur()
  $('#question').hidden = true
  $('#dock').hidden = true
  dots()
  const i = current
  if (answer) {
    const level = tiers.indexOf(answer.tier)
    world.dive(level, k => playTone(k - 1, k - 1 < level), () => { countScore(); reveal(i) })
  } else {
    world.miss(() => reveal(i))
  }
}

$('form').onsubmit = e => {
  e.preventDefault()
  if (phase !== 'ask') return
  const answer = matchAnswer(round[current], input.value)
  if (!answer) {
    if (!reducedMotion.matches) $('.input').animate([0, -6, 6, -4, 0].map(x => ({ transform: 'translateX(' + x + 'px)' })), { duration: 280 })
    $('#error').textContent = input.value.trim() ? 'Not on the list. Check the spelling or try another answer.' : 'Type an answer first.'
    input.focus()
    return
  }
  finish(answer, 'answered')
}
input.oninput = () => { $('#error').textContent = '' }
$('#skip').onclick = () => finish(null, 'skipped')

$('#hint').onclick = () => {
  const q = round[current]
  dialog(q.topic + ' hint', '<p>' + esc(q.hint) + '</p><p class="small">The timer pauses while this is open. Still stuck? Use a common answer. It only reaches the skin.</p>' +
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
  const deepest = q.answers.filter(a => a[0] === tiers.at(-1).points).map(a => a[1])
  let head, body
  if (t) {
    head = '<div class="medal" style="--c:' + t.color + ';--i:' + t.ink + '">' + (tiers.indexOf(t) + 1) + '</div>' +
      '<div><small>You reached the</small><strong>' + t.name + '</strong></div><b class="gain" style="--c:' + t.color + '">+' + t.points + '</b>'
    const typed = e.typed && e.typed.toLowerCase() !== e.answer.label.toLowerCase() ? ' <span class="small">(you typed “' + esc(e.typed) + '”)</span>' : ''
    body = '<p>Your answer: <strong>' + esc(e.answer.label) + '</strong>' + typed + '</p>' +
      (t === tiers.at(-1) ? '<p class="small">Top tier. ' + (deepest.length > 1 ? 'Only ' + deepest.length + ' answers reach' : 'This is the only answer that reaches') + ' the helix.</p>' :
        '<p class="small">Down at the helix: ' + deepest.map(esc).join(' or ') + '.</p>')
  } else {
    head = '<div class="medal miss">0</div><div><small>' + (e.status === 'timeout' ? 'Out of time' : 'Skipped') + '</small><strong>No dive</strong></div><b class="gain">+0</b>'
    body = '<p>A common answer was <strong>' + esc(q.answers[0][1]) + '</strong>. The rarest: <strong>' + deepest.map(esc).join(' or ') + '</strong>.</p>'
  }
  const el = $('#reveal')
  el.innerHTML = '<div class="head">' + head + '</div>' + body +
    '<details><summary>All ' + q.answers.length + ' accepted answers</summary>' + answerKey(q, e.answer?.label) + '</details>' +
    '<button class="primary" id="next">' + (last ? 'See results' : 'Next question') + icon('arrow') + '</button>'
  enter(el)
  $('#next').onclick = () => last ? results() : ask(i + 1)
  $('#next').focus({ preventScroll: true })
}

function shareText() {
  return 'Helix daily dive · ' + dateLabel + '\n' +
    entries.map(e => e.answer ? marks[tiers.indexOf(e.answer.tier)] : '⬜').join('') + '\n' +
    points(total()) + ' / ' + points(maximum) + ' pts'
}

function results() {
  phase = 'results'
  $('#reveal').hidden = true
  dots()
  world.rise()
  const answered = entries.filter(e => e.answer)
  const deepest = answered.reduce((d, e) => Math.max(d, tiers.indexOf(e.answer.tier)), -1)
  const sheet = $('#results .sheet')
  sheet.innerHTML = '<p class="when">' + dateLabel + ' · Daily dive</p>' +
    '<h2 class="total">' + points(total()) + ' <span>/ ' + points(maximum) + ' pts</span></h2>' +
    '<p class="lede">' + (deepest < 0 ? 'No dives this time. Try again for a rare answer.' :
      answered.length + ' of ' + round.length + ' answered. Deepest dive: ' + badge(tiers[deepest])) + '</p>' +
    '<div class="shafts">' + entries.map((e, i) => {
      const t = e.answer?.tier, k = t ? tiers.indexOf(t) + 1 : 0
      const stops = tiers.slice(0, Math.max(1, k)).map((x, j, all) => x.color + ' ' + (j / all.length * 100) + '%,' + x.color + ' ' + ((j + 1) / all.length * 100) + '%').join(',')
      return '<button data-i="' + i + '" aria-label="Question ' + (i + 1) + ', ' + round[i].topic + ': ' + (t ? t.name + ', ' + t.points + ' points' : 'no dive') + '. Show answers">' +
        '<span class="track"><i style="height:' + (k / 6 * 100) + '%;background:linear-gradient(' + stops + ')"></i></span>' +
        '<b>' + (t ? t.points : '–') + '</b><small>' + esc(round[i].topic) + '</small></button>'
    }).join('') + '</div>' +
    '<p class="small center">Tap a column to see every answer for that question.</p>' +
    '<div class="actions"><button id="copy">' + icon('copy') + 'Copy</button><button class="primary" id="again">' + icon('again') + 'Play again</button></div>' +
    '<p class="next">' + icon('clock') + 'New order in <span id="countdown"></span></p>'
  enter($('#results'))
  clock()
  sheet.querySelectorAll('.shafts button').forEach(b => {
    b.onclick = () => {
      const i = +b.dataset.i, q = round[i]
      dialog('Question ' + (i + 1) + ' · ' + q.topic, '<p class="prompt">' + esc(q.prompt) + '</p>' + answerKey(q, entries[i].answer?.label))
    }
  })
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(shareText()); $('#copy').innerHTML = icon('copy') + 'Copied' }
    catch { dialog('Your result', '<textarea readonly rows="4">' + esc(shareText()) + '</textarea>'); $('#body textarea').select() }
  }
  $('#again').onclick = () => restart()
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
dots()
