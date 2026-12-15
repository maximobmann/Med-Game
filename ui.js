const $ = selector => document.querySelector(selector)
const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const points = n => n.toLocaleString('en-US')
const modal = $('#modal')
const input = $('#answer')
const TIME = 30
const today = dayNumber()
// The list being played: today's ranked list, an archived day, or practice.
// The first finished round of each day banks; later rounds are practice.
let playDay = today, mode = 'ranked'
// The set picked on the start screen, and the set in theatre (null for the
// ranked daily mix). Themed sets are practice rounds.
let chosenSet = null, listSet = null
let round = dailyCases(playDay)
let dateLabel = dayLabel(playDay)
const maximum = tiers.at(-1).points * round.length
let entries = round.map(() => ({}))
let current = 0, phase = 'start', shown = 0
let relaxed = false
try { relaxed = localStorage.getItem('helix-relaxed') === '1' } catch {}
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} },
}
chosenSet = setById(store.get('helix-set'))?.id || null
const player = () => account.profile
const banks = () => mode !== 'practice'
const outcome = e => e.answer ? tiers.indexOf(e.answer.tier) : e.status === 'timeout' ? -2 : -1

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

const scoreEndpoint = document.querySelector('meta[name="helix-scores"]')?.content
function careerCard(gained) {
  const banked = careerPoints(player())
  const r = rankFor(banked)
  const into = r.next ? (banked - r.rank.points) / (r.next.points - r.rank.points) : 1
  const caption = r.next ? points(r.next.points - banked) + ' pts to ' + r.next.name : 'Highest rank reached'
  const practice = gained === 0
  return '<button class="rank" aria-label="Career ranks. Current rank ' + r.rank.name + '">' +
    '<small>Your rank</small><strong>' + r.rank.name + '</strong>' +
    (gained ? '<b>+' + points(gained) + '</b>' : practice ? '<b>Practice</b>' : '') + icon('chevron') + '</button>' +
    '<div class="bar"><i style="width:' + (into * 100).toFixed(1) + '%"></i></div>' +
    '<p class="small">' + points(banked) + ' banked · ' + caption + '</p>'
}
function openCareer() {
  const current = rankFor(careerPoints(player())).rank
  dialog('Career ranks', '<p>The first round you finish on each list counts towards your career, today’s or an archived one. Replays are practice and don’t add points.</p>' +
    '<ol class="ladder">' + ranks.map((r, i) => '<li' + (current === r ? ' aria-current="step"' : '') + '><span>' +
      (i + 1) + '</span><strong>' + r.name + '</strong><span>' + points(r.points) + ' pts</span></li>').join('') +
      '</ol><p class="small">Ranks reflect game progress only. They don’t measure medical qualifications.</p>')
}
document.addEventListener('click', e => { if (e.target.closest('.rank')) openCareer() })

function comparison(value, entry) {
  const box = $('.comparison')
  const endpoint = playDay === today && !listSet ? scoreEndpoint : null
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
        (endpoint ? 'Only the first round on each browser counts. This includes timed and relaxed play on this server. A shared curve appears once two different totals are available.' :
          playDay !== today ? 'Archived lists compare against the reference model only.' :
          'This copy runs without a shared scoreboard. The hosted game can compare first rounds across players.') + '</p>' +
        (endpoint ? '<button class="primary" id="refreshScores">Refresh scores</button>' : ''))
      if (endpoint) $('#refreshScores').onclick = () => { modal.close(); load() }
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
      const res = await fetch(endpoint + '?day=' + today, {...options, signal: controller.signal})
      if (!res.ok) throw Error()
      const bins = await res.json()
      if (Object.entries(bins).some(([k,n]) => !Number.isInteger(+k) || +k < 0 || +k > maximum || !Number.isSafeInteger(n) || n < 1)) throw Error()
      show(bins)
    } catch { show({}, 'Scores unavailable') }
    finally { clearTimeout(timeout); busy = false }
  }
  if (endpoint) load()
  else show()
}

$('#rules').onclick = () => dialog('How to play',
  '<ol class="steps"><li><strong>Answer fast.</strong> Each case has ' + TIME + ' seconds. Type one answer and press Operate.</li>' +
  '<li><strong>Go rare.</strong> Every correct answer heals the patient, but rarer answers earn finer surgery and more points.</li>' +
  '<li><strong>Play ranked.</strong> Today’s list is ranked. Beat the par for your league to raise your surgeon rating (SR), from Bronze to Legend.</li>' +
  '<li><strong>Collect specimens.</strong> Correct answers can leave a jar for your shelf. Rarer answers drop more often and find rarer jars. The robot always drops one.</li>' +
  '<li><strong>Catch up.</strong> The archive holds every past list. Archived rounds bank career points and specimens, but not rating.</li>' +
  '<li><strong>Switch sets.</strong> Five themed sets of seven cases are there to practise any time: the body, illness, how it works, chemistry & food, and the hospital.</li></ol>' +
  '<ol class="procedures">' + procedureList() + '</ol>' +
  (scoreEndpoint ? '<p class="small">Your first daily total and a random round ID are saved for the shared chart.</p>' : '') +
  '<p class="small">Autocorrect forgives typos, unfinished words and spellings by ear. Tap the theatre to skip an animation. Relaxed mode on the start screen turns the timer off.</p>')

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
function startTimer(left = TIME) {
  timer.left = left; timer.whole = Math.ceil(left); timer.running = !relaxed; timer.last = performance.now()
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
  if (whole !== timer.whole) { timer.whole = whole; saveRun(); if (whole <= 5 && whole > 0) tick() }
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
function ask(i, left = TIME) {
  current = i; phase = 'ask'
  for (const id of ['#start', '#results', '#reveal', '#fast']) $(id).hidden = true
  const q = round[i]
  const label = listSet ? setById(listSet).name + ' · ' : mode === 'archive' ? dayLabel(playDay, 'short') + ' archive · ' : mode === 'practice' ? 'Practice · ' : ''
  $('#topic').textContent = label + 'Case ' + (i + 1) + ' of ' + round.length + ' · ' + q.topic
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
  startTimer(left)
  saveRun()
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
  const e = entries[current] = { answer, status, typed: input.value.trim() }
  // The specimen roll is seeded by player, day and case, so a reload can't reroll it.
  if (answer && banks()) e.drop = rollSpecimen(player().seed, playDay, current, tiers.indexOf(answer.tier))
  saveRun()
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
  el.innerHTML = '<div class="head">' + head + '</div>' + (e.drop ? foundCard(e.drop, i) : '') + rarity(t) + body +
    '<button id="answers">' + icon('list') + 'All ' + q.answers.length + ' accepted answers' + icon('chevron') + '</button>' +
    '<button class="primary" id="next">' + (last ? 'See results' : 'Next case') + icon('arrow') + '</button>'
  enter(el)
  frame()
  $('#answers').onclick = () => showAnswers(i)
  $('#next').onclick = () => last ? results() : ask(i + 1)
  $('#next').focus({ preventScroll: true })
  if (e.drop) { stockShelf(); discovery(e.drop) }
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

function rankName() { return rankFor(careerPoints(player())).rank.name }
function shareText() {
  const { rating } = ratingOf(player()), found = entries.filter(e => e.drop).map(e => specimenById[e.drop.id])
  return 'Helix · Operating theatre · ' + (listSet ? dateLabel + ' set' : dateLabel + (mode === 'archive' ? ' (archive)' : mode === 'practice' ? ' (practice)' : '')) + '\n' +
    entries.map(e => e.answer ? e.answer.tier.emoji : '⬜').join('') + '\n' +
    points(total()) + ' / ' + points(maximum) + ' pts · ' + rankName() + (mode === 'ranked' ? ' · ' + leagueFor(rating).league.name + ' ' + points(rating) + ' SR' : '') +
    (found.length ? '\n🫙 ' + found.map(s => s.name + ' (' + GRADES[s.grade].name + ')').join(', ') : '')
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
  const before = ratingOf(player()), careerBefore = careerPoints(player())
  let bankedNow = false, kept = null, sync = null
  if (banks()) {
    const res = account.bank({ day: playDay, mode, tiers: entries.map(outcome), labels: entries.map(e => e.answer?.label || ''),
      at: Date.now(), drops: entries.map(e => e.drop).filter(Boolean) })
    bankedNow = res.banked; kept = res.result; sync = res.synced
  }
  store.set('helix-run', null)
  const after = ratingOf(player())
  const gained = bankedNow ? careerPoints(player()) - careerBefore : 0
  // Anonymous total for the shared score curve: one per browser per day.
  let curve = store.get('helix-curve')
  if (bankedNow && mode === 'ranked' && scoreEndpoint) {
    curve = { day: today, token: Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join(''), total: total() }
    store.set('helix-curve', curve)
  }
  const answered = entries.filter(e => e.answer)
  const best = answered.reduce((d, e) => Math.max(d, tiers.indexOf(e.answer.tier)), -1)
  const found = bankedNow ? entries.filter(e => e.drop).map(e => e.drop) : []
  const chips = []
  if (bankedNow && mode === 'ranked') {
    const L = leagueFor(after.rating), delta = after.rating - before.rating
    const st = playStreak(player(), today)
    chips.push('<button class="gain-chip" data-open="ranked" style="--c:' + L.league.color + ';--i:' + L.league.ink + '"><i>' + icon('shield') + '</i><span><small>' +
      (after.games <= RATING.placements ? 'Placement ' + after.games + '/' + RATING.placements : L.league.name) + '</small><strong>' + points(after.rating) + ' SR</strong></span>' +
      '<b class="' + (delta < 0 ? 'down' : 'up') + '">' + (delta < 0 ? '−' + -delta : '+' + delta) + '</b></button>')
    chips.push('<button class="gain-chip" data-open="profile" style="--c:#ff7a2f;--i:#2e1200"><i>' + icon('flame') + '</i><span><small>Streak</small><strong>' + st.current + (st.current === 1 ? ' day' : ' days') + '</strong></span></button>')
  }
  if (found.length) chips.push('<button class="gain-chip haul" data-open="specimens">' + found.slice(0, 3).map(d => jarSVG(specimenById[d.id], { gilded: d.gilded })).join('') +
    '<span><small>Specimens</small><strong>+' + found.length + '</strong></span></button>')
  if (listSet) {
    const S = setById(listSet), bests = store.get('helix-set-best') || {}, prev = Number.isInteger(bests[listSet]) ? bests[listSet] : null
    if (prev === null || total() > prev) { bests[listSet] = total(); store.set('helix-set-best', bests) }
    chips.push('<button class="gain-chip" data-open="sets" style="--c:' + S.color + ';--i:' + S.ink + '"><i>' + icon(S.icon) + '</i><span><small>' +
      (prev === null ? 'First score' : total() > prev ? 'New best' : 'Set best') + '</small><strong>' + points(Math.max(prev ?? 0, total())) + ' pts</strong></span></button>')
  }
  if (account.boards && playDay === today && player().results[today]?.mode === 'ranked') {
    chips.push('<button class="gain-chip" data-open="board" style="--c:#4b5cff;--i:#fff"><i>' + icon('trophy') + '</i><span><small>Today</small><strong id="standing">…</strong></span></button>')
  }
  const note = listSet ? 'Practice set. Rating, career and specimens come from the ranked Daily mix.' : mode === 'practice' ? 'Practice round. Nothing banked.' :
    !bankedNow ? 'This list was already banked at ' + points(kept.score) + ' pts, so this round was practice.' :
    mode === 'archive' ? 'Archive round banked. Rating only changes on today’s list.' : ''
  const sheet = $('#results .sheet')
  sheet.innerHTML = '<div class="summary"><p class="when">' + icon('calendar') + dateLabel + ' · ' + (mode === 'archive' ? 'Archive' : mode === 'practice' ? 'Practice' : 'Ranked') + '</p>' +
    '<h2 class="total">' + points(total()) + ' <span>/ ' + points(maximum) + ' pts</span></h2>' +
    '<p class="lede">' + (best < 0 ? 'No operations this time. Try again for a rare answer.' :
      answered.length + ' of ' + round.length + ' patients treated. Best: ' + badge(tiers[best])) + '</p>' + (note ? '<p class="small banked">' + note + '</p>' : '') +
    '<button class="comparison" aria-label="Score comparison and details"></button></div>' +
    '<div class="case-list"><h3>Case breakdown <small>Select a case to review</small></h3><ol class="schedule">' + entries.map((e, i) => {
      const t = e.answer?.tier
      return '<li><button data-i="' + i + '" aria-label="Case ' + (i + 1) + ', ' + esc(round[i].name) + ': ' + (t ? t.name + ', ' + t.points + ' points' : e.status === 'timeout' ? 'out of time' : 'referred') + '. Show answers">' +
        '<b>' + (i + 1) + '</b><span><strong>' + esc(round[i].name) + '</strong><small>' + esc(e.answer ? e.answer.label : round[i].topic) + '</small></span>' +
        (t ? badge(t) : '<span class="badge ghost">' + (e.status === 'timeout' ? 'Woke up' : 'Referred') + '</span>') +
        '<i class="mini-case" style="--c:' + (t?.color || '#e7eeee') + ';--i:' + (t?.ink || '#52666a') + '">' +
        icon(t?.icon || (e.status === 'timeout' ? 'clock' : 'skipIcon')) + (t?.points || 0) + '</i></button></li>'
    }).join('') + '</ol></div>' +
    '<div class="progress">' + (chips.length ? '<div class="gains">' + chips.join('') + '</div>' : '') +
    '<div class="career">' + careerCard(bankedNow ? gained || undefined : 0) + '</div></div>' +
    '<div class="actions"><button id="share">' + icon('copy') + '<span>Copy</span></button><button id="lobby">' + icon('list') + '<span>Lobby</span></button>' +
    '<button class="primary" id="replay">' + icon('again') + 'Play again</button></div>' +
    '<p class="next">' + icon('clock') + 'New list in <span id="countdown"></span></p>'
  comparison(total(), playDay === today && curve?.day === today ? { token: curve.token, total: curve.total } : null)
  enter($('#results'))
  clock()
  sheet.querySelectorAll('.schedule button').forEach(b => {
    b.onclick = () => showAnswers(+b.dataset.i)
  })
  $('#share').onclick = async () => {
    try { await navigator.clipboard.writeText(shareText()); $('#share').innerHTML = icon('copy') + '<span>Copied</span>' }
    catch { dialog('Your result', '<textarea readonly rows="4">' + esc(shareText()) + '</textarea>'); $('#body textarea').select() }
  }
  $('#replay').onclick = () => begin(playDay, null, listSet)
  $('#lobby').onclick = lobby
  stockShelf()
  renderAvatar()
  if ($('#standing')) (sync || Promise.resolve()).then(standing)
  sheet.focus({ preventScroll: true })
}
// Today's position on the shared leaderboard, filled in once it loads.
async function standing() {
  try {
    const data = await account.board(today)
    const el = $('#standing')
    if (el && data?.you) el.textContent = '#' + data.you.rank + ' of ' + points(data.count)
    else if (el) el.textContent = 'Leaderboard'
  } catch { if ($('#standing')) $('#standing').textContent = 'Leaderboard' }
}

function clock() {
  const el = $('#countdown')
  if (!el) return
  const seconds = 86400 - Math.floor(Date.now() / 1000) % 86400
  el.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
setInterval(clock, 1000)

// ---------- starting, resuming and the start screen ----------
// A banking round in progress is saved after every step. Reloading resumes
// it, so the only way past a hard case is to answer it.
function saveRun() {
  if (phase !== 'ask' && phase !== 'operating' && phase !== 'reveal') return
  store.set('helix-run', {
    day: playDay, mode, set: listSet, current, left: Math.ceil(timer.left),
    entries: entries.map(e => e.status ? { t: e.answer ? tiers.indexOf(e.answer.tier) : null, label: e.answer?.label || '', corrected: !!e.answer?.corrected,
      status: e.status, typed: e.typed || '', drop: e.drop || null } : null),
  })
}
function loadRun() {
  const run = store.get('helix-run')
  if (!run || !Number.isInteger(run.day) || run.day < ARCHIVE_FROM || run.day > today || !Array.isArray(run.entries) || run.entries.length !== round.length) return null
  if (!['ranked', 'archive', 'practice'].includes(run.mode)) return null
  run.set = run.set == null ? null : setById(run.set)?.id
  if (run.set === undefined) return null
  if (run.set) run.mode = 'practice'
  if (run.mode !== 'practice' && player().results[run.day]) run.mode = 'practice'
  if (run.mode === 'ranked' && run.day !== today) run.mode = 'archive'
  run.current = Number.isInteger(run.current) ? run.current : 0
  run.left = Number.isFinite(run.left) ? Math.min(TIME, run.left) : TIME
  run.entries = run.entries.map(x => {
    if (!x || !['answered', 'skipped', 'timeout'].includes(x.status)) return null
    const t = x.status === 'answered' && Number.isInteger(x.t) && x.t >= 0 && x.t < tiers.length ? x.t : null
    return { t, label: String(x.label || '').slice(0, 80), corrected: !!x.corrected, status: x.status === 'answered' && t === null ? 'skipped' : x.status,
      typed: String(x.typed || '').slice(0, 90), drop: run.mode !== 'practice' && t !== null && specimenById[x.drop?.id] ? { ...x.drop, grade: specimenById[x.drop.id].grade } : null }
  })
  return run
}
function begin(n, run = null, set = run?.set || null) {
  if (dayNumber() !== today) { location.reload(); return }
  playDay = n
  listSet = setById(set)?.id || null
  round = listSet ? setById(listSet).cases : dailyCases(n)
  dateLabel = listSet ? setById(listSet).name : dayLabel(n)
  mode = listSet || player().results[n] ? 'practice' : n === today ? 'ranked' : 'archive'
  cancelAnimationFrame(scoreFrame)
  entries = round.map(() => ({}))
  let at = 0, left = TIME
  if (run) {
    mode = run.mode
    entries = run.entries.map(x => x ? { answer: x.t !== null ? { label: x.label, tier: tiers[x.t], corrected: x.corrected } : null, status: x.status, typed: x.typed, drop: x.drop } : {})
    at = entries.findIndex(e => !e.status)
    if (at === run.current) left = Math.max(5, run.left)
  }
  shown = total()
  $('#score strong').textContent = points(shown)
  theatre.start(round[Math.max(0, at)].art)
  if (modal.open) modal.close()
  if (at < 0) { results(); return }
  ask(at, left)
}
// Back to the start screen: the hub, the archive and today's list.
function lobby() {
  phase = 'start'
  for (const id of ['#results', '#reveal', '#entry', '#fast', '#score', '#dots']) $(id).hidden = true
  playDay = today; listSet = null; round = dailyCases(today); dateLabel = dayLabel(today)
  mode = player().results[today] ? 'practice' : 'ranked'
  entries = round.map(() => ({}))
  dots(); board()
  theatre.start(round[0].art)
  theatre.idle()
  renderStart()
  enter($('#start'))
  frame()
}
// A banking round always resumes. A practice round resumes only if it is
// the list picked on the start screen.
const resumable = run => run && (run.mode !== 'practice' || run.set === chosenSet) ? run : null
function play() {
  const run = resumable(loadRun())
  begin(run ? run.day : today, run, run ? run.set : chosenSet)
}
// Starting another list while a banking round is unfinished would let a
// player abandon a bad round, so finish that one first.
function startDay(n) {
  const run = loadRun()
  if (run && run.day === n) return begin(n, run)
  if (run && run.mode !== 'practice') {
    const next = run.entries.findIndex(e => !e) + 1
    dialog('Finish your round first', '<p>Your ' + (run.mode === 'ranked' ? 'ranked round' : dayLabel(run.day) + ' archive round') + ' is still in theatre. Finish it before starting another list.</p>' +
      '<button class="primary" id="resumeRun">' + (next ? 'Resume case ' + next : 'See results') + icon('arrow') + '</button>')
    $('#resumeRun').onclick = () => begin(run.day, run)
    return
  }
  begin(n)
}
$('#play').onclick = play
dots(); board()
// ---------- start screen, header and shelf ----------
const initials = handle => handle.replace(/^dr\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?'
const tile = (kind, name, colours, label, value) => '<button class="tile" data-open="' + kind + '"' +
  (colours ? ' style="--c:' + colours.color + ';--i:' + colours.ink + '"' : '') + '><i>' + icon(name) + '</i><span><small>' + label + '</small><strong>' + value + '</strong></span></button>'
function renderStart() {
  const p = player(), run = loadRun(), done = p.results[today]
  const { rating } = ratingOf(p), L = leagueFor(rating)
  const st = playStreak(p, today)
  $('.when time').textContent = dayLabel(today)
  $('.when span').innerHTML = st.current ? icon('flame') + st.current + '-day streak' : 'Daily challenge'
  let unplayed = 0
  for (let n = ARCHIVE_FROM; n < today; n++) if (!p.results[n]) unplayed++
  $('#hub').innerHTML =
    tile('ranked', 'shield', L.league, 'Ranked', done?.mode === 'ranked' ? 'Played · ' + points(rating) + ' SR' : L.league.name + ' · ' + points(rating) + ' SR') +
    tile('career', 'star', { color: '#2fb5a3', ink: '#fff' }, 'Career', esc(rankFor(careerPoints(p)).rank.name)) +
    tile('specimens', 'jar', { color: '#a43dff', ink: '#fff' }, 'Specimens', Object.keys(collectionOf(p)).length + ' of ' + SPECIMENS.length) +
    tile('archive', 'calendar', { color: '#17b4f2', ink: '#03283a' }, 'Archive', unplayed ? unplayed + ' lists to play' : 'All caught up')
  const S = setById(chosenSet), pick = S || MIX
  $('#hub').insertAdjacentHTML('beforeend', '<button class="tile wide" data-open="sets" style="--c:' + pick.color + ';--i:' + pick.ink + '"><i>' + icon(pick.icon) + '</i><span><small>Question set</small><strong>' +
    esc(pick.name) + '</strong></span><em>' + (S ? 'Practice' : 'Ranked') + icon('chevron') + '</em></button>')
  const live = resumable(run)
  const next = live ? live.entries.findIndex(e => !e) + 1 : 0
  $('#play').innerHTML = (live ? (next ? 'Resume case ' + next : 'See results') : S ? 'Play ' + esc(S.name) : done ? 'Practise today’s list' : 'Scrub in') + icon('arrow')
  $('.welcome .lede').textContent = run && run.mode !== 'practice' ? (run.mode === 'ranked' ? 'Your ranked round is still in theatre. Pick up where you left off.' : 'Your ' + dayLabel(run.day) + ' archive round is still in theatre.') :
    S ? S.blurb + ' A practice set: your rating only moves on the Daily mix.' :
    done ? 'Today’s ranked round is banked at ' + points(done.score) + ' pts. Practise it, or catch up in the archive.' :
    'Seven medical questions. Rarer answers unlock bigger procedures and rarer specimens.'
}
function renderAvatar() {
  const p = player(), L = leagueFor(ratingOf(p).rating).league
  $('#me b').textContent = initials(p.handle)
  $('#me').style.setProperty('--c', L.color)
  $('#me').title = p.handle + ' · ' + L.name + (account.kind === 'local' ? '' : ' · synced')
  $('#me').classList.toggle('synced', account.kind !== 'local')
}
// The twenty best jars for the theatre cupboard, plus any found this round.
function stockShelf() {
  const jars = collectionOf(player())
  for (const e of phase === 'results' ? [] : entries) if (e.drop) {
    const j = jars[e.drop.id] ||= { count: 0, gilded: 0, first: playDay }
    j.count++; if (e.drop.gilded) j.gilded++
  }
  theatre.shelf(Object.entries(jars).map(([id, j]) => ({ id, gilded: j.gilded > 0, grade: specimenById[id].grade, first: j.first }))
    .sort((a, b) => b.grade - a.grade || b.gilded - a.gilded || a.first - b.first).slice(0, 20))
}

// ---------- specimens ----------
function foundCard(drop, i) {
  const spec = specimenById[drop.id], grade = GRADES[spec.grade]
  const before = (collectionOf(player())[drop.id]?.count || 0) + entries.slice(0, i).filter(x => x.drop?.id === drop.id).length
  return '<button class="found" data-open="specimens" data-spec="' + spec.id + '" style="--g:' + grade.color + '">' + jarSVG(spec, { gilded: drop.gilded }) +
    '<span><small>' + (drop.gilded ? 'Gilded ' : '') + grade.name + ' specimen found</small><strong>' + esc(spec.name) + '</strong></span>' +
    '<b>' + (before ? '×' + (before + 1) : 'New') + '</b></button>'
}
// Epic and better finds, and every gilded jar, get a moment of their own.
function discovery(drop) {
  const spec = specimenById[drop.id], grade = GRADES[spec.grade]
  if (sound) (spec.grade >= 3 || drop.gilded ? sounds.cheer : sounds.chime)()
  if (reducedMotion.matches || (spec.grade < 3 && !drop.gilded)) return
  const add = (cls, html, frames, options) => {
    const el = document.createElement('div')
    el.className = 'fx ' + cls + (spec.rainbow ? ' rainbow' : '')
    el.style.cssText = '--c:' + grade.color + ';--glow:' + (spec.glow || grade.color)
    el.innerHTML = html
    stage.append(el)
    el.animate(frames, { fill: 'both', ...options }).onfinish = () => el.remove()
  }
  add('flash discovery', '', [{ opacity: 0 }, { opacity: .9, offset: .12 }, { opacity: 0 }], { duration: 1400 })
  add('banner discovery', jarSVG(spec, { gilded: drop.gilded }) + '<small>' + (drop.gilded ? 'Gilded ' : '') + grade.name + ' specimen</small><strong>' + esc(spec.name) + '</strong>',
    [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0, easing: 'cubic-bezier(.2,1.5,.4,1)' },
      { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: .12 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .2 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .85 },
      { transform: 'translate(-50%,-50%) scale(1.04)', opacity: 0 }], { duration: spec.grade >= 5 ? 4200 : 3000, easing: 'linear' })
}
function openSpecimens(focus) {
  const jars = collectionOf(player())
  const found = Object.keys(jars).length, gilded = Object.values(jars).filter(j => j.gilded).length
  dialog('Specimens', '<p class="small">' + found + ' of ' + SPECIMENS.length + ' found' + (gilded ? ' · ' + gilded + ' gilded' : '') +
    '. Correct answers on a banked round can drop a jar. Rarer answers drop more often and find rarer jars. The robot always drops one.</p>' +
    '<div class="bar"><i style="width:' + (found / SPECIMENS.length * 100).toFixed(1) + '%"></i></div>' +
    GRADES.map((g, k) => {
      const set = SPECIMENS.filter(s => s.grade === k), have = set.filter(s => jars[s.id]).length
      return '<section class="grade" style="--g:' + g.color + '"><h3>' + g.name + '<span>' + have + ' / ' + set.length + '</span></h3><div class="jars">' + set.map(s => {
        const j = jars[s.id]
        return '<button class="jarcard' + (j ? '' : ' locked') + '" data-spec="' + s.id + '">' + jarSVG(s, { gilded: j?.gilded > 0, locked: !j }) +
          '<span>' + (j ? esc(s.name) : '???') + '</span>' + (j?.count > 1 ? '<b>×' + j.count + '</b>' : '') + '</button>'
      }).join('') + '</div></section>'
    }).join('') +
    '<details class="odds"><summary>Drop rates</summary><table><thead><tr><th>Answer</th><th>Jar</th><th>Epic or better</th><th>Mythic</th></tr></thead><tbody>' +
    tiers.map((t, k) => '<tr><td>' + badge(t) + '</td><td>' + percent(SPECIMEN_DATA.dropChance[k]) + '</td><td>' + percent(dropOdds(k, 3) + dropOdds(k, 4) + dropOdds(k, 5)) +
      '</td><td>' + oneIn(dropOdds(k, 5)) + '</td></tr>').join('') +
    '</tbody></table><p class="small">One jar in ' + Math.round(1 / SPECIMEN_DATA.gilded) + ' is gilded. Each roll is fixed by your profile, the day and the case, so reloading doesn’t change it.</p></details>')
  for (const b of $('#body').querySelectorAll('.jarcard')) b.onclick = () => specimenDetail(b.dataset.spec)
  if (focus) specimenDetail(focus)
}
const percent = x => (x * 100 >= 10 ? Math.round(x * 100) : +(x * 100).toFixed(1)) + '%'
const oneIn = x => '1 in ' + points(Math.round(1 / x))
function specimenDetail(id) {
  const spec = specimenById[id], g = GRADES[spec.grade], j = collectionOf(player())[id]
  const robot = dropOdds(tiers.length - 1, spec.grade) / SPECIMENS.filter(s => s.grade === spec.grade).length
  dialog(j ? spec.name : 'Undiscovered', '<button class="back" id="jarBack">' + icon('back') + 'Specimens</button>' +
    '<div class="specimen" style="--g:' + g.color + '">' + jarSVG(spec, { gilded: j?.gilded > 0, locked: !j }) +
    '<div><span class="grade-tag">' + g.name + '</span>' + (j ? '<p>' + esc(spec.note) + '</p><p class="small">Found ' + j.count + (j.count === 1 ? ' time' : ' times') +
      (j.gilded ? ', ' + j.gilded + ' gilded' : '') + '. First on ' + dayLabel(j.first) + '.</p>' :
      '<p>Still out there.</p>') + '<p class="small">Chance from one robotic answer: ' + oneIn(robot) + '.</p></div></div>')
  $('#jarBack').onclick = () => openSpecimens()
}

// ---------- ranked and leaderboards ----------
function sparkline(history) {
  const list = [RATING.start, ...history.map(h => h.after)].slice(-31)
  if (list.length < 3) return ''
  const lo = Math.min(...list) - 20, hi = Math.max(...list) + 20
  const x = i => 4 + i * 312 / (list.length - 1), y = v => 64 - (v - lo) / (hi - lo) * 56
  const line = list.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('')
  const bands = LEAGUES.filter(l => l.min > lo && l.min < hi).map(l => '<path d="M4 ' + y(l.min).toFixed(1) + 'H316" stroke="' + l.color + '" stroke-dasharray="3 4"/>').join('')
  return '<svg class="spark" viewBox="0 0 320 70" role="img" aria-label="Rating over your last ' + (list.length - 1) + ' ranked rounds">' + bands +
    '<path d="' + line + 'L' + x(list.length - 1) + ' 70H4Z" fill="currentColor" opacity=".12" stroke="none"/><path d="' + line + '" stroke-width="2.5"/>' +
    '<circle cx="' + x(list.length - 1) + '" cy="' + y(list.at(-1)) + '" r="4" fill="currentColor"/></svg>'
}
function openRanked() {
  const p = player(), { rating, games, history } = ratingOf(p), L = leagueFor(rating)
  const into = L.next ? (rating - Math.max(L.league.min, RATING.start - 300)) / (L.next.min - Math.max(L.league.min, RATING.start - 300)) : 1
  const done = p.results[today]
  dialog('Ranked', '<div class="league" style="--c:' + L.league.color + ';--i:' + L.league.ink + '"><i>' + icon('shield') + '</i><div><small>' +
    (games < RATING.placements ? 'Placement · ' + games + ' of ' + RATING.placements + ' rounds' : 'Your league') + '</small><strong>' + L.league.name + '</strong></div><b>' + points(rating) + '<small>SR</small></b></div>' +
    '<div class="bar"><i style="width:' + Math.max(2, Math.min(100, into * 100)).toFixed(1) + '%;background:' + L.league.color + '"></i></div>' +
    '<p class="small">' + (L.next ? points(L.next.min - rating) + ' SR to ' + L.next.name : 'Top league reached') + ' · Par for your rating: <strong>' + Math.round(par(rating)) + ' pts</strong>' +
    (done?.mode === 'ranked' ? ' · Today’s round is banked' : ' · Today’s list is open') + '</p>' + sparkline(history) +
    (history.length ? '<ol class="recent">' + history.slice(-6).reverse().map(h => '<li><span>' + dayLabel(h.day, 'short') + '</span><strong>' + points(h.score) + ' pts</strong><small>par ' + h.par + '</small><b class="' +
      (h.delta < 0 ? 'down' : 'up') + '">' + (h.delta < 0 ? '−' + -h.delta : '+' + h.delta) + '</b></li>').join('') + '</ol>' : '<p>Play today’s list to start your placement rounds.</p>') +
    (account.boards ? '<div class="actions"><button class="secondary" data-open="board">' + icon('trophy') + 'Today’s board</button><button class="secondary" data-open="ladder">' + icon('shield') + 'Top surgeons</button></div>' :
      '<p class="small">Your rating is kept on this device. Shared leaderboards appear when the game runs on a Helix server or syncs with your Claude account.</p>') +
    '<details><summary>How rating works</summary><p>Each ranked round is measured against par for your rating. Beat par to gain SR; fall short and you lose up to 30. Par rises as you climb, so your rating settles where your usual score is par. Your first ' +
    RATING.placements + ' rounds are placements and move twice as far. Only the first round you finish on today’s list is ranked.</p><ol class="leagues">' +
    LEAGUES.map(l => '<li' + (l === L.league ? ' aria-current="true"' : '') + ' style="--c:' + l.color + ';--i:' + l.ink + '"><i>' + icon('shield') + '</i><strong>' + l.name + '</strong><span>' + (l.min ? points(l.min) + '+ SR' : 'Start') + '</span></li>').join('') +
    '</ol></details>')
}
async function openBoard(which = 'day') {
  const n = which === 'day' ? today : null
  dialog(which === 'day' ? 'Today’s leaderboard' : 'Top surgeons', '<div class="tabs" role="tablist">' +
    '<button role="tab" data-board="day" aria-selected="' + (which === 'day') + '">' + icon('trophy') + 'Today</button>' +
    '<button role="tab" data-board="ladder" aria-selected="' + (which !== 'day') + '">' + icon('shield') + 'Ladder</button></div><div id="boardBody"><p class="small">Loading…</p></div>')
  for (const b of $('#body').querySelectorAll('[data-board]')) b.onclick = () => openBoard(b.dataset.board)
  const ticket = openBoard.ticket = {}
  let html
  try {
    const data = n !== null ? await account.board(n) : await account.ladder()
    if (!data) html = '<p>Leaderboards need a shared copy of the game: a Helix server account, or the artifact opened with a Claude account that can save to it.</p>'
    else if (!data.entries.length) html = '<p>' + (n !== null ? 'No ranked rounds yet today. Be the first.' : 'No ranked rounds yet.') + '</p>'
    else {
      const row = e => '<li class="' + (e.you ? 'you' : '') + '"><b>' + e.rank + '</b><span>' + esc(e.handle) + (e.you ? ' <small>you</small>' : '') + '</span>' +
        (n !== null ? '<em>' + points(e.score) + ' pts</em>' : '<em style="--c:' + leagueFor(e.rating).league.color + '">' + points(e.rating) + ' SR<small>' + leagueFor(e.rating).league.name + '</small></em>') + '</li>'
      html = '<p class="small">' + points(data.count) + (data.count === 1 ? ' surgeon' : ' surgeons') + (n !== null ? ' on today’s ranked list.' : ' with a rating.') + '</p><ol class="leaders">' +
        data.entries.map(row).join('') + (data.you && !data.entries.some(e => e.you) ? '<li class="gap">⋯</li>' + row(data.you) : '') + '</ol>'
    }
  } catch (e) { html = '<p>Couldn’t load the leaderboard. ' + esc(e.message || '') + '</p>' }
  if (openBoard.ticket === ticket && $('#boardBody')) $('#boardBody').innerHTML = html
}

// ---------- archive ----------
function openArchive() {
  const p = player(), months = new Map()
  let unplayed = 0
  for (let n = today - 1; n >= ARCHIVE_FROM; n--) {
    const d = dayDate(n), key = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    if (!months.has(key)) months.set(key, [])
    const r = p.results[n], top = r ? Math.max(...r.tiers) : -1
    if (!r) unplayed++
    months.get(key).push('<button class="day' + (r ? ' played' : '') + (n < 0 ? ' pre' : '') + '" data-day="' + n + '"' + (top >= 0 ? ' style="--c:' + tiers[top].color + ';--i:' + tiers[top].ink + '"' : '') +
      ' aria-label="' + dayLabel(n) + (r ? ', ' + r.score + ' points' : ', not played') + '"><small>' + d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }) + '</small><strong>' + d.getUTCDate() + '</strong><em>' +
      (r ? r.score : 'New') + '</em>' + (r?.drops.length ? '<i>' + icon('jar') + '</i>' : '') + '</button>')
  }
  dialog('Archive', '<p class="small">' + (unplayed ? unplayed + ' of ' + (today - ARCHIVE_FROM) + ' past lists still to play.' : 'You’ve played every past list.') +
    ' Archived rounds bank career points and specimens, not rating. Lists before the December 13 launch are preseason.</p>' +
    [...months].map(([m, cells]) => '<section class="month"><h3>' + m + '</h3><div class="days">' + cells.join('') + '</div></section>').join(''))
  for (const b of $('#body').querySelectorAll('.day')) b.onclick = () => archiveDetail(+b.dataset.day)
}
function archiveDetail(n) {
  const r = player().results[n], list = dailyCases(n)
  dialog(dayLabel(n), '<button class="back" id="archiveBack">' + icon('back') + 'Archive</button>' +
    '<p>' + (r ? 'You scored <strong>' + points(r.score) + ' pts</strong> on this list' + (r.mode === 'ranked' ? ' in ranked' : '') + '. Replays are practice.' :
      (n < 0 ? 'A preseason list. ' : '') + 'Not played yet. Your first round banks career points and specimens.') + '</p>' +
    '<ol class="topics">' + list.map((q, i) => '<li' + (r && r.tiers[i] >= 0 ? ' style="--c:' + tiers[r.tiers[i]].color + '"' : '') + '>' + esc(q.name) + '</li>').join('') + '</ol>' +
    '<button class="primary" id="playDay">' + (r ? 'Replay as practice' : 'Play this list') + icon('arrow') + '</button>')
  $('#archiveBack').onclick = openArchive
  $('#playDay').onclick = () => startDay(n)
}

// ---------- profile and accounts ----------
// ---------- question sets ----------
const MIX = { id: null, name: 'Daily mix', icon: 'setMix', color: '#4b5cff', ink: '#ffffff', blurb: 'One case from each set, new every day.' }
function openSets() {
  const bests = store.get('helix-set-best') || {}
  const option = (S, cases, tag) => '<button class="set-option" data-set="' + (S.id || '') + '" aria-pressed="' + (chosenSet === S.id) + '" style="--c:' + S.color + ';--i:' + S.ink + '">' +
    '<i>' + icon(S.icon) + '</i><span><strong>' + esc(S.name) + '</strong><small>' + esc(cases) + '</small></span><em>' + tag + '</em></button>'
  const count = S => S.cases.reduce((n, q) => n + q.answers.length, 0)
  dialog('Question sets',
    '<div class="sets">' + option(MIX, MIX.blurb + ' Rating, career and specimens.', 'Ranked') +
    QUESTION_SETS.map(S => option(S, S.cases.map(q => q.name).join(' · '),
      Number.isInteger(bests[S.id]) ? 'Best ' + points(bests[S.id]) : points(count(S)) + ' answers')).join('') + '</div>' +
    '<p class="small">Each set is seven cases you can replay any time as practice. The ranked Daily mix takes one case from each set and changes every day.</p>')
  $('#body').querySelectorAll('.set-option').forEach(b => b.onclick = () => {
    chosenSet = setById(b.dataset.set)?.id || null
    store.set('helix-set', chosenSet)
    modal.close()
    if (phase === 'start') renderStart()
    else if (phase === 'results') { lobby() }
  })
}

function openProfile() {
  const p = player(), s = profileStats(p), st = playStreak(p, today), L = leagueFor(ratingOf(p).rating).league
  const where = account.kind === 'server' ? 'Signed in as ' + esc(account.user) : account.kind === 'cloud' ? 'Synced with your Claude account' : 'Guest · saved on this device'
  const top = Math.max(1, ...s.counts)
  dialog('Your profile', '<div class="who"><span class="avatar big" style="--c:' + L.color + '"><b>' + esc(initials(p.handle)) + '</b></span><div><strong>' + esc(p.handle) + '</strong><small>' +
    icon(account.kind === 'local' ? 'user' : 'cloud') + where + '</small></div></div>' +
    (account.status ? '<p class="small notice">' + esc(account.status) + '</p>' : '') +
    '<form class="field" id="handleForm"><label for="handle">Display name on leaderboards</label><div class="row"><input id="handle" maxlength="24" value="' + esc(p.handle) +
    '" autocomplete="nickname" spellcheck="false"><button class="secondary">Save</button></div><p class="small err" role="alert"></p></form>' +
    '<div class="stats">' + [['Rounds', s.rounds], ['Best', points(s.best)], ['Average', Math.round(s.mean)], ['Robots', s.robots], ['Streak', st.current], ['Best streak', st.best],
      ['Career pts', points(careerPoints(p))], ['Specimens', Object.keys(collectionOf(p)).length + '/' + SPECIMENS.length]].map(([k, v]) => '<div><strong>' + v + '</strong><small>' + k + '</small></div>').join('') + '</div>' +
    '<div class="spread" aria-label="Answers by procedure">' + tiers.map((t, k) => '<div style="--c:' + t.color + ';--i:' + t.ink + '"><i style="height:' + (8 + s.counts[k] / top * 56).toFixed(1) + 'px"></i><b>' + s.counts[k] + '</b>' + icon(t.icon) + '</div>').join('') + '</div>' +
    (account.canSignIn ? (account.kind === 'server' ? '<button class="secondary" id="signOut">Sign out</button>' :
      '<form class="field" id="signIn"><label>Helix account</label><input id="name" placeholder="Name" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20">' +
      '<input id="password" type="password" placeholder="Password (8+ characters)" autocomplete="current-password" maxlength="200"><p class="small err" role="alert"></p>' +
      '<div class="row"><button class="secondary" value="in">Sign in</button><button class="primary" value="up">Create account</button></div>' +
      '<p class="small">Rounds you played here as a guest move into the account.</p></form>') : '') +
    (account.kind === 'server' ? '' : '<details class="transfer"><summary>' + (account.kind === 'local' ? 'Move progress to another device' : 'Bring in a guest save') + '</summary>' +
      (account.kind === 'local' ? '<p class="small">Copy this code, then paste it on the other device. It holds your rounds, jars and name.</p><textarea id="code" readonly rows="3"></textarea><button class="secondary" id="copyCode">' + icon('copy') + 'Copy code</button>' : '') +
      '<label for="paste" class="small">Paste a save code to merge it here</label><textarea id="paste" rows="2" spellcheck="false"></textarea><button class="secondary" id="loadCode">Merge code</button><p class="small err" role="alert" id="codeErr"></p></details>'))
  $('#handleForm').onsubmit = async e => {
    e.preventDefault()
    try { await account.setHandle($('#handle').value); openProfile() } catch (err) { $('#handleForm .err').textContent = err.message }
  }
  if ($('#signOut')) $('#signOut').onclick = async () => { await account.signOut(); openProfile() }
  if ($('#signIn')) $('#signIn').onsubmit = async e => {
    e.preventDefault()
    const create = e.submitter?.value === 'up', err = $('#signIn .err')
    err.textContent = create ? 'Creating account…' : 'Signing in…'
    try { await account.signIn($('#name').value, $('#password').value, create); openProfile() } catch (x) { err.textContent = x.message }
  }
  if ($('#code')) $('#code').value = encodeSave(p)
  if ($('#copyCode')) $('#copyCode').onclick = async () => {
    try { await navigator.clipboard.writeText($('#code').value); $('#copyCode').innerHTML = icon('copy') + 'Copied' } catch { $('#code').select() }
  }
  if ($('#loadCode')) $('#loadCode').onclick = async () => {
    try { await account.importSave($('#paste').value); openProfile() } catch (x) { $('#codeErr').textContent = x.message || 'That code didn’t work.' }
  }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-open]')
  if (!b || b.closest('#body .jarcard')) return
  const open = { ranked: openRanked, career: openCareer, specimens: () => openSpecimens(b.dataset.spec), archive: openArchive, board: () => openBoard('day'), ladder: () => openBoard('ladder'), profile: openProfile, sets: openSets }
  open[b.dataset.open]?.()
})
$('#me').onclick = openProfile
account.on(() => {
  renderAvatar()
  if (phase === 'start') renderStart()
  stockShelf()
})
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
renderStart()
renderAvatar()
stockShelf()
fitViewport()
