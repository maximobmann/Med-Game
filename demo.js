// Each row is one distinct answer [points, display name, ...accepted aliases].
// The author chooses the score once per answer, independent of response volume.
// Each tier is a procedure. Rarer answers earn a finer operation and a faster recovery.
const tiers = [
  { name: 'First aid',    title: 'First aid',       points: 10,  color: '#ff7a2f', ink: '#2e1200', icon: 'tierAid',    emoji: '🩹', recovery: '6 weeks',    note: 'The answers most people think of first.' },
  { name: 'Sutures',      title: 'Stitched up',     points: 25,  color: '#17b4f2', ink: '#03283a', icon: 'tierSuture', emoji: '🧵', recovery: '3 weeks',    note: 'Familiar, but a step past the obvious.' },
  { name: 'Open surgery', title: 'Open surgery',    points: 50,  color: '#f0307f', ink: '#ffffff', icon: 'tierOpen',   emoji: '🔪', recovery: '10 days',    note: 'Less common answers that take real recall.' },
  { name: 'Keyhole',      title: 'Keyhole surgery', points: 75,  color: '#4b5cff', ink: '#ffffff', icon: 'tierKey',    emoji: '📷', recovery: '4 days',     note: 'Specialist knowledge.' },
  { name: 'Microsurgery', title: 'Microsurgery',    points: 100, color: '#9d3dff', ink: '#ffffff', icon: 'tierMicro',  emoji: '🔬', recovery: '2 days',     note: 'Unusual details few players reach.' },
  { name: 'Robotic',      title: 'Robotic surgery', points: 150, color: '#ffc21f', ink: '#2b1d00', icon: 'tierRobot',  emoji: '🤖', recovery: 'Home today', note: 'Only one or two answers per question earn the robot.' },
]

// Career ranks, by total career points.
const ranks = [
  { name: 'Average person', points: 0 },
  { name: 'Curious learner', points: 350 },
  { name: 'Science student', points: 1000 },
  { name: 'Pre-med student', points: 2200 },
  { name: 'Med student', points: 4000 },
  { name: 'Intern', points: 7500 },
  { name: 'Resident', points: 12000 },
  { name: 'Fellow', points: 18000 },
  { name: 'Attending', points: 26000 },
  { name: 'Chief of surgery', points: 40000 },
]
function rankFor(points) {
  let i = 0
  while (i + 1 < ranks.length && points >= ranks[i + 1].points) i++
  return { index: i, rank: ranks[i], next: ranks[i + 1] || null }
}

function normalize(question, text) {
  let value = text.normalize('NFKD').trim().toLowerCase().replace(/^(the|a|an|my|your)\s+/, '')
  if (question.name === 'Human bones') value = value.replace(/ ?bones?$/, '')
  // Keep letters and numerals, including B12, and ignore apostrophes in names.
  return value.replace(/[\s.\-,'’̀-ͯ]+/g, '')
}

// Looser spellings of one answer: without generic words, without a plural,
// and spelled roughly as it sounds (ph = f, ae = e, doubled letters once).
const GENERIC = /\b(disease|disorder|syndrome|condition|infection|illness|virus|human|body|of the|in the|the|a|an)\b/g
function stemKey(key) {
  return key.length > 4 && !/(ss|us|is|ous|ics)$/.test(key) ? key.replace(/(ies)$/, 'y').replace(/(xes|ches|shes|ses)$/, m => m.slice(0, -2)).replace(/s$/, '') : key
}
function soundKey(key) {
  return key.replace(/^(pn|ps|kn|gn)/, m => m[1]).replace(/ph/g, 'f').replace(/ae|oe/g, 'e').replace(/rh/g, 'r')
    .replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')
}
function spellings(question, text) {
  const key = normalize(question, text)
  const plain = normalize(question, text.toLowerCase().replace(/[’']s\b/g, '').replace(GENERIC, ' '))
  const out = new Set([key, stemKey(key)])
  if (plain) { out.add(plain); out.add(stemKey(plain)) }
  for (const v of [...out]) out.add(soundKey(v))
  return [key, ...[...out].filter(v => v && v !== key)]
}

// Damerau-Levenshtein distance: a swapped pair of letters counts as one typo.
function distance(a, b, limit = 3) {
  if (Math.abs(a.length - b.length) >= limit) return limit
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}
const typoAllowance = n => n >= 13 ? 3 : n >= 8 ? 2 : n >= 5 ? 1 : 0
const digitsOf = key => key.replace(/\D/g, '')

function answerIndex(question) {
  if (question.index) return question.index
  const exact = new Map(), loose = new Map()
  for (const answer of question.answers) {
    for (const name of answer.slice(1)) {
      const [key, ...rest] = spellings(question, name)
      exact.set(key, answer)
      for (const v of [key, ...rest]) {
        if (!loose.has(v)) loose.set(v, new Set())
        loose.get(v).add(answer)
      }
    }
  }
  return Object.defineProperty(question, 'index', { value: { exact, loose } }).index
}

// Exact names first, then looser spellings, then forgive a typo or two when
// only one answer is that close. Close calls between answers are suggested.
function lookupAnswer(question, text) {
  const [key, ...rest] = spellings(question, text)
  if (!key) return { row: null }
  const { exact, loose } = answerIndex(question)
  if (exact.has(key)) return { row: exact.get(key), corrected: false }
  for (const v of [key, ...rest]) {
    const rows = loose.get(v)
    if (rows?.size === 1) return { row: [...rows][0], corrected: true }
  }
  let best = Infinity, found = []
  for (const v of [key, ...rest]) {
    const limit = typoAllowance(v.length)
    if (!limit) continue
    for (const [other, rows] of loose) {
      if (other.length < 5 || digitsOf(other) !== digitsOf(v)) continue
      const d = distance(v, other, limit + 1)
      if (d > limit || d > best || (d > 1 && other[0] !== v[0])) continue
      if (d < best) { best = d; found = [] }
      for (const row of rows) if (!found.includes(row)) found.push(row)
    }
  }
  if (found.length === 1) return { row: found[0], corrected: true }
  return { row: null, near: found.slice(0, 3).map(row => row[1]) }
}

function matchAnswer(question, text) {
  const { row, corrected } = lookupAnswer(question, text)
  if (!row) return null
  const [points, label] = row
  return { label, tier: tiers.find(tier => tier.points === points), corrected }
}
// When a typo sits between two answers, offer both rather than guess.
function suggestions(question, text) {
  return lookupAnswer(question, text).near || []
}

function tierSize(question, tier) {
  return question.answers.filter(([points]) => points === tier.points).length
}
