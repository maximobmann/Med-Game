// Each row is one distinct answer [points, display name, ...accepted aliases].
// The author chooses the score once per answer, independent of response volume.
// Each tier is a procedure. Rarer answers earn a finer operation and a faster recovery.
const tiers = [
  { name: 'First aid',    title: 'First aid',       points: 10,  color: '#b06a26', ink: '#ffffff', icon: 'tierAid',    emoji: '🩹', recovery: '6 weeks',    note: 'The answers most people think of first.' },
  { name: 'Sutures',      title: 'Stitched up',     points: 25,  color: '#2f8f83', ink: '#ffffff', icon: 'tierSuture', emoji: '🧵', recovery: '3 weeks',    note: 'Familiar, but a step past the obvious.' },
  { name: 'Open surgery', title: 'Open surgery',    points: 50,  color: '#c2414b', ink: '#ffffff', icon: 'tierOpen',   emoji: '🔪', recovery: '10 days',    note: 'Less common answers that take real recall.' },
  { name: 'Keyhole',      title: 'Keyhole surgery', points: 75,  color: '#3d68d8', ink: '#ffffff', icon: 'tierKey',    emoji: '📷', recovery: '4 days',     note: 'Specialist knowledge.' },
  { name: 'Microsurgery', title: 'Microsurgery',    points: 100, color: '#7650d8', ink: '#ffffff', icon: 'tierMicro',  emoji: '🔬', recovery: '2 days',     note: 'Unusual details few players reach.' },
  { name: 'Robotic',      title: 'Robotic surgery', points: 150, color: '#d99a12', ink: '#2b1d00', icon: 'tierRobot',  emoji: '🤖', recovery: 'Home today', note: 'Only one or two answers per question earn the robot.' },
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
  let value = text.normalize('NFKD').trim().toLowerCase().replace(/^the\s+/, '')
  if (question.name === 'Human bones') value = value.replace(/ bones?$/, '')
  // Keep letters and numerals, including B12, and ignore apostrophes in names.
  return value.replace(/[\s.\-,'’\u0300-\u036f]+/g, '')
}

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = row
  }
  return previous[b.length]
}

// Exact names first. Then forgive one typo (two in long words) when only one answer is that close.
function matchAnswer(question, text) {
  const key = normalize(question, text)
  if (!key) return null
  let row = question.answers.find(([, ...names]) => names.some(name => normalize(question, name) === key))
  let corrected = false
  if (!row && key.length >= 5 && /^[a-z]+$/.test(key)) {
    let closest = key.length >= 9 ? 3 : 2, found = []
    for (const answer of question.answers) {
      for (const name of answer.slice(1)) {
        const other = normalize(question, name)
        if (other.length < 5) continue
        const d = distance(key, other)
        if (d < closest) { closest = d; found = [answer] }
        else if (d === closest && !found.includes(answer)) found.push(answer)
      }
    }
    if (found.length === 1) { row = found[0]; corrected = true }
  }
  if (!row) return null
  const [points, label] = row
  return { label, tier: tiers.find(tier => tier.points === points), corrected }
}

function tierSize(question, tier) {
  return question.answers.filter(([points]) => points === tier.points).length
}
