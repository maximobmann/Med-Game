// Run with node --test scoring.test.js
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = ['demo.js', 'questions.js', 'scores.js'].map(f => fs.readFileSync(__dirname + '/' + f, 'utf8')).join('\n')
const {tiers, samples, tierSize, normalize, matchAnswer, suggestions, ranks, rankFor, dailyCases, distribution, compareScores, QUESTION_SETS, setById} = vm.runInNewContext(
  source + '\n;({tiers, samples, tierSize, normalize, matchAnswer, suggestions, ranks, rankFor, dailyCases, distribution, compareScores, QUESTION_SETS, setById})'
)

test('six increasing point values, seven varied daily cases', () => {
  assert.deepEqual(Array.from(tiers, t => t.points), [10,25,50,75,100,150])
  assert.equal(samples.length, 35)
  for (const day of [-10, -1, 0, 1, 2, 1000]) {
    const today = dailyCases(day)
    assert.equal(today.length, 7)
    assert.equal(new Set(today).size, 7)
    assert.ok(today.every(q => !dailyCases(day+1).includes(q)))
    assert.ok(today.every(q => q.answers.length >= 20))
  }
})

test('daily lists recombine all 35 questions without back-to-back repeats', () => {
  const lists = Array.from({length: 70}, (_, day) => dailyCases(day))
  for (let day = 0; day < lists.length; day++) {
    if (day % 5 === 0) assert.equal(new Set(lists.slice(day, day + 5).flat()).size, samples.length)
    if (day > 0) assert.ok(lists[day].every(q => !lists[day - 1].includes(q)))
    if (day >= 5) assert.ok(lists[day].some(q => !lists[day - 5].includes(q)))
  }
})

test('five themed sets of seven cases feed the daily mix', () => {
  assert.equal(QUESTION_SETS.length, 5)
  const seen = new Set()
  for (const set of QUESTION_SETS) {
    assert.ok(set.id && set.name && set.blurb && set.icon && set.color && set.ink, set.id)
    assert.equal(set.cases.length, 7)
    assert.equal(setById(set.id), set)
    for (const q of set.cases) { assert.equal(q.set, set.id); assert.ok(!seen.has(q)); seen.add(q) }
  }
  assert.equal(seen.size, samples.length)
  assert.equal(setById('nope'), null)
  assert.equal(setById(null), null)
  // Each slot of the daily mix draws from a different position, one case per set.
  for (const day of [0, 1, 9]) assert.equal(new Set(dailyCases(day).map(q => QUESTION_SETS.find(s => s.cases.includes(q)).cases.indexOf(q))).size, 7)
})

test('easier tiers hold the most answers', () => {
  for (const q of samples) {
    const sizes = tiers.map(t => tierSize(q, t))
    assert.ok(sizes.every((n, i) => !i || n < sizes[i - 1]), q.name + ': ' + sizes.join(' / '))
    assert.ok(q.answers.length >= 60, q.name)
  }
})

for (const question of samples) {
  test(question.prompt, () => {
    const highest = tierSize(question, tiers.at(-1))
    assert.ok(highest === 1 || highest === 2, 'only one or two distinct answers may score 150')
    for (const tier of tiers) assert.ok(tierSize(question, tier) >= 1, tier.name)
    const keys = new Map()
    const labels = new Set()
    for (const [points, label, ...aliases] of question.answers) {
      assert.ok(!labels.has(label), 'duplicate answer')
      labels.add(label)
      for (const name of [label, ...aliases]) {
        const key = normalize(question, name)
        assert.ok(key)
        if (keys.has(key)) assert.equal(keys.get(key), label, 'conflicting aliases')
        keys.set(key, label)
        const match = matchAnswer(question, '  ' + name.toUpperCase() + ' ')
        assert.equal(match.label, label)
        assert.equal(match.tier.points, points)
      }
    }
    assert.equal(matchAnswer(question, ''), null)
    assert.equal(matchAnswer(question, 'not in key'), null)
  })
}

test('every tier is a distinct procedure with its own colour', () => {
  assert.deepEqual(Array.from(tiers, t => t.name), ['First aid','Sutures','Open surgery','Keyhole','Microsurgery','Robotic'])
  assert.equal(new Set(Array.from(tiers, t => t.color)).size, tiers.length)
  for (const t of tiers) assert.ok(t.title && t.recovery && t.emoji && t.icon, t.name)
})

test('small typos are forgiven, ambiguous ones are not', () => {
  const find = topic => samples.find(q => q.name === topic)
  assert.equal(matchAnswer(find('Human bones'), 'mandable').label, 'Mandible')
  assert.equal(matchAnswer(find('Human bones'), 'mandable').corrected, true)
  assert.equal(matchAnswer(find('Hormones'), 'oxytocn').label, 'Oxytocin')
  assert.equal(matchAnswer(find('Hormones'), 'adrenocorticotropik hormone').label, 'Adrenocorticotropic hormone')
  assert.equal(matchAnswer(find('Medicines'), 'flovastatin'), null)
  assert.equal(matchAnswer(find('Vitamins & minerals'), 'B13'), null)
  assert.equal(matchAnswer(find('Human bones'), 'Mandible').corrected, false)
})

test('career ranks climb with banked points', () => {
  assert.equal(rankFor(0).rank.name, ranks[0].name)
  assert.equal(rankFor(0).rank.name, 'Average person')
  assert.equal(rankFor(3999).rank.name, 'Pre-med student')
  assert.equal(rankFor(4000).rank.name, 'Med student')
  for(const rank of ranks) assert.equal(rankFor(rank.points).rank.name, rank.name)
  const top = rankFor(1e6)
  assert.equal(top.rank, ranks.at(-1))
  assert.equal(top.next, null)
})

test('every question names its case', () => {
  for (const q of samples) assert.ok(q.name && q.art, q.prompt)
})

test('bell curve uses exact combination counts and separates ties', () => {
  const list = dailyCases(1)
  const histogram = distribution(list)
  const model = compareScores(histogram, 0)
  assert.equal(model.count, list.reduce((n, q) => n * q.answers.length, 1))
  assert.equal(histogram[1050], list.reduce((n, q) => n * tierSize(q, tiers.at(-1)), 1))
  assert.ok(model.sigma > 0)
  const sample = compareScores({0: 1, 50: 2, 100: 1}, 50)
  assert.equal(sample.mean, 50)
  assert.equal(sample.sigma, Math.sqrt(1250))
  assert.equal(sample.below, 1)
  assert.equal(sample.tied, 2)
  assert.equal(compareScores({70: 2}, 70).sigma, 0)
})

test('recognises everyday names and punctuation', () => {
  const check = (name, alias, label) => assert.equal(matchAnswer(samples.find(q => q.name === name), alias).label, label)
  check('Medicines', 'Tylenol', 'Acetaminophen')
  check('Infections', 'Covid 19', 'COVID-19')
  check('Body compounds', 'H₂O', 'Water')
  check('Long-term illness', "Parkinson's", 'Parkinson’s disease')
  check('Human bones', 'kneecap', 'Patella')
})

test('autocorrect handles swapped letters, plurals, sound-alike spellings and filler words', () => {
  const check = (name, typed, label) => {
    const match = matchAnswer(samples.find(q => q.name === name), typed)
    assert.equal(match?.label, label, typed)
    return match
  }
  assert.equal(check('Infections', 'pnuemonia', 'Pneumonia').corrected, true)
  check('Infections', 'numonia', 'Pneumonia')
  check('Long-term illness', 'alzhiemers', 'Alzheimer’s disease')
  check('Long-term illness', 'celiac', 'Celiac disease')
  check('Long-term illness', 'diabeties', 'Diabetes')
  check('Feeling unwell', 'diarhea', 'Diarrhea')
  check('Everyday sugars', 'cherry', 'Cherries')
  check('Human bones', 'collar bone', 'Clavicle')
  check('Medicines', 'benadril', 'Diphenhydramine')
  check('Hormones', 'seratonin', 'Serotonin')
})

test('lenient autocorrect: unfinished words, word order, spellings by ear and main words', () => {
  const check = (name, typed, label) => assert.equal(matchAnswer(samples.find(q => q.name === name), typed)?.label, label, typed)
  check('Medicines', 'acetamin', 'Acetaminophen')
  check('Medicines', 'paracetamole', 'Acetaminophen')
  check('Long-term illness', 'diebeetis', 'Diabetes')
  check('Long-term illness', 'type one diabetes', 'Type 1 diabetes')
  check('Body organs', 'gland pituitary', 'Pituitary gland')
  check('Hormones', 'testos', 'Testosterone')
  check('Hormones', 'growth', 'Growth hormone')
  check('Infections', 'flue', 'Flu')
  check('Infections', 'chiken pox', 'Chickenpox')
  check('Common injuries', 'acl', 'ACL tear')
  check('Cell types', 'red blood', 'Red blood cell')
  check('Muscles', 'quadriceps muscle', 'Quads')
  check('Feeling unwell', 'nausious', 'Nausea')
  check('Vitamins & minerals', 'vit c', 'Vitamin C')
  check('Vitamins & minerals', 'K', 'Vitamin K')
  check('Body elements', 'Fe', 'Iron')
  for (const [name, typed] of [['Body organs', 'banana'], ['Human bones', 'hand'], ['Hormones', 'water'], ['Long-term illness', 'blood']]) {
    assert.equal(matchAnswer(samples.find(q => q.name === name), typed), null, typed)
  }
})

test('a two-letter fix must keep the first letter, and close calls are offered', () => {
  const meds = samples.find(q => q.name === 'Medicines')
  assert.equal(matchAnswer(meds, 'flovastatin'), null)
  assert.deepEqual([...suggestions(meds, 'flovastatin')].sort(), ['Fluvastatin', 'Lovastatin'])
  assert.deepEqual([...suggestions(meds, 'zzzz')], [])
  const hormones = samples.find(q => q.name === 'Hormones')
  assert.equal(matchAnswer(hormones, 'zelatonim'), null)
  assert.equal(matchAnswer(hormones, 'melatonim').label, 'Melatonin')
})
