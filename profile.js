// A player's profile is the list of rounds they banked. Career points,
// rating, league, streaks and the specimen shelf are all derived from it,
// so two devices can merge by taking the first finished round of each day.
const LAUNCH = Date.UTC(2026, 11, 13)
const ARCHIVE_FROM = -28 // four weeks of preseason lists before launch
const dayNumber = (ms = Date.now()) => Math.floor((ms - LAUNCH) / 86400000)
const dayDate = n => new Date(LAUNCH + n * 86400000)
const dayLabel = (n, style = 'long') => dayDate(n).toLocaleDateString('en-US', style === 'short' ?
  { month: 'short', day: 'numeric', timeZone: 'UTC' } : { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

// Case outcomes: 0-5 are procedure tiers, -1 referred, -2 the patient woke up.
const scoreOf = list => list.reduce((sum, t) => sum + (t >= 0 ? tiers[t].points : 0), 0)

// ---------- ranked ----------
// Surgeon rating (SR). Every ranked round is measured against a par that
// rises with your rating, so the rating settles where your usual score is par.
const LEAGUES = [
  { name: 'Bronze', min: 0, color: '#d07a3a', ink: '#ffffff' },
  { name: 'Silver', min: 1150, color: '#a9bccb', ink: '#14242e' },
  { name: 'Gold', min: 1350, color: '#ffc21f', ink: '#2b1d00' },
  { name: 'Platinum', min: 1550, color: '#2fd3c4', ink: '#03312d' },
  { name: 'Diamond', min: 1750, color: '#4f8dff', ink: '#ffffff' },
  { name: 'Master', min: 2000, color: '#a43dff', ink: '#ffffff' },
  { name: 'Legend', min: 2300, color: '#ff2f8e', ink: '#ffffff' },
]
const RATING = { start: 1000, placements: 5 }
function leagueFor(rating) {
  let i = 0
  while (i + 1 < LEAGUES.length && rating >= LEAGUES[i + 1].min) i++
  return { index: i, league: LEAGUES[i], next: LEAGUES[i + 1] || null }
}
function par(rating) { return Math.max(60, Math.min(760, 140 + (rating - RATING.start) * .32)) }
function ratingDelta(rating, score, games) {
  const d = Math.max(-30, Math.min(45, Math.round((score - par(rating)) * .14)))
  return games < RATING.placements ? d * 2 : d
}
function ratingHistory(profile) {
  let rating = RATING.start, games = 0
  return rankedResults(profile).map(r => {
    const delta = ratingDelta(rating, r.score, games), before = rating
    rating = Math.max(0, rating + delta)
    games++
    return { day: r.day, score: r.score, par: Math.round(par(before)), before, delta: rating - before, after: rating, placement: games <= RATING.placements }
  })
}
const rankedResults = profile => Object.values(profile.results).filter(r => r.mode === 'ranked').sort((a, b) => a.day - b.day)
function ratingOf(profile) {
  const h = ratingHistory(profile)
  return { rating: h.length ? h.at(-1).after : RATING.start, games: h.length, history: h }
}

// ---------- streaks, career and collection ----------
function playStreak(profile, today) {
  const days = new Set(rankedResults(profile).map(r => r.day))
  let best = 0, run = 0, prev = null
  for (const d of [...days].sort((a, b) => a - b)) {
    run = prev !== null && d === prev + 1 ? run + 1 : 1
    best = Math.max(best, run); prev = d
  }
  let current = 0
  for (let d = days.has(today) ? today : today - 1; days.has(d); d--) current++
  return { current, best, today: days.has(today) }
}
function careerPoints(profile) {
  return profile.legacy.points + Object.values(profile.results).reduce((s, r) => s + r.score, 0)
}
function collectionOf(profile) {
  const out = {}
  const ordered = Object.values(profile.results).sort((a, b) => a.day - b.day || a.at - b.at)
  for (const r of ordered) for (const d of r.drops) {
    if (!specimenById[d.id]) continue
    const c = out[d.id] ||= { count: 0, gilded: 0, first: r.day }
    c.count++
    if (d.gilded) c.gilded++
  }
  return out
}
function profileStats(profile) {
  const all = Object.values(profile.results)
  const counts = tiers.map(() => 0)
  let robots = profile.legacy.robots
  for (const r of all) for (const t of r.tiers) if (t >= 0) { counts[t]++; if (t === tiers.length - 1) robots++ }
  const best = all.reduce((m, r) => Math.max(m, r.score), 0)
  const mean = all.length ? all.reduce((s, r) => s + r.score, 0) / all.length : 0
  return { rounds: all.length, best, mean, counts, robots }
}

// ---------- names, cleaning and merging ----------
const HANDLE_WORDS = [
  ['Steady', 'Swift', 'Calm', 'Bold', 'Bright', 'Keen', 'Lucky', 'Sharp', 'Nimble', 'Quiet', 'Brave', 'Witty', 'Gentle', 'Rapid', 'Clever', 'Sunny'],
  ['Scalpel', 'Suture', 'Stitch', 'Pulse', 'Retractor', 'Forceps', 'Lancet', 'Clamp', 'Splint', 'Gauze', 'Probe', 'Bandage', 'Monitor', 'Syringe', 'Plaster', 'Tourniquet'],
]
function defaultHandle(seed) {
  const h = hash32('handle|' + seed)
  return 'Dr ' + HANDLE_WORDS[0][h % 16] + ' ' + HANDLE_WORDS[1][(h >>> 8) % 16]
}
function cleanHandle(text) {
  const value = String(text || '').normalize('NFKC').replace(/[^\p{L}\p{N} .'’_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24)
  return value.length >= 2 ? value : ''
}
function randomSeed() {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
}
function newProfile(seed = randomSeed()) {
  return { v: 1, seed, handle: defaultHandle(seed), owner: 'guest', legacy: { points: 0, robots: 0 }, results: {} }
}

// Anything read from storage, a save code or the network is checked here.
function cleanResult(raw, seed) {
  if (!raw || typeof raw !== 'object') return null
  const day = Number(raw.day)
  if (!Number.isInteger(day) || day < ARCHIVE_FROM || day > dayNumber() + 1) return null
  const list = Array.isArray(raw.tiers) ? raw.tiers.map(Number) : []
  if (list.length !== 7 || list.some(t => !Number.isInteger(t) || t < -2 || t > 5)) return null
  const mode = raw.mode === 'ranked' ? 'ranked' : 'archive'
  const labels = Array.isArray(raw.labels) ? raw.labels.slice(0, 7).map(l => String(l || '').slice(0, 80)) : []
  const drops = Array.isArray(raw.drops) ? raw.drops.filter(d => d && specimenById[d.id] && Number.isInteger(d.case) && d.case >= 0 && d.case < 7)
    .map(d => ({ id: d.id, grade: specimenById[d.id].grade, gilded: !!d.gilded, case: d.case })) : roundDrops(seed, day, list)
  return { day, mode, tiers: list, labels, score: scoreOf(list), at: Number(raw.at) || 0, drops, ...(raw.pending ? { pending: true } : {}) }
}
function cleanProfile(raw) {
  const base = newProfile(typeof raw?.seed === 'string' && /^[a-f0-9]{8,32}$/.test(raw.seed) ? raw.seed : undefined)
  if (!raw || typeof raw !== 'object') return base
  base.handle = cleanHandle(raw.handle) || base.handle
  base.owner = typeof raw.owner === 'string' ? raw.owner.slice(0, 120) : 'guest'
  base.legacy = { points: Math.max(0, Math.floor(+raw.legacy?.points || 0)), robots: Math.max(0, Math.floor(+raw.legacy?.robots || 0)) }
  for (const r of Object.values(raw.results || {})) {
    const c = cleanResult(r, base.seed)
    if (c) base.results[c.day] = c
  }
  return base
}
// The first round finished on a day wins, wherever it was played.
function mergeProfiles(into, from) {
  const out = { ...into, results: { ...into.results }, legacy: { ...into.legacy } }
  for (const r of Object.values(from.results)) {
    const mine = out.results[r.day]
    if (!mine || (r.at && r.at < mine.at)) out.results[r.day] = r
  }
  out.legacy.points = Math.max(out.legacy.points, from.legacy.points)
  out.legacy.robots = Math.max(out.legacy.robots, from.legacy.robots)
  return out
}

// ---------- save codes ----------
// A guest can move progress to another browser with a short text code.
function encodeSave(profile) {
  const rows = Object.values(profile.results).map(r => [r.day, r.mode === 'ranked' ? 1 : 0, r.tiers.map(t => t + 2).join(''), r.at,
    r.drops.map(d => d.case + (d.gilded ? '*' : '') + ':' + d.id).join(',')])
  const json = JSON.stringify({ s: profile.seed, h: profile.handle, l: [profile.legacy.points, profile.legacy.robots], r: rows })
  const body = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return 'HX1.' + body + '.' + hash32(body).toString(36)
}
function decodeSave(code) {
  const [tag, body, sum] = String(code).trim().replace(/\s+/g, '').split('.')
  if (tag !== 'HX1' || !body || hash32(body).toString(36) !== sum) throw Error('That save code is incomplete or mistyped.')
  const data = JSON.parse(decodeURIComponent(escape(atob(body.replace(/-/g, '+').replace(/_/g, '/')))))
  const results = {}
  for (const [day, ranked, list, at, drops] of data.r || []) {
    results[day] = { day, mode: ranked ? 'ranked' : 'archive', tiers: String(list).split('').map(c => +c - 2), at,
      drops: String(drops || '').split(',').filter(Boolean).map(d => { const [k, id] = d.split(':'); return { id, case: parseInt(k), gilded: k.endsWith('*') } }) }
  }
  return cleanProfile({ seed: data.s, handle: data.h, legacy: { points: data.l?.[0], robots: data.l?.[1] }, results })
}
