// Where the profile lives. Every copy keeps a profile on this device. A Helix
// server adds name-and-password accounts with shared leaderboards. Opened as
// a Claude artifact, a signed-in viewer's profile follows their Claude account
// and the leaderboards are shared with everyone else who can open the page.
const account = (() => {
  const KEY = 'helix-profile', TOKEN = 'helix-token'
  const api = document.querySelector('meta[name="helix-api"]')?.content || null
  const listeners = new Set()
  let kind = 'local', status = '', token = read(TOKEN), cloud = null
  let profile = loadLocal()

  function read(k) { try { return localStorage.getItem(k) } catch { return null } }
  function write(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} }
  function loadLocal() {
    let raw = null
    try { raw = JSON.parse(read(KEY) || 'null') } catch {}
    const p = cleanProfile(raw)
    if (!raw) {
      // Fold the career bank from before profiles into the new one, once.
      try {
        const old = JSON.parse(read('helix-career') || 'null')
        if (old) p.legacy = { points: Math.max(0, Math.floor(+old.points || 0)), robots: Math.max(0, Math.floor(+old.robots || 0)) }
      } catch {}
      write(KEY, JSON.stringify(p))
    }
    return p
  }
  function changed(note) {
    if (note !== undefined) status = note
    write(KEY, JSON.stringify(profile))
    for (const f of listeners) f(profile)
  }
  // Drops travel too: a guest's jars were rolled with the guest's seed. A Helix
  // server ignores them and rolls its own.
  const wire = r => ({ day: r.day, mode: r.mode, tiers: r.tiers, labels: r.labels, at: r.at, drops: r.drops })
  const timeout = (promise, ms = 10000) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(Error('Timed out')), ms))])

  // ---------- Helix server ----------
  async function call(route, body) {
    const headers = {}
    if (body) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = 'Bearer ' + token
    const res = await timeout(fetch(api + '/' + route, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined }), 9000)
    const data = await res.json().catch(() => ({}))
    if (res.status === 401 && token && route !== 'login') {
      token = null; write(TOKEN, null)
      if (kind === 'server') { kind = 'local'; profile = newProfile(); changed('Signed out. Sign in again to keep syncing.') }
    }
    if (!res.ok) throw Object.assign(Error(data.error || 'The server isn’t answering. Try again soon.'), { status: res.status })
    return data
  }
  async function serverStart() {
    if (!token) return
    try {
      const { profile: remote } = await call('me')
      const owner = 'server:' + remote.name.toLowerCase()
      const local = profile
      profile = cleanProfile(remote)
      kind = 'server'
      // Rounds banked while offline, or as a guest before signing in.
      const waiting = Object.values(local.results).filter(r => (local.owner === owner && r.pending) || local.owner === 'guest')
      if (waiting.length) profile = cleanProfile((await call('results', { results: waiting.map(wire) })).profile)
      changed('')
    } catch (e) {
      if (token && profile.owner.startsWith('server:')) { kind = 'server'; changed('Offline. Rounds will sync later.') }
    }
  }
  async function signIn(name, password, create) {
    const guest = profile
    const body = { name: name.trim(), password }
    if (create) Object.assign(body, { handle: guest.handle, seed: guest.seed })
    const data = await call(create ? 'register' : 'login', body)
    token = data.token; write(TOKEN, token)
    kind = 'server'
    profile = cleanProfile(data.profile)
    // A guest's rounds on this device move into the account.
    if (guest.owner === 'guest' && (Object.keys(guest.results).length || guest.legacy.points)) {
      try { profile = cleanProfile((await call('results', { results: Object.values(guest.results).map(wire), legacy: guest.legacy })).profile) }
      catch { for (const r of Object.values(guest.results)) if (!profile.results[r.day]) profile.results[r.day] = { ...r, pending: true } }
    }
    changed('')
  }
  async function signOut() {
    try { if (token) await call('logout', {}) } catch {}
    token = null; write(TOKEN, null)
    kind = 'local'
    profile = newProfile()
    changed('')
  }

  // ---------- Claude artifact ----------
  async function cloudStart() {
    if (api || typeof window.claude?.use !== 'function') return
    let db, user
    try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]) } catch { return }
    if (!db || !user) return
    const uid = await user.id().catch(() => null)
    if (!uid || typeof uid !== 'string') return
    const owner = 'cloud:' + uid
    let snap
    try { snap = await timeout(db.collection('data/users/' + uid).get()) } catch { return }
    let meta = null
    const results = {}
    for (const doc of snap.docs || []) {
      const id = doc.id ?? doc.ref?.id, value = doc.data()
      if (id === 'meta') meta = value
      else if (value && Number.isInteger(value.day)) results[value.day] = value
    }
    // An empty answer from the cache may just mean nothing has loaded yet.
    if (!meta && snap.metadata?.fromCache) return
    const local = profile
    const mine = local.owner === owner, guest = local.owner === 'guest'
    let next = cleanProfile({
      seed: meta?.seed || (guest || mine ? local.seed : undefined), handle: meta?.handle || (guest || mine ? local.handle : ''),
      legacy: meta?.legacy, results,
    })
    next.owner = owner
    const upload = []
    if (guest || mine) {
      next = mergeProfiles(next, local)
      next.owner = owner
      for (const r of Object.values(next.results)) if (!results[r.day]) upload.push(r)
    }
    for (const r of Object.values(next.results)) delete r.pending
    // A first save proves this viewer may write here. Viewers who can't stay
    // guests on this device.
    if (!meta) { try { await timeout(db.doc('data/users/' + uid + '/meta').set(metaOf(next))) } catch { return } }
    cloud = { db, uid }
    kind = 'cloud'
    profile = next
    changed('')
    try {
      if (meta && guest) await saveMeta()
      for (const r of upload) await db.doc('data/users/' + uid + '/d' + r.day).set(wire(r))
      await publish()
    } catch { status = 'Couldn’t reach your Claude account. Rounds will sync later.'; for (const f of listeners) f(profile) }
  }
  const metaOf = p => ({ seed: p.seed, handle: p.handle, legacy: p.legacy })
  const saveMeta = () => cloud.db.doc('data/users/' + cloud.uid + '/meta').set(metaOf(profile))
  // The public card other players see on the leaderboards.
  async function publish() {
    if (!cloud) return
    // Viewers who may only read the page keep their private save but get no card.
    try { await writeCard() } catch {}
  }
  async function writeCard() {
    const { rating, games } = ratingOf(profile)
    const recent = {}
    for (const r of rankedResults(profile).slice(-30)) recent[r.day] = r.score
    const jars = collectionOf(profile)
    const rarest = Object.keys(jars).sort((a, b) => specimenById[b].grade - specimenById[a].grade).slice(0, 3)
    await cloud.db.doc('players/' + cloud.uid).set({
      handle: profile.handle, rating, games, recent, jars: Object.keys(jars).length, rarest,
      streak: playStreak(profile, dayNumber()).current, updated: Date.now(),
    })
  }
  async function cloudPlayers() {
    const snap = await timeout(cloud.db.collection('players').get())
    return (snap.docs || []).map(doc => {
      const v = doc.data() || {}, id = doc.id ?? doc.ref?.id
      const recent = {}
      for (const [k, s] of Object.entries(v.recent && typeof v.recent === 'object' ? v.recent : {})) {
        if (/^-?\d+$/.test(k) && Number.isInteger(s) && s >= 0 && s <= 1050) recent[k] = s
      }
      return { you: id === cloud.uid, handle: cleanHandle(v.handle) || 'Surgeon', rating: Number.isInteger(v.rating) ? Math.max(0, Math.min(9999, v.rating)) : RATING.start,
        games: Number.isInteger(v.games) ? Math.max(0, v.games) : 0, recent }
    })
  }

  // ---------- shared ----------
  // Banks a finished round unless that day already has one. Returns at once
  // with the result that counts for the day; `synced` settles after upload.
  function bank(result) {
    // Another tab may have banked this day since this page loaded.
    if (kind === 'local') { const fresh = loadLocal(); if (fresh.owner === profile.owner) profile = fresh }
    const existing = profile.results[result.day]
    if (existing) return { banked: false, result: existing, synced: Promise.resolve() }
    const clean = cleanResult(result, profile.seed)
    profile.results[clean.day] = clean
    if (kind !== 'local') clean.pending = true
    changed()
    const synced = (async () => {
      if (kind === 'server') {
        try { profile = cleanProfile((await call('results', { results: [wire(clean)] })).profile); changed('') }
        catch (e) { changed(e.status ? e.message : 'Offline. This round will sync later.') }
      } else if (kind === 'cloud') {
        try {
          await cloud.db.doc('data/users/' + cloud.uid + '/d' + clean.day).set(wire(clean))
          delete clean.pending
          changed('')
          await publish()
        } catch { changed('Couldn’t reach your Claude account. This round will sync later.') }
      }
    })()
    return { banked: true, result: clean, synced }
  }
  async function setHandle(text) {
    const handle = cleanHandle(text)
    if (!handle) throw Error('Choose a name of 2 to 24 letters or numbers.')
    if (kind === 'server') profile = cleanProfile((await call('me', { handle })).profile)
    else profile.handle = handle
    changed()
    if (kind === 'cloud') { await saveMeta(); await publish() }
  }
  async function importSave(code) {
    const incoming = decodeSave(code)
    if (kind === 'server') {
      profile = cleanProfile((await call('results', { results: Object.values(incoming.results).map(wire), legacy: incoming.legacy })).profile)
    } else {
      const owner = profile.owner
      // A guest takes over the code's seed so its specimens stay its own.
      profile = mergeProfiles(owner === 'guest' && !Object.keys(profile.results).length ? { ...incoming, owner } : profile, incoming)
      if (kind === 'cloud') { for (const r of Object.values(incoming.results)) await cloud.db.doc('data/users/' + cloud.uid + '/d' + r.day).set(wire(r)); await saveMeta(); await publish() }
    }
    changed()
  }
  // Daily leaderboard: ranked rounds for one day.
  async function board(day) {
    if (kind === 'server') return call('board?day=' + day)
    if (kind !== 'cloud') return null
    const rows = (await cloudPlayers()).filter(p => p.recent[day] != null).sort((a, b) => b.recent[day] - a.recent[day])
    const entries = rows.map((p, i) => ({ handle: p.handle, score: p.recent[day], you: p.you }))
    entries.forEach((e, i) => { e.rank = i && entries[i - 1].score === e.score ? entries[i - 1].rank : i + 1 })
    return { day, count: entries.length, entries: entries.slice(0, 50), you: entries.find(e => e.you) || null }
  }
  async function ladder() {
    if (kind === 'server') return call('ladder')
    if (kind !== 'cloud') return null
    const rows = (await cloudPlayers()).filter(p => p.games > 0).sort((a, b) => b.rating - a.rating || b.games - a.games)
    const entries = rows.map((p, i) => ({ rank: i + 1, handle: p.handle, rating: p.rating, games: p.games, you: p.you }))
    return { count: entries.length, entries: entries.slice(0, 50), you: entries.find(e => e.you) || null }
  }

  const ready = (async () => { await serverStart(); await cloudStart() })()
  return {
    get profile() { return profile },
    get kind() { return kind },
    get status() { return status },
    get boards() { return kind === 'server' || kind === 'cloud' },
    get user() { return kind === 'server' ? profile.owner.slice(7) : null },
    canSignIn: !!api,
    ready, bank, setHandle, signIn, signOut, importSave, board, ladder,
    on(f) { listeners.add(f) },
  }
})()
