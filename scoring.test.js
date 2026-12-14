// Run with node --test scoring.test.js
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = fs.readFileSync(__dirname + '/demo.js', 'utf8')
const {tiers, samples, tierSize, normalize, matchAnswer} = vm.runInNewContext(
  source + '\n;({tiers, samples, tierSize, normalize, matchAnswer})'
)

test('six increasing point values, seven questions', () => {
  assert.deepEqual(Array.from(tiers, t => t.points), [10,25,50,75,100,150])
  assert.equal(samples.length, 7)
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

test('every tier is a distinct layer with its own colour', () => {
  assert.deepEqual(Array.from(tiers, t => t.name), ['Skin','Tissue','Bloodstream','Cell','Nucleus','Helix'])
  assert.equal(new Set(Array.from(tiers, t => t.color)).size, tiers.length)
})

test('small typos are forgiven, ambiguous ones are not', () => {
  const find = topic => samples.find(q => q.prompt.includes(topic))
  assert.equal(matchAnswer(find('skull'), 'mandable').label, 'Mandible')
  assert.equal(matchAnswer(find('skull'), 'mandable').corrected, true)
  assert.equal(matchAnswer(find('pituitary'), 'oxytocn').label, 'Oxytocin')
  assert.equal(matchAnswer(find('pituitary'), 'adrenocorticotropik hormone').label, 'Adrenocorticotropic hormone')
  assert.equal(matchAnswer(find('statin'), 'flovastatin'), null)
  assert.equal(matchAnswer(find('cranial'), 'cn 13'), null)
  assert.equal(matchAnswer(find('skull'), 'Mandible').corrected, false)
})
