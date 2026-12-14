// Run with node --test
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = ['demo.js', 'specimens.js', 'profile.js'].map(f => fs.readFileSync(__dirname + '/' + f, 'utf8')).join('\n')
const game = vm.runInNewContext(source + `
;({ tiers, SPECIMENS, SPECIMEN_DATA, rollSpecimen, roundDrops, dropOdds, jarSVG, LEAGUES, leagueFor, par, ratingHistory, ratingOf,
   playStreak, careerPoints, collectionOf, profileStats, newProfile, cleanResult, cleanProfile, mergeProfiles, encodeSave, decodeSave,
   cleanHandle, defaultHandle, dayNumber, ARCHIVE_FROM })`, { crypto: globalThis.crypto, btoa, atob, Date })

const ranked = (day, tiers, at = day) => ({ day, mode: 'ranked', tiers, at })
const plain = x => JSON.parse(JSON.stringify(x))

test('specimen data is complete and every grade has jars', () => {
  const { SPECIMENS, SPECIMEN_DATA, jarSVG } = game
  assert.equal(new Set(SPECIMENS.map(s => s.id)).size, SPECIMENS.length)
  for (let g = 0; g < 6; g++) assert.ok(SPECIMENS.some(s => s.grade === g))
  for (const row of SPECIMEN_DATA.gradeOdds) assert.equal(Math.round(row.reduce((a, b) => a + b) * 1e6) / 1e6, 100)
  for (const s of SPECIMENS) {
    assert.match(jarSVG(s), /^<svg[^>]+class="jar g\d/)
    assert.ok(s.note && s.d && s.fluid && s.body)
  }
})

test('rarer answers drop more often, find rarer jars, and the robot always drops', () => {
  const { rollSpecimen, SPECIMEN_DATA, dropOdds } = game
  for (let t = 1; t < 6; t++) {
    assert.ok(SPECIMEN_DATA.dropChance[t] > SPECIMEN_DATA.dropChance[t - 1])
    assert.ok(dropOdds(t, 5) > dropOdds(t - 1, 5))
    assert.ok(SPECIMEN_DATA.gradeOdds[t][0] < SPECIMEN_DATA.gradeOdds[t - 1][0])
  }
  for (let day = 0; day < 500; day++) assert.ok(rollSpecimen('feedface', day, day % 7, 5))
  const seen = [0, 0, 0, 0, 0, 0]
  for (let day = 0; day < 20000; day++) if (rollSpecimen('cafe0001', day, 0, 0)) seen[0]++
  for (let day = 0; day < 20000; day++) if (rollSpecimen('cafe0001', day, 0, 3)) seen[3]++
  assert.ok(Math.abs(seen[0] / 20000 - .05) < .01 && Math.abs(seen[3] / 20000 - .26) < .015)
  assert.equal(rollSpecimen('abc', 1, 2, -1), null)
  assert.equal(rollSpecimen('abc', 1, 2, -2), null)
})

test('rolls are fixed by seed, day, case and tier, and match the server', () => {
  const { rollSpecimen } = game
  assert.deepEqual(plain(rollSpecimen('a1b2c3d4e5f60718', 0, 0, 5)), { id: 'smokers-lung', grade: 1, gilded: false, case: 0 })
  assert.deepEqual(plain(rollSpecimen('adc4fab2ab12', -6, 5, 4)), { id: 'tapeworm', grade: 1, gilded: true, case: 5 })
  assert.deepEqual(plain(rollSpecimen('56e27d59ab12', 13, 6, 5)), { id: 'original-helix', grade: 5, gilded: false, case: 6 })
  assert.equal(rollSpecimen('0011223344556677', 12, 1, 4), null)
  assert.deepEqual(plain(rollSpecimen('beef', 9, 3, 2)), plain(rollSpecimen('beef', 9, 3, 2)))
})

test('rating settles where your usual score is par', () => {
  const { ratingOf, par, leagueFor } = game
  const results = {}
  ;[300, 300, 300, 300, 300, 450, 90, 1050, 0, 620].forEach((s, i) => { results[i] = { day: i, mode: 'ranked', score: s } })
  results[20] = { day: 20, mode: 'archive', score: 1050 }
  const r = ratingOf({ results })
  assert.equal(r.rating, 1264)
  assert.equal(r.games, 10)
  assert.equal(r.history[0].delta, 44) // placements move twice as far
  assert.ok(r.history.every(h => h.delta >= -60 && h.delta <= 90))
  assert.ok(par(1500) > par(1000))
  // A steady 300 settles just under 1,500, where 300 is par to within rounding.
  const steady = {}
  for (let d = 0; d < 300; d++) steady[d] = { day: d, mode: 'ranked', score: 300 }
  assert.ok(Math.abs(ratingOf({ results: steady }).rating - 1500) < 15)
  assert.equal(leagueFor(1149).league.name, 'Bronze')
  assert.equal(leagueFor(1150).league.name, 'Silver')
  assert.equal(leagueFor(9999).league.name, 'Legend')
  assert.equal(leagueFor(9999).next, null)
})

test('streaks count ranked days in a row', () => {
  const { playStreak } = game
  const p = days => ({ results: Object.fromEntries(days.map(d => [d, { day: d, mode: 'ranked' }])) })
  assert.deepEqual(plain(playStreak(p([1, 2, 3, 5, 6]), 7)), { current: 2, best: 3, today: false })
  assert.equal(playStreak(p([5, 6, 7]), 7).current, 3)
  assert.equal(playStreak(p([1, 2]), 7).current, 0)
})

test('stored rounds are cleaned and rescored', () => {
  const { cleanResult, roundDrops } = game
  const r = cleanResult({ day: 1, mode: 'ranked', tiers: [5, 0, -1, -2, 1, 2, 3], score: 99999, at: 5 }, 'seed1234')
  assert.equal(r.score, 150 + 10 + 25 + 50 + 75)
  assert.deepEqual(plain(r.drops), plain(roundDrops('seed1234', 1, r.tiers)))
  assert.equal(cleanResult({ day: game.dayNumber() + 2, tiers: [0, 0, 0, 0, 0, 0, 0] }, 's'), null) // not yet open
  for (const bad of [{ day: 3, tiers: [0, 0] }, { day: 3, tiers: [9, 0, 0, 0, 0, 0, 0] }, { day: game.ARCHIVE_FROM - 1, tiers: [0, 0, 0, 0, 0, 0, 0] },
    { day: 1.5, tiers: [0, 0, 0, 0, 0, 0, 0] }, null, 'x']) assert.equal(cleanResult(bad, 's'), null)
  assert.equal(cleanResult({ day: 1, tiers: [5, 5, 5, 5, 5, 5, 5], drops: [{ id: 'nonsense', case: 0 }] }, 's').drops.length, 0)
})

test('merging keeps the first finished round of each day', () => {
  const { cleanProfile, mergeProfiles } = game
  const a = cleanProfile({ seed: 'aaaaaaaa', results: { '-3': ranked(-3, [0, 0, 0, 0, 0, 0, 0], 200), '-2': ranked(-2, [1, 1, 1, 1, 1, 1, 1], 300) } })
  const b = cleanProfile({ seed: 'bbbbbbbb', results: { '-3': ranked(-3, [5, 5, 5, 5, 5, 5, 5], 100), '-1': ranked(-1, [2, 2, 2, 2, 2, 2, 2], 400) }, legacy: { points: 900 } })
  const m = mergeProfiles(a, b)
  assert.equal(m.seed, 'aaaaaaaa')
  assert.deepEqual(plain(Object.keys(m.results).sort()), ['-1', '-2', '-3'])
  assert.equal(m.results[-3].score, 1050)
  assert.equal(m.legacy.points, 900)
})

test('save codes round-trip and reject typos', () => {
  const { cleanProfile, encodeSave, decodeSave, collectionOf, careerPoints } = game
  const p = cleanProfile({ seed: '0123456789abcdef', handle: 'Dr Zoë', legacy: { points: 40, robots: 1 },
    results: { 0: ranked(0, [5, 4, 3, 2, 1, 0, -1]), '-5': { day: -5, mode: 'archive', tiers: [5, 5, 5, -2, 0, 0, 0], at: 9 } } })
  const code = encodeSave(p)
  const back = decodeSave(code)
  assert.equal(back.handle, 'Dr Zoë')
  assert.equal(back.seed, p.seed)
  assert.deepEqual(plain(back.results), plain(p.results))
  assert.deepEqual(plain(collectionOf(back)), plain(collectionOf(p)))
  assert.equal(careerPoints(back), careerPoints(p))
  assert.throws(() => decodeSave(code.slice(0, -3) + 'zzz'))
  assert.throws(() => decodeSave('hello'))
})

test('names are tidied', () => {
  const { cleanHandle, defaultHandle } = game
  assert.equal(cleanHandle('  Dr   <b>Rex</b> '), 'Dr bRexb')
  assert.equal(cleanHandle('x'), '')
  assert.equal(cleanHandle('a'.repeat(40)).length, 24)
  assert.match(defaultHandle('abc'), /^Dr \w+ \w+$/)
  assert.equal(defaultHandle('abc'), defaultHandle('abc'))
})
