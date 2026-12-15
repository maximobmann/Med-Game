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

// Greek letters and number words people may spell out.
const GREEK = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ω': 'omega' }
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }
function words(text) {
  return String(text).normalize('NFKD').toLowerCase().replace(/[̀-ͯ]/g, '').replace(/[αβγδεκλμω]/g, c => GREEK[c])
    .replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/\bvit\b\.?/g, 'vitamin').replace(/[’']s\b/g, 's')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g, w => NUMBER_WORDS[w])
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}
const FILLER = /^(the|a|an|my|your|some|any|one|1|his|her|their|our)$/
function normalize(question, text) {
  const list = words(text)
  while (list.length > 1 && FILLER.test(list[0])) list.shift()
  if (question.name === 'Human bones' && list.length > 1 && /^bones?$/.test(list.at(-1))) list.pop()
  return list.join('')
}

// Looser spellings of one answer: without generic words, without a plural, in
// any word order, and spelled roughly as it sounds (ph = f, ae = e, doubled
// letters once).
const GENERIC = /^(disease|disorder|syndrome|condition|infection|illness|virus|human|body|of|in|the|a|an|bones?|muscles?|glands?|cells?|enzymes?|hormones?|nerves?|tests?|scans?|surgery|operation|procedure|department|dept|ward|unit|clinic)$/
function stems(key) {
  const out = [key]
  if (key.length <= 4) return out
  if (/ies$/.test(key)) out.push(key.slice(0, -3) + 'y')
  if (/(xes|ches|shes|sses|zes|ses)$/.test(key)) out.push(key.slice(0, -2))
  if (/ves$/.test(key)) out.push(key.slice(0, -3) + 'f', key.slice(0, -3) + 'fe')
  if (/ae$/.test(key)) out.push(key.slice(0, -1))
  if (/[^aeiou]i$/.test(key)) out.push(key.slice(0, -1) + 'us')
  if (/s$/.test(key) && !/(ss|us|is|ous|ics)$/.test(key)) out.push(key.slice(0, -1))
  return out
}
function soundKey(key) {
  return key.replace(/^(pn|ps|kn|gn|wr)/, m => m[1]).replace(/ph/g, 'f').replace(/ae|oe/g, 'e').replace(/rh/g, 'r')
    .replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/x/g, 'ks').replace(/y/g, 'i')
    .replace(/ie|ei/g, 'i').replace(/ou/g, 'o').replace(/(.)\1+/g, '$1')
}
// The consonants of a sound-alike spelling, for vowels typed any old way.
function skeleton(key) {
  const s = soundKey(key)
  return s[0] + s.slice(1).replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1')
}
function spellings(question, text) {
  const key = normalize(question, text)
  const list = words(text)
  while (list.length > 1 && FILLER.test(list[0])) list.shift()
  const plain = list.filter(w => !GENERIC.test(w)).join('')
  const out = new Set(stems(key))
  if (plain && plain !== key) stems(plain).forEach(v => out.add(v))
  if (list.length > 1) out.add([...list].sort().join(''))
  for (const v of [...out]) out.add(soundKey(v))
  return [key, ...[...out].filter(v => v && v !== key)]
}

// Damerau-Levenshtein distance: a swapped pair of letters counts as one typo.
// Stops early and returns the limit once every path is over it.
let rowA = new Int32Array(64), rowB = new Int32Array(64), rowC = new Int32Array(64)
function distance(a, b, limit = 3) {
  if (Math.abs(a.length - b.length) >= limit) return limit
  if (b.length + 1 > rowA.length) { rowA = new Int32Array(b.length + 1); rowB = new Int32Array(b.length + 1); rowC = new Int32Array(b.length + 1) }
  let before = rowA, prev = rowB, row = rowC
  for (let j = 0; j <= b.length; j++) prev[j] = j
  for (let i = 1; i <= a.length; i++) {
    row[0] = i
    let low = i
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1)
      row[j] = v
      if (v < low) low = v
    }
    if (low >= limit) return limit
    const spare = before; before = prev; prev = row; row = spare
  }
  return Math.min(prev[b.length], limit)
}
// How many typos an answer of this length forgives.
const typoAllowance = n => n >= 12 ? 3 : n >= 7 ? 2 : n >= 4 ? 1 : 0
const digitsOf = key => key.replace(/\D/g, '')

function answerIndex(question) {
  if (question.index) return question.index
  const exact = new Map(), loose = new Map(), bones = new Map(), parts = new Map()
  const add = (map, key, answer) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(answer) }
  for (const answer of question.answers) {
    for (const name of answer.slice(1)) {
      const [key, ...rest] = spellings(question, name)
      exact.set(key, answer)
      for (const v of [key, ...rest]) add(loose, v, answer)
      if (key.length >= 5) add(bones, skeleton(key), answer)
      // The main word of a longer name, such as Langerhans in Islets of Langerhans.
      const list = words(name).filter(w => !GENERIC.test(w))
      if (list.length > 1) for (const w of list) if (w.length >= 7 && w.length * 2 >= key.length) stems(w).forEach(v => add(parts, v, answer))
      // Acronyms in longer names, such as ACL in ACL tear.
      const raw = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
      if (raw.length > 1) for (const w of raw) if (/^[A-Z][A-Z0-9]{1,4}$/.test(w)) add(parts, w.toLowerCase(), answer)
    }
  }
  return Object.defineProperty(question, 'index', { value: { exact, loose, bones, parts } }).index
}

// Exact names first, then looser spellings, then forgive typos, unfinished
// words and vowels typed by ear when only one answer fits. When two answers
// fit equally well, offer both instead of guessing.
function lookupAnswer(question, text) {
  const [key, ...rest] = spellings(question, text)
  if (!key) return { row: null }
  const { exact, loose, bones, parts } = answerIndex(question)
  if (exact.has(key)) return { row: exact.get(key), corrected: false }
  const tried = [key, ...rest]
  const pick = rows => rows.length === 1 ? { row: rows[0], corrected: true } : null
  const tied = new Set()
  for (const v of tried) {
    const rows = loose.get(v)
    if (rows?.size === 1) return { row: [...rows][0], corrected: true }
    if (rows) rows.forEach(r => tied.add(r))
  }
  if (tied.size) return { row: null, near: [...tied].slice(0, 3).map(row => row[1]) }
  for (const v of tried) if (parts.get(v)?.size === 1) return { row: [...parts.get(v)][0], corrected: true }

  // Typos: the closest answer wins if nothing else is as close.
  let best = Infinity, found = []
  const close = []
  for (const v of tried) {
    for (const [other, rows] of loose) {
      if (digitsOf(other) !== digitsOf(v)) continue
      let limit = typoAllowance(other.length)
      // Three-letter answers forgive one typo after the first letter.
      if (other.length === 3 && v.length <= 4 && v[0] === other[0]) limit = 1
      if (!limit) continue
      const d = distance(v, other, limit + 2)
      if (d === limit + 1 && v === key && v.length >= 6 && other[0] === v[0]) rows.forEach(r => close.push(r))
      if (d > limit || d > best || (d > 1 && other[0] !== v[0])) continue
      if (d < best) { best = d; found = [] }
      for (const row of rows) if (!found.includes(row)) found.push(row)
    }
  }
  if (found.length) return pick(found) || { row: null, near: found.slice(0, 3).map(row => row[1]) }

  // Unfinished words: a long enough start of exactly one answer.
  if (key.length >= 5) {
    const starts = new Set()
    for (const v of tried) {
      if (v.length < 5) continue
      for (const [other, rows] of loose) {
        if (other.length <= v.length || v.length * 2 < other.length) continue
        const head = other.slice(0, v.length)
        if (head === v || (v.length >= 7 && head[0] === v[0] && distance(v, head, 2) <= 1)) rows.forEach(r => starts.add(r))
      }
    }
    if (starts.size) return pick([...starts]) || { row: null, near: [...starts].slice(0, 3).map(row => row[1]) }
  }

  // Vowels typed by ear: the same consonants as exactly one answer.
  if (key.length >= 5) {
    const rows = bones.get(skeleton(key))
    if (rows && skeleton(key).length >= 4) return pick([...rows]) || { row: null, near: [...rows].slice(0, 3).map(row => row[1]) }
  }
  const near = [...new Set(close)]
  return { row: null, near: near.length <= 3 ? near.map(row => row[1]) : [] }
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
