// The operating theatre: a small orthographic 3D renderer drawn on a 2D canvas.
// The room is 16 × 16 world units with 5.4-high walls, z points up. Rarer answers earn finer procedures.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const theatre = (() => {
  const canvas = document.getElementById('world')
  const ctx = canvas.getContext('2d')
  const PI = Math.PI, TAU = 2 * PI, YAW = PI / 4, PITCH = Math.atan(Math.SQRT1_2)
  const FONT = 'DM, system-ui, sans-serif'

  // ---------- maths ----------
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v
  const mix = (a, b, t) => a + (b - a) * t
  const mixP = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const len = a => Math.hypot(a[0], a[1], a[2])
  const norm = a => mul(a, 1 / (len(a) || 1))
  const inOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
  const outC = t => 1 - (1 - t) ** 3
  const outBack = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2
  const span = (t, a, b) => clamp((t - a) / (b - a))
  const bell = (t, a, b) => Math.sin(span(t, a, b) * PI)
  let seed = 7
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  // A point along a path of points, eased per leg.
  const along = (pts, t) => {
    const k = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(k))
    return mixP(pts[i], pts[i + 1], inOut(k - i))
  }

  // ---------- colour and light ----------
  const rgbs = new Map()
  const rgb = hex => {
    let c = rgbs.get(hex)
    if (!c) { const n = parseInt(hex.slice(1), 16); rgbs.set(hex, c = [n >> 16, n >> 8 & 255, n & 255]) }
    return c
  }
  const tone = (hex, f = 1, a = 1) => {
    const c = rgb(hex)
    return 'rgba(' + (Math.min(255, c[0] * f) | 0) + ',' + (Math.min(255, c[1] * f) | 0) + ',' + (Math.min(255, c[2] * f * 1.015) | 0) + ',' + a + ')'
  }
  const LIGHT = norm([.5, .14, .86])
  const lit = n => (.55 + .45 * Math.max(0, dot(n, LIGHT))) / (.55 + .45 * LIGHT[2])

  // ---------- camera ----------
  const ROOM = [8, 7.6, 1.6]
  const cam = { yaw: YAW, s: 40, f: [...ROOM], cy: .55 }
  let W = 300, H = 300, dpr = 1, cs = 1, sn = 0, ox = 0, oy = 0, V = [0, 0, 1], LX = 0, LY = -1
  const cp = Math.cos(PITCH), sp = Math.sin(PITCH)
  let free = null, fit = 40

  function setCamera() {
    cs = Math.cos(cam.yaw); sn = Math.sin(cam.yaw)
    ox = W / 2; oy = H * cam.cy
    V = [sn * cp, cs * cp, sp]
    LX = LIGHT[0] * cs - LIGHT[1] * sn; LY = (LIGHT[0] * sn + LIGHT[1] * cs) * sp - LIGHT[2] * cp
    const l = Math.hypot(LX, LY); LX /= l; LY /= l
  }
  function P(x, y, z) {
    const dx = x - cam.f[0], dy = y - cam.f[1], dz = z - cam.f[2]
    return [ox + (dx * cs - dy * sn) * cam.s, oy + ((dx * sn + dy * cs) * sp - dz * cp) * cam.s]
  }
  const Pv = p => P(p[0], p[1], p[2])
  const faces = n => dot(n, V) > 1e-3

  // ---------- canvas helpers ----------
  function path(pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
    ctx.closePath()
  }
  function fill(pts, style, seam = true) {
    path(pts); ctx.fillStyle = style; ctx.fill()
    if (seam) { ctx.strokeStyle = style; ctx.lineWidth = .7; ctx.stroke() }
  }
  function line(a, b, style, w, cap = 'round', g = ctx) {
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1])
    g.strokeStyle = style; g.lineWidth = w; g.lineCap = cap; g.stroke()
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.roundRect(x, y, w, h, r)
  }
  function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU) }
  // Draw 2D content on a plane in the world: local x follows ex, local y follows ey.
  function mapTo(O, ex, ey, draw) {
    const o = Pv(O), a = Pv(add(O, ex)), b = Pv(add(O, ey))
    ctx.save()
    ctx.setTransform(dpr * (a[0] - o[0]), dpr * (a[1] - o[1]), dpr * (b[0] - o[0]), dpr * (b[1] - o[1]), dpr * o[0], dpr * o[1])
    draw(ctx)
    ctx.restore()
  }
  const ccw = pts => {
    const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
    return [...pts].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]))
  }

  // ---------- depth-sorted items ----------
  // Every solid is an axis-aligned bounding box plus a draw function. Boxes that overlap on screen
  // are ordered by a separating axis; anything still tied falls back to centre depth.
  // Boxes separated along two axes that disagree cannot really overlap on screen, so they get no order.
  let items = [], shadows = [], cycles = 0
  function put(min, max, draw, bias = 0, flat = false) { const it = { min, max, draw, bias, flat }; items.push(it); return it }
  // Several solids that sort as one unit (a person's body, one arm and its instrument).
  function group(fn, bias = 0, flat = false, alpha = 1) {
    const outer = items
    items = []
    fn()
    const inner = items
    items = outer
    if (!inner.length) return
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]
    for (const it of inner) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], it.min[k]); max[k] = Math.max(max[k], it.max[k]) }
    return put(min, max, () => {
      for (const it of inner) it.d = (it.min[0] + it.max[0]) / 2 * V[0] + (it.min[1] + it.max[1]) / 2 * V[1] + (it.min[2] + it.max[2]) / 2 * V[2] + it.bias
      inner.sort((a, b) => a.d - b.d)
      if (alpha < 1) ctx.globalAlpha = alpha
      for (const it of inner) it.draw()
      ctx.globalAlpha = 1
    }, bias, flat)
  }
  function behind(a, b) {
    let vote = 0
    for (let k = 0; k < 3; k++) {
      if (Math.abs(V[k]) < 1e-3) continue
      let v = 0
      if (a.max[k] <= b.min[k] + 1e-4) v = V[k] > 0 ? 1 : -1
      else if (b.max[k] <= a.min[k] + 1e-4) v = V[k] < 0 ? 1 : -1
      if (v && vote && v !== vote) return 0
      vote ||= v
    }
    if (vote) return vote
    if (b.over === a) return 1
    if (a.over === b) return -1
    // two parts of a person: compare how far in front they are, ignoring height
    if (a.flat && b.flat) return a.h <= b.h ? 1 : -1
    return a.d <= b.d ? 1 : -1
  }
  // Do two convex outlines on screen miss each other? (separating axis test)
  function apart(p, q) {
    for (const poly of [p, q]) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], nx = a[1] - b[1], ny = b[0] - a[0]
        let p0 = 1e9, p1 = -1e9, q0 = 1e9, q1 = -1e9
        for (const v of p) { const d = v[0] * nx + v[1] * ny; if (d < p0) p0 = d; if (d > p1) p1 = d }
        for (const v of q) { const d = v[0] * nx + v[1] * ny; if (d < q0) q0 = d; if (d > q1) q1 = d }
        if (p1 <= q0 + .5 || q1 <= p0 + .5) return true
      }
    }
    return false
  }
  function ordered() {
    for (const it of items) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      const corners = []
      for (let k = 0; k < 8; k++) {
        const s = P(k & 1 ? it.max[0] : it.min[0], k & 2 ? it.max[1] : it.min[1], k & 4 ? it.max[2] : it.min[2])
        corners.push(s)
        if (s[0] < x0) x0 = s[0]; if (s[0] > x1) x1 = s[0]
        if (s[1] < y0) y0 = s[1]; if (s[1] > y1) y1 = s[1]
      }
      it.r = [x0, y0, x1, y1]
      it.hull = convex(corners)
      it.d = (it.min[0] + it.max[0]) / 2 * V[0] + (it.min[1] + it.max[1]) / 2 * V[1] + (it.min[2] + it.max[2]) / 2 * V[2] + it.bias
      it.h = (it.min[0] + it.max[0]) / 2 * V[0] + (it.min[1] + it.max[1]) / 2 * V[1]
      it.before = []; it.seen = false
    }
    items.sort((a, b) => a.d - b.d)
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j]
        if (a.r[2] <= b.r[0] || b.r[2] <= a.r[0] || a.r[3] <= b.r[1] || b.r[3] <= a.r[1] || apart(a.hull, b.hull)) continue
        const v = behind(a, b)
        if (v > 0) b.before.push(a); else if (v < 0) a.before.push(b)
      }
    }
    const out = []
    const visit = it => {
      if (it.seen === 1) cycles++
      if (it.seen) return
      it.seen = 1
      for (const b of it.before) visit(b)
      it.seen = 2
      out.push(it)
    }
    for (const it of items) visit(it)
    return out
  }

  // ---------- solids ----------
  function prism(pts, z0, z1, color, o = {}) {
    const min = [Infinity, Infinity, z0], max = [-Infinity, -Infinity, z1]
    for (const p of pts) {
      min[0] = Math.min(min[0], p[0]); min[1] = Math.min(min[1], p[1])
      max[0] = Math.max(max[0], p[0]); max[1] = Math.max(max[1], p[1])
    }
    put(min, max, () => drawPrism(pts, z0, z1, color, o), o.bias)
  }
  function box(x, y, z, w, d, h, color, o = {}) {
    let pts
    if (o.r) {
      const c = Math.cos(o.r), s = Math.sin(o.r), cx = x + w / 2, cy = y + d / 2
      pts = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [cx + (u * c - v * s) / 2, cy + (u * s + v * c) / 2])
    } else pts = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]
    prism(pts, z, z + h, color, o)
  }
  function drawPrism(pts, z0, z1, color, o = {}) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      const n = norm([b[1] - a[1], a[0] - b[0], 0])
      if (!faces(n)) continue
      const q = [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)]
      const f = lit(n) * (o.shade || 1)
      let style = tone(o.side || color, f)
      if (z1 - z0 > 1 && !o.flat) {
        style = ctx.createLinearGradient(q[0][0], q[0][1], q[3][0], q[3][1])
        style.addColorStop(0, tone(o.side || color, f * .86)); style.addColorStop(.45, tone(o.side || color, f))
      }
      fill(q, style)
      o.face?.(i, b, a, z0, z1, f)
    }
    if (o.noTop) return
    const top = pts.map(p => P(p[0], p[1], z1))
    fill(top, tone(o.top || color, o.topShade || 1))
    o.lid?.(pts, z1)
    if (!o.flat) { path(top); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = .8; ctx.stroke() }
  }
  function cyl(x, y, z, r, h, color, o = {}) {
    put([x - r, y - r, z], [x + r, y + r, z + h], () => {
      const front = Math.atan2(cs, sn), N = o.n || 14, side = []
      for (let i = 0; i <= N; i++) { const a = front - PI / 2 + PI * i / N; side.push(P(x + r * Math.cos(a), y + r * Math.sin(a), z)) }
      for (let i = N; i >= 0; i--) { const a = front - PI / 2 + PI * i / N; side.push(P(x + r * Math.cos(a), y + r * Math.sin(a), z + h)) }
      const g = ctx.createLinearGradient(side[0][0], side[0][1], side[N][0], side[N][1])
      for (let i = 0; i <= 6; i++) {
        const a = front - PI / 2 + PI * i / 6
        g.addColorStop(i / 6, tone(color, lit([Math.cos(a), Math.sin(a), 0]) * (o.shade || 1)))
      }
      fill(side, g)
      if (o.noTop) return
      const top = []
      for (let i = 0; i < 24; i++) { const a = TAU * i / 24; top.push(P(x + r * Math.cos(a), y + r * Math.sin(a), z + h)) }
      fill(top, tone(o.top || color, 1))
      o.lid?.(x, y, z + h, r)
    }, o.bias)
  }
  function ball(p, r, color, o = {}) {
    put([p[0] - r, p[1] - r, p[2] - r], [p[0] + r, p[1] + r, p[2] + r], () => {
      const c = Pv(p), R = r * cam.s
      const g = ctx.createRadialGradient(c[0] + LX * R * .42, c[1] + LY * R * .42, R * .05, c[0], c[1], R)
      g.addColorStop(0, tone(color, 1.13)); g.addColorStop(.55, tone(color, .98)); g.addColorStop(1, tone(color, .74))
      disc(ctx, c[0], c[1], R); ctx.fillStyle = g; ctx.fill()
      o.paint?.(c, R)
    }, o.bias)
  }
  function drawRod(A, B, w, color, o = {}) {
    line(A, B, tone(color, o.dark || .8), w * 2, o.cap)
    let nx = A[1] - B[1], ny = B[0] - A[0]
    const l = Math.hypot(nx, ny) || 1
    nx /= l; ny /= l
    if (nx * LX + ny * LY < 0) { nx = -nx; ny = -ny }
    const k = w * .4
    line([A[0] + nx * k, A[1] + ny * k], [B[0] + nx * k, B[1] + ny * k], tone(color, 1.08), w * .75, o.cap)
  }
  function rod(a, b, r, color, o = {}) {
    put([Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r],
      [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r],
      () => drawRod(Pv(a), Pv(b), r * cam.s, color, o), o.bias)
  }
  function tube(pts, r, color, o = {}) {
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]
    for (const p of pts) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k] - r); max[k] = Math.max(max[k], p[k] + r) }
    put(min, max, () => {
      const s = pts.map(Pv)
      ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1])
      for (let i = 1; i < s.length; i++) ctx.lineTo(s[i][0], s[i][1])
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'
      ctx.strokeStyle = tone(color, .82, o.alpha ?? 1); ctx.lineWidth = r * 2 * cam.s; ctx.stroke()
      if (o.rib) {
        ctx.setLineDash([1.2, r * cam.s * .9]); ctx.strokeStyle = tone(color, .66, o.alpha ?? 1); ctx.stroke(); ctx.setLineDash([])
      }
      ctx.strokeStyle = tone(color, 1.1, o.alpha ?? 1); ctx.lineWidth = r * .7 * cam.s
      ctx.translate(LX * r * .35 * cam.s, LY * r * .35 * cam.s); ctx.stroke(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }, o.bias)
  }
  // A lying half-cylinder along x, optionally pitched up around a pivot (used for the patient's torso).
  function hump(x0, x1, yc, zb, ry, rz, color, o = {}) {
    const a = o.ang || 0, piv = o.pivot ?? x1, ca = Math.cos(a), sa = Math.sin(a)
    const T = (x, y, z) => { const dx = x - piv, dz = z - zb; return [piv + dx * ca + dz * sa, y, zb - dx * sa + dz * ca] }
    const R = n => [n[0] * ca + n[2] * sa, n[1], -n[0] * sa + n[2] * ca]
    const N = 10, prof = []
    for (let i = 0; i <= N; i++) { const t = PI * i / N; prof.push([yc + ry * Math.cos(t), zb + rz * Math.sin(t)]) }
    const corners = [T(x0, yc - ry, zb), T(x1, yc + ry, zb), T(x0, yc, zb + rz), T(x1, yc, zb + rz)]
    const min = [Math.min(...corners.map(p => p[0])), yc - ry, Math.min(...corners.map(p => p[2]))]
    const max = [Math.max(...corners.map(p => p[0])), yc + ry, Math.max(...corners.map(p => p[2]))]
    put(min, max, () => {
      for (let i = 0; i < N; i++) {
        const t = PI * (i + .5) / N, n = R(norm([0, Math.cos(t) / ry, Math.sin(t) / rz]))
        if (!faces(n)) continue
        const [y0, z0] = prof[i], [y1, z1] = prof[i + 1]
        fill([T(x0, y0, z0), T(x1, y0, z0), T(x1, y1, z1), T(x0, y1, z1)].map(Pv), tone(color, lit(n)))
      }
      for (const [x, s] of [[x0, -1], [x1, 1]]) {
        const n = R([s, 0, 0])
        if (faces(n)) fill(prof.map(([y, z]) => Pv(T(x, y, z))), tone(o.end || color, lit(n)))
      }
      const n = R([0, 0, -1])
      if (faces(n)) fill([T(x0, yc - ry, zb), T(x1, yc - ry, zb), T(x1, yc + ry, zb), T(x0, yc + ry, zb)].map(Pv), tone(color, lit(n) * .8))
    }, o.bias)
    return T
  }
  function shadow(x, y, rx, ry, a = .2) {
    shadows.push(() => mapTo([x, y, .004], [rx, 0, 0], [0, ry, 0], g => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      gr.addColorStop(0, 'rgba(38,58,66,' + a + ')'); gr.addColorStop(1, 'rgba(38,58,66,0)')
      g.fillStyle = gr; disc(g, 0, 0, 1); g.fill()
    }))
  }
  // Flat artwork lying on a horizontal surface, sorted like a solid.
  function decal(c, u, k, ext, draw, bias = 0) {
    put([c[0] - ext, c[1] - ext, c[2]], [c[0] + ext, c[1] + ext, c[2] + .01],
      () => mapTo(c, [u[0] * k, u[1] * k, 0], [-u[1] * k, u[0] * k, 0], draw), bias)
  }

  // ---------- the cases ----------
  const SITES = {
    head: { p: [4.7, 8, 3.27], u: [0, 1], s: .5, zoom: 1.2, surgeon: [5.15, 6.05, PI / 2], assistant: [7.25, 6.05, PI / 2], scope: [3.4, 4.1] },
    chest: { p: [6.2, 8, 2.92], u: [1, 0], s: .9, window: true, surgeon: [6.6, 6.05, PI / 2], assistant: [8.7, 6.05, PI / 2], scope: [4.9, 4.1] },
    abdomen: { p: [8.15, 8, 2.83], u: [1, 0], s: .9, window: true, surgeon: [8.25, 6.05, PI / 2], assistant: [10.35, 6.05, PI / 2], scope: [6.5, 4.1] },
    arm: { p: [7.0, 10.35, 2.48], u: [0, 1], s: .55, zoom: 1.1, surgeon: [5.75, 10.6, -.2], assistant: [8.6, 6.05, PI / 2], scope: [4.6, 13.2], lamp: [.9, -.3] },
  }
  const CREW = {
    surgeon: { gown: '#5b92cf', pants: '#4a7fb8', cap: '#2f5f99', mask: '#d3e9f4', skin: '#d9a37e', glove: '#efdcb9', phase: 0 },
    assistant: { gown: '#78acd8', pants: '#5d8fc0', cap: '#3d7a6e', mask: '#d3e9f4', skin: '#8d5a3c', glove: '#efdcb9', phase: 1.3 },
    nurse: { gown: '#2f8a86', pants: '#267370', cap: '#e07a8a', mask: '#d7eef0', skin: '#f0c7a2', glove: '#efdcb9', phase: 2.1 },
    anaes: { gown: '#3d5785', pants: '#334a72', cap: '#f6b72a', mask: '#d7eef0', skin: '#b97a56', glove: '#9b8ae0', phase: 3.4 },
  }
  const TRAY = [12.25, 6.65, 3.1]
  const CONSOLE = [8.6, 4.25]
  const XRAY = { skull: 'skull', brain: 'skull', pituitary: 'skull', capsule: 'chest', molecule: 'pelvis', citrus: 'pelvis', wrist: 'hand' }
  const SITE_OF = { skull: 'head', brain: 'head', pituitary: 'head', capsule: 'chest', molecule: 'abdomen', citrus: 'abdomen', wrist: 'arm' }

  let site = SITES.abdomen, film = 'pelvis', phase = 'idle'
  let act = null, held = null, fumbleAt = -1e9, now = 0
  let rows = [], clockLeft = 25, clockTotal = 25, clockOn = false
  let parts = [], S = null
  const lampAim = [...ROOM], lampOff = [.75, .75]
  let lampPower = 0

  // A point on the operating site: u along the wound, v across it, in hundredths of a world unit.
  const at = (u, v = 0, dz = 0) => [
    site.p[0] + (site.u[0] * u - site.u[1] * v) * .01 * site.s,
    site.p[1] + (site.u[1] * u + site.u[0] * v) * .01 * site.s,
    site.p[2] + dz]
  // Where a hand holds an instrument whose tip is at `tip`, seen from a person.
  const grip = (who, tip, reach = .5, up = .42) => {
    const d = norm([who.x - tip[0], who.y - tip[1], 0])
    return add(tip, [d[0] * reach, d[1] * reach, up])
  }
  const hold = (who, side, p, w = 1, tool = null) => { who[side] = { p, w }; if (tool) who[side + 'Tool'] = tool }

  function staff(name) {
    const base = name === 'nurse' ? [12.95, 4.95, 1.89] : name === 'anaes' ? [3.15, 9.85, -.86] : site[name]
    return { ...CREW[name], name, x: base[0], y: base[1], face: base[2], lean: 0, step: 0, bob: 0 }
  }
  function fresh() {
    return {
      light: 1, lamp: phase === 'idle' ? [8.4, 8, 2.4] : site.p, lampOn: phase === 'idle' ? .55 : 1,
      zoom: null, yaw: null, lift: 0,
      surgeon: staff('surgeon'), assistant: staff('assistant'), nurse: staff('nurse'), anaes: staff('anaes'),
      wound: { marker: phase === 'idle' ? 0 : 1, cut: 0, jag: 0, glow: -1, open: 0, frame: 0, inside: 0, stitches: 0, staples: 0, scar: 0, fine: 0, gold: 0, star: 0, plasters: 0, bandage: 0, squash: 1 },
      ports: [], flyer: null, thread: null, taken: {}, pip: 0, iris: 0, scope: 0, robot: null,
      patient: { sit: 0, wave: 0 }, monitor: { alarm: 0, referred: 0, label: null, color: null },
      cheer: 0, tray: 0, shrug: 0, lasers: 0,
    }
  }

  // ---------- acts ----------
  const STITCH_U = [-36, -12, 12, 36]
  const PORTS = [[-52, -30], [52, -30], [0, -46]]
  const ACTS = [
    { // First aid: the scrub nurse lobs a plaster onto the site
      dur: 1700, zoom: 1.75, label: 'FIRST AID',
      cues: [[260, 'whoosh'], [1000, 'slap'], [1300, 'pat']],
      fx: [[1000, () => burst('puff', at(0, 0, .05), 14, { speed: 1.4, up: .4, size: .9 })]],
      pose(t, S) {
        const n = S.nurse, s = S.surgeon, w = S.wound
        hold(n, 'rh', TRAY, bell(t, 0, 560))
        S.taken.bandage = t > 260
        const fly = span(t, 260, 1000)
        if (fly > 0 && fly < 1) {
          const e = inOut(fly)
          S.flyer = { p: add(mixP(add(TRAY, [0, 0, .1]), at(0, 0, .02), e), [0, 0, 2.3 * Math.sin(PI * e)]), spin: e * TAU * 1.5 + .4 }
        }
        if (t >= 1000) { w.bandage = 1; w.squash = 1 - .35 * bell(t, 1000, 1260) }
        w.marker = 1 - span(t, 850, 1000)
        const pat = span(t, 1080, 1620)
        if (pat > 0 && pat < 1) hold(s, 'rh', at(0, 10, .2 + .28 * Math.abs(Math.cos(pat * PI * 2))), Math.min(1, bell(t, 1080, 1620) * 2.2))
      },
    },
    { // Sutures: four neat stitches across a laceration
      dur: 2700, zoom: 2.05, label: 'SUTURES',
      cues: [[180, 'whoosh'], [850, 'stitch'], [1300, 'stitch'], [1750, 'stitch'], [2200, 'stitch'], [2430, 'snip']],
      fx: [[2430, () => burst('spark', at(40, 22, .1), 6, { speed: .7, size: .5, color: '#ffffff' })]],
      pose(t, S) {
        const w = S.wound, s = S.surgeon, a = S.assistant
        w.marker = 1 - span(t, 0, 220); w.cut = outC(span(t, 0, 320)); w.jag = 1; w.len = 48
        w.stitches = clamp(Math.floor((t - 400) / 450), 0, 4)
        if (t >= 300 && t < 2250) {
          const j = clamp(Math.floor((t - 400) / 450), 0, 3), p = span(t - 400 - j * 450, 0, 450), u = STITCH_U[j]
          const tip = along([at(u - 4, -30, .42), at(u, -13, 0), at(u, 13, 0), at(u + 8, 34, .5)], t < 400 ? 0 : p)
          hold(s, 'rh', grip(s, tip, .42, .4), span(t, 300, 420), { kind: 'needle', tip })
          S.thread = [tip, at(u + 6, 30, .2), j > 0 ? at(STITCH_U[j - 1], 14, .02) : at(-48, 0, .02)]
          const fx = at(u, -18, .04)
          hold(s, 'lh', grip(s, fx, .45, .45), span(t, 300, 420), { kind: 'forceps', tip: fx })
          if (Math.hypot(a.x - site.p[0], a.y - site.p[1]) < 2.6) hold(a, 'lh', grip(a, at(u + 20, -24, .1), .5, .5), span(t, 300, 500), { kind: 'forceps', tip: at(u + 20, -16, .04) })
        } else if (t >= 2250) {
          const k = bell(t, 2250, 2700), tip = at(40, 22, .06)
          hold(s, 'rh', grip(s, tip, .45, .42), k, { kind: 'scissors', tip, open: t < 2430 ? .6 : 0 })
        }
      },
    },
    { // Open surgery: incision, retractor, repair, then six staples
      dur: 3400, zoom: 2.05, label: 'OPEN SURGERY',
      cues: [[300, 'whoosh'], [980, 'click'], [1500, 'pat'], [2050, 'chime'], [2450, 'click'], [2580, 'click'], [2710, 'click'], [2840, 'click'], [2970, 'click'], [3100, 'click']],
      fx: [[1500, () => burst('spark', at(-10, 0, .05), 8, { speed: .6, size: .6, color: '#fff3c4' })],
        [1850, () => burst('spark', at(14, 2, .05), 8, { speed: .6, size: .6, color: '#fff3c4' })],
        [2050, () => burst('star', at(0, 0, .25), 5, { speed: .5, size: 1, color: '#ffffff', up: .4 })]],
      pose(t, S) {
        const w = S.wound, s = S.surgeon, n = S.nurse
        w.marker = 1 - span(t, 250, 400)
        // the nurse passes the scalpel
        const pass = add(TRAY, [-1.1, -.55, .2])
        hold(n, 'rh', pass, bell(t, 0, 420))
        if (t < 300) hold(s, 'rh', pass, Math.min(1, span(t, 60, 260) * 1.2))
        S.taken.scalpel = t > 260 && t < 1000
        if (t >= 260 && t < 1000) {
          w.cut = inOut(span(t, 320, 950)); w.glow = w.cut
          const tip = at(-70 + 140 * w.cut, 0, .02)
          hold(s, 'rh', grip(s, tip, .4, .42), 1, { kind: 'scalpel', tip })
          hold(s, 'lh', grip(s, at(-20 + 60 * w.cut, -26, .02), .45, .46), span(t, 300, 450))
        }
        if (t >= 300) w.cut = Math.max(w.cut, inOut(span(t, 320, 950)))
        w.open = inOut(span(t, 980, 1320)) * (1 - inOut(span(t, 2150, 2420)))
        w.frame = span(t, 940, 1000) * (1 - span(t, 2420, 2460))
        w.inside = span(t, 1350, 2150)
        if (t >= 1350 && t < 2150) {
          const k = Math.min(1, bell(t, 1350, 2150) * 2.5), q = (t - 1350) / 130
          const tipA = at(-12 + 6 * Math.sin(q), -4, -.02), tipB = at(14 + 5 * Math.cos(q * 1.3), 4, -.02)
          hold(s, 'rh', grip(s, tipB, .42, .44), k, { kind: 'needle', tip: tipB })
          hold(s, 'lh', grip(s, tipA, .42, .44), k, { kind: 'forceps', tip: tipA })
        }
        w.staples = clamp(Math.floor((t - 2450) / 130) + 1, 0, 6)
        if (t >= 2380) {
          const k = Math.min(1, bell(t, 2380, 3400) * 2.2)
          const tip = at(-55 + 110 * clamp((t - 2450) / 650), 0, .05)
          hold(s, 'rh', grip(s, tip, .4, .45), k, { kind: 'stapler', tip })
        }
      },
    },
    { // Keyhole: three ports, an endoscope view, two clips and a snip
      dur: 4000, zoom: 1.85, label: 'KEYHOLE',
      cues: [[60, 'click'], [280, 'click'], [500, 'click'], [1100, 'whoosh'], [1800, 'click'], [2200, 'click'], [2600, 'snip'], [3300, 'pat']],
      fx: [],
      pose(t, S) {
        const w = S.wound, s = S.surgeon, a = S.assistant
        w.marker = 1 - span(t, 0, 200)
        S.ports = PORTS.map(([u, v], k) => {
          const up = outBack(span(t, k * 220, k * 220 + 320)), down = span(t, 3250 + k * 120, 3450 + k * 120)
          return { p: at(u, v, 0), s: up * (1 - down), plaster: down }
        })
        w.plasters = span(t, 3250, 3700)
        const ins = inOut(span(t, 760, 1150)) * (1 - inOut(span(t, 2900, 3250)))
        const tool = (who, k, kind) => {
          const port = add(S.ports[k].p, [0, 0, .42 * S.ports[k].s])
          const d = norm([who.x - port[0], who.y - port[1], 0])
          const hand = add(port, [d[0] * (1.05 - .25 * ins), d[1] * (1.05 - .25 * ins), 1.05 - .45 * ins])
          return { hand, tool: { kind: kind, tip: port, through: ins } }
        }
        const w0 = Math.min(1, span(t, 600, 800) * (1 - span(t, 3250, 3450)) * 1.5)
        if (w0 > 0) {
          const L = tool(s, 0, 'grasper'), R = tool(s, 1, 'clipper')
          hold(s, 'lh', L.hand, w0, L.tool); hold(s, 'rh', R.hand, w0, R.tool)
          if (Math.hypot(a.x - site.p[0], a.y - site.p[1]) < 3.2) { const C = tool(a, 2, 'scope'); hold(a, 'rh', C.hand, w0, C.tool) }
        }
        S.pip = outC(span(t, 1100, 1400)) * (1 - span(t, 2900, 3150))
      },
    },
    { // Microsurgery: the microscope swings in and two vessels are joined
      dur: 4400, zoom: 1.9, label: 'MICROSURGERY',
      cues: [[0, 'servo'], [950, 'whoosh'], [1900, 'stitch'], [2110, 'stitch'], [2320, 'stitch'], [2530, 'stitch'], [2740, 'stitch'], [2950, 'stitch'], [3160, 'stitch'], [3370, 'stitch'], [3560, 'chime'], [4100, 'servo']],
      fx: [],
      pose(t, S) {
        const w = S.wound, s = S.surgeon
        w.marker = 1 - span(t, 0, 300)
        S.scope = inOut(span(t, 0, 900)) * (1 - .6 * inOut(span(t, 4050, 4400)))
        S.iris = outC(span(t, 900, 1300)) * (1 - span(t, 3800, 4100))
        s.lean = S.scope * .9
        const k = Math.min(1, S.scope * 1.4), q = t / 160
        const tA = at(-14 + 3 * Math.sin(q), -6, .02), tB = at(14 + 3 * Math.cos(q), 6, .02)
        hold(s, 'lh', grip(s, tA, .38, .36), k, { kind: 'forceps', tip: tA })
        hold(s, 'rh', grip(s, tB, .38, .36), k, { kind: 'needle', tip: tB, fine: true })
        w.cut = span(t, 1300, 1600); w.fine = 1; w.scar = span(t, 3800, 4300) * .8
      },
    },
    { // Robotic: lights down, the robot descends, lasers and a gold suture, then applause
      dur: 7200, zoom: 1.3, label: 'ROBOTIC', orbit: [2000, 6200],
      cues: [[0, 'whoosh'], [600, 'servo'], [2000, 'servo'], [3000, 'laser'], [4150, 'zip'], [5250, 'chime'], [5800, 'servo'], [5950, 'cheer']],
      fx: [[3900, () => burst('spark', at(0, 0, .1), 18, { speed: 1.1, size: .7, colors: ['#fff3c4', '#f6b72a', '#ff8a6b'] })],
        [5250, () => burst('star', at(0, 0, .3), 8, { speed: .7, size: 1.2, color: '#f6b72a', up: .6 })],
        [5950, () => confetti()]],
      pose(t, S) {
        const w = S.wound, s = S.surgeon, a = S.assistant, n = S.nurse
        S.light = 1 - .55 * inOut(span(t, 0, 700)) * (1 - inOut(span(t, 5800, 6500)))
        S.lamp = add(site.p, [-2.8, -2.6, 0]); S.lampOn = 1 - .7 * span(t, 0, 600) * (1 - span(t, 5900, 6600))
        // the surgeon walks to the console
        const from = [s.x, s.y], walk = inOut(span(t, 250, 1500))
        const mid = [mix(from[0], CONSOLE[0], .5) + .6, mix(from[1], CONSOLE[1], .5) - .1]
        const pos = walk < .5 ? [mix(from[0], mid[0], walk * 2), mix(from[1], mid[1], walk * 2)] : [mix(mid[0], CONSOLE[0], walk * 2 - 1), mix(mid[1], CONSOLE[1], walk * 2 - 1)]
        const dir = walk < 1 && walk > 0 ? Math.atan2(pos[1] - (walk < .5 ? from[1] : mid[1]), pos[0] - (walk < .5 ? from[0] : mid[0])) : -PI / 2
        s.x = pos[0]; s.y = pos[1]
        s.face = walk <= 0 ? s.face : walk >= 1 ? -PI / 2 : dir
        s.step = walk * 14; s.bob = Math.abs(Math.sin(walk * 14)) * .05 * (walk > 0 && walk < 1)
        if (walk >= 1) {
          s.lean = .7
          const pulse = Math.sin(t / 120) * .03
          hold(s, 'lh', [CONSOLE[0] - .35, CONSOLE[1] - .75, 3.0 + pulse], span(t, 1500, 1800))
          hold(s, 'rh', [CONSOLE[0] + .35, CONSOLE[1] - .75, 3.0 - pulse], span(t, 1500, 1800))
        }
        // the robot
        const drop = inOut(span(t, 600, 2000)) * (1 - inOut(span(t, 6200, 7100)))
        const unfold = [0, 1, 2, 3].map(k => inOut(span(t, 2000 + k * 140, 2700 + k * 140)) * (1 - inOut(span(t, 5800 + k * 80, 6300 + k * 80))))
        S.robot = { drop, unfold }
        S.lasers = span(t, 3000, 3300) * (1 - span(t, 4050, 4250))
        w.marker = 1 - span(t, 2600, 3000)
        w.cut = inOut(span(t, 3050, 4050)); w.glow = t < 4100 ? w.cut : -1
        w.gold = inOut(span(t, 4150, 5200))
        w.scar = span(t, 5200, 5800); w.star = outBack(span(t, 5250, 5800))
        S.cheer = span(t, 5900, 6200) * (1 - span(t, 7000, 7200) * .6)
        const raise = bell(t, 6000, 7200)
        if (raise > 0) {
          for (const p of [a, n]) {
            hold(p, 'rh', [p.x + Math.cos(p.face) * .3, p.y + Math.sin(p.face) * .3, 4.6 + .15 * Math.sin(t / 90)], Math.min(1, raise * 1.6))
          }
        }
        S.lift = 1.1
      },
    },
  ]
  const MISSES = {
    timeout: {
      dur: 2000, zoom: 1.5, label: 'TIME UP',
      cues: [[0, 'alarm'], [700, 'alarm'], [950, 'pat']],
      fx: [],
      pose(t, S) {
        S.monitor.alarm = 1 - span(t, 1500, 2000) * .5
        S.lampOn = t < 450 ? (Math.sin(t / 25) > 0 ? 1 : .35) : .45
        if (t > 300) S.lamp = add(site.p, [-1.4, -3, 1.4])
        S.patient.sit = inOut(span(t, 250, 950))
        S.patient.wave = span(t, 850, 1100)
        S.wound.marker = 1 - span(t, 200, 400)
        const up = Math.min(1, bell(t, 100, 2000) * 2)
        for (const p of [S.surgeon, S.assistant]) {
          const fx = Math.cos(p.face), fy = Math.sin(p.face)
          hold(p, 'lh', [p.x + fx * .35 - fy * .55, p.y + fy * .35 + fx * .55, 4.45], up)
          hold(p, 'rh', [p.x + fx * .35 + fy * .55, p.y + fy * .35 - fx * .55, 4.45], up)
        }
      },
    },
    skip: {
      dur: 1300, zoom: 1.35, label: 'REFERRED',
      cues: [[100, 'beep']],
      fx: [],
      pose(t, S) {
        S.monitor.referred = 1
        S.lamp = add(site.p, [-1.5, 2.5, -.6]); S.lampOn = 1 - .6 * span(t, 0, 700)
        S.wound.marker = 1 - span(t, 300, 900)
        S.shrug = bell(t, 150, 1300)
        for (const p of [S.surgeon, S.assistant, S.nurse]) {
          const fx = Math.cos(p.face), fy = Math.sin(p.face), k = Math.min(1, S.shrug * 1.8)
          hold(p, 'lh', [p.x + fx * .25 - fy * .85, p.y + fy * .25 + fx * .85, 3.35], k)
          hold(p, 'rh', [p.x + fx * .25 + fy * .85, p.y + fy * .25 - fx * .85, 3.35], k)
        }
      },
    },
  }

  // ---------- particles ----------
  function burst(kind, p, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = rand() * TAU, v = (o.speed || 1) * (.35 + rand() * .8)
      parts.push({
        kind, p: [...p], v: [Math.cos(a) * v, Math.sin(a) * v, (o.up ?? 1) * (.5 + rand() * 1.2)], age: 0,
        life: (o.life || 1) * (.55 + rand() * .6), color: o.colors ? o.colors[i % o.colors.length] : o.color || '#ffffff',
        size: (o.size || 1) * (.6 + rand() * .8), spin: rand() * TAU,
      })
    }
  }
  function confetti() {
    const colors = ['#f6b72a', '#e0464f', '#3d68d8', '#2f8f83', '#7650d8', '#ffffff']
    for (let i = 0; i < 90; i++) {
      const a = rand() * TAU, r = rand() * 3.5
      parts.push({
        kind: 'confetti', p: [site.p[0] + Math.cos(a) * r, site.p[1] + Math.sin(a) * r, 6 + rand() * 2.5],
        v: [Math.cos(a) * .9, Math.sin(a) * .9, rand() * 1.5], age: 0, life: 2.4 + rand(), color: colors[i % colors.length], size: .8 + rand() * .6, spin: rand() * TAU,
      })
    }
  }
  function stepParts(dt) {
    for (const q of parts) {
      q.age += dt
      const g = q.kind === 'confetti' ? 2.2 : q.kind === 'spark' ? 5 : 0
      q.v[2] -= g * dt
      if (q.kind === 'confetti') { q.v[0] *= .985; q.v[1] *= .985; q.v[2] = Math.max(q.v[2], -1.3) }
      if (q.kind === 'puff' || q.kind === 'star') q.v = mul(q.v, .9)
      q.p = add(q.p, mul(q.v, dt)); q.spin += dt * 7
    }
    parts = parts.filter(q => q.age < q.life)
  }
  function drawParts() {
    for (const q of parts) {
      const s = Pv(q.p), k = q.age / q.life, R = q.size * cam.s
      if (q.kind === 'puff') {
        ctx.fillStyle = 'rgba(255,255,255,' + .8 * (1 - k) + ')'; disc(ctx, s[0], s[1], R * (.1 + k * .22)); ctx.fill()
      } else if (q.kind === 'spark') {
        const e = Pv(sub(q.p, mul(q.v, .06)))
        line(s, e, tone(q.color, 1, 1 - k), Math.max(1.2, R * .04))
      } else if (q.kind === 'confetti') {
        ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(q.spin)
        ctx.fillStyle = tone(q.color, .9 + .2 * Math.cos(q.spin * 1.7), Math.min(1, (1 - k) * 3))
        ctx.fillRect(-R * .07, -R * .035 * Math.abs(Math.cos(q.spin * 1.3)) - .5, R * .14, R * .07 * Math.abs(Math.cos(q.spin * 1.3)) + 1)
        ctx.restore()
      } else if (q.kind === 'star') {
        star(ctx, s[0], s[1], R * .16 * (1 - k * .6), q.spin, tone(q.color, 1, 1 - k))
      }
    }
  }
  function star(g, x, y, r, rot, style) {
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = rot + i * PI / 4, l = i % 2 ? r * .32 : r
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    }
    g.closePath(); g.fillStyle = style; g.fill()
  }

  // ---------- people ----------
  function ik(s, h, a, b, bend) {
    let d = sub(h, s), l = len(d)
    const max = a + b - .02
    if (l > max) { h = add(s, mul(d, max / l)); d = sub(h, s); l = max }
    l = Math.max(.05, l)
    const u = mul(d, 1 / l), x = (a * a - b * b + l * l) / (2 * l), y = Math.sqrt(Math.max(0, a * a - x * x))
    const n = norm(sub(bend, mul(u, dot(bend, u))))
    return [add(add(s, mul(u, x)), mul(n, y)), h]
  }
  function face(c, R, o, fx, fy) {
    const sx = fx * cs - fy * sn, toward = fx * V[0] + fy * V[1]
    ctx.save(); disc(ctx, c[0], c[1], R); ctx.clip()
    ctx.fillStyle = tone(o.cap); ctx.beginPath()
    ctx.ellipse(c[0] - sx * R * .2, c[1] - R * .62, R * 1.3, R * .78, 0, 0, TAU); ctx.fill()
    if (o.name === 'nurse') { // a patterned cap
      ctx.fillStyle = 'rgba(255,255,255,.55)'
      for (const [dx, dy] of [[-.5, -.55], [.1, -.75], [.55, -.45], [-.1, -.35]]) { disc(ctx, c[0] + dx * R, c[1] + dy * R, R * .09); ctx.fill() }
    }
    if (toward > -.2) {
      const px = c[0] + sx * R * .55, py = c[1] + R * .1, ex = (-fy * cs - fx * sn) * R * .27
      ctx.fillStyle = tone(o.mask); ctx.beginPath(); ctx.ellipse(px, py + R * .46, R * .7, R * .42, 0, 0, TAU); ctx.fill()
      ctx.strokeStyle = tone(o.mask, .8); ctx.lineWidth = Math.max(.6, R * .05)
      for (const k of [.36, .5]) { ctx.beginPath(); ctx.moveTo(px - R * .5, py + R * k); ctx.lineTo(px + R * .5, py + R * k); ctx.stroke() }
      ctx.fillStyle = '#1f2d33'
      for (const s of [-1, 1]) { disc(ctx, px + ex * s, py - R * .04, Math.max(.8, R * .075)); ctx.fill() }
    }
    ctx.restore()
  }
  function drawTool(hand, t) {
    const tip = t.tip
    switch (t.kind) {
      case 'scalpel':
        rod(hand, mixP(hand, tip, .7), .04, '#c4cdd1', { bias: .02 })
        rod(mixP(hand, tip, .7), tip, .055, '#f2f6f7', { bias: .02, cap: 'butt' })
        break
      case 'needle':
        rod(hand, tip, t.fine ? .025 : .04, '#7d8a90', { bias: .02 })
        put([tip[0] - .1, tip[1] - .1, tip[2] - .05], [tip[0] + .1, tip[1] + .1, tip[2] + .1], () => {
          const s = Pv(tip), r = (t.fine ? .05 : .09) * cam.s
          ctx.beginPath(); ctx.arc(s[0], s[1] - r * .2, r, PI * .1, PI * .95)
          ctx.strokeStyle = '#e8eef0'; ctx.lineWidth = Math.max(1, r * .22); ctx.lineCap = 'round'; ctx.stroke()
        }, .03)
        break
      case 'forceps': {
        const d = sub(tip, hand), side = norm([-d[1], d[0], 0])
        rod(hand, add(tip, mul(side, .03)), .022, '#c4cdd1', { bias: .02 })
        rod(hand, add(tip, mul(side, -.03)), .022, '#aab5b9', { bias: .02 })
        break
      }
      case 'scissors': {
        const d = sub(tip, hand), side = norm([-d[1], d[0], 0]), o = (t.open || 0) * .1
        rod(hand, mixP(hand, tip, .55), .035, '#c4cdd1', { bias: .02 })
        rod(mixP(hand, tip, .55), add(tip, mul(side, o)), .022, '#e8eef0', { bias: .02 })
        rod(mixP(hand, tip, .55), add(tip, mul(side, -o)), .022, '#e8eef0', { bias: .02 })
        break
      }
      case 'stapler':
        rod(hand, tip, .08, '#e4eaec', { bias: .02 })
        rod(mixP(hand, tip, .75), tip, .1, '#3d4a50', { bias: .02, cap: 'butt' })
        break
      case 'grasper': case 'clipper': case 'scope': {
        rod(hand, tip, .035, t.kind === 'scope' ? '#cfd6d9' : '#2f3a40', { bias: .02 })
        if (t.kind === 'scope') {
          rod(add(hand, [0, 0, -.05]), add(hand, [0, 0, .16]), .09, '#3d4a50', { bias: .03 })
          tube([add(hand, [0, 0, .12]), add(hand, [.3, -.2, .5]), add(hand, [.6, -.5, .2])], .03, '#f6b72a', { bias: .01 })
        } else ball(hand, .07, '#f6b72a', { bias: .03 })
        break
      }
    }
  }
  // Someone standing between the camera and the operating site fades so the site stays visible.
  function ghosted(o) {
    if (phase !== 'act' || !act) return 1
    const c = Pv(site.p), b = P(o.x, o.y, 0), h = P(o.x, o.y, 4.4), r = .75 * cam.s
    const inside = c[0] > Math.min(b[0], h[0]) - r && c[0] < Math.max(b[0], h[0]) + r && c[1] > h[1] - r && c[1] < b[1] + r
    const nearer = o.x * V[0] + o.y * V[1] > site.p[0] * V[0] + site.p[1] * V[1] + .3
    return inside && nearer ? .3 : 1
  }
  function person(o) {
    const fx = Math.cos(o.face), fy = Math.sin(o.face), px = -fy, py = fx
    const alpha = ghosted(o)
    const bob = o.bob + Math.sin(now / 900 + o.phase) * .015, lean = o.lean
    shadow(o.x, o.y, .78, .78, .22)
    const cx = o.x + fx * lean * .28, cy = o.y + fy * lean * .28
    // the body sorts at shoulder height so arms in front of it draw over it
    const body = group(() => {
      for (const s of [-1, 1]) {
        const sw = Math.sin(o.step) * s * .3
        const lx = o.x + px * s * .2 + fx * sw, ly = o.y + py * s * .2 + fy * sw
        cyl(lx, ly, 0, .2, .2, '#a9cde3', { n: 8 })
        cyl(lx, ly, .2, .17, 1.75 + bob, o.pants, { n: 8 })
      }
      cyl(o.x, o.y, 1.85 + bob, .5, 1.5, o.gown)
      ball([cx, cy, 3.35 + bob - lean * .08], .5, o.gown)
      const head = [cx + fx * lean * .26, cy + fy * lean * .26, 4.1 + bob - lean * .22]
      ball(head, .33, o.skin, { paint: (c, R) => face(c, R, o, fx, fy) })
    }, sp * 1.2, true, alpha)
    const toward = fx * V[0] + fy * V[1] > -.1
    for (const [side, key] of [[1, 'lh'], [-1, 'rh']]) {
      const arm = group(() => {
      const sh = [cx + px * side * .44, cy + py * side * .44, 3.42 + bob - lean * .08]
      const rest = o.name === 'surgeon' || o.name === 'assistant'
        ? [cx + fx * .5 + px * side * .2, cy + fy * .5 + py * side * .2, 3.5 + bob]
        : [cx + fx * .36 + px * side * .4, cy + fy * .36 + py * side * .4, 2.5 + bob]
      const want = o[key] ? mixP(rest, o[key].p, clamp(o[key].w)) : rest
      const [el, hand] = ik(sh, want, 1.02, 1.02, [px * side * .6, py * side * .6, -1])
      rod(sh, el, .15, o.gown, { dark: .72 })
      rod(el, hand, .13, o.gown, { dark: .72 })
      ball(hand, .12, o.glove)
      const tool = o[key + 'Tool']
      if (tool && o[key].w > .6) drawTool(hand, tool)
      }, 0, true, alpha)
      if (toward) arm.over = body; else body.over = arm
    }
  }

  // ---------- the patient and the table ----------
  const breath = () => Math.sin(now / 1000 * TAU / 3.6) * .5 + .5
  function patient() {
    const p = S.patient, br = breath()
    shadow(8.2, 8, 5.2, 1.9, .26)
    box(7.25, 7.35, 0, 2.3, 1.3, .22, '#5d6b70')
    box(7.85, 7.65, .22, 1.1, .7, 1.35, '#aeb9bd')
    box(4.0, 6.85, 1.57, 8.4, 2.3, .26, '#c9d2d5')
    box(4.05, 6.9, 1.83, 1.4, 2.2, .22, '#33454b')
    box(4.12, 7.32, 2.05, 1.2, 1.36, .2, '#f4f7f8')
    box(5.3, 6.62, 1.5, 7.3, 2.76, .92, '#3a948b', {
      lid: (pts, z) => mapTo([5.3, 6.62, z], [.01, 0, 0], [0, .01, 0], g => {
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 3
        for (const y of [40, 236]) { g.beginPath(); g.moveTo(10, y); g.lineTo(720, y); g.stroke() }
        g.strokeStyle = 'rgba(0,40,40,.12)'
        for (const x of [380, 560]) { g.beginPath(); g.moveTo(x, 20); g.quadraticCurveTo(x + 30, 138, x - 10, 256); g.stroke() }
      }),
    })
    const sit = inOut(p.sit), ang = sit * 1.25
    const T = hump(5.25, 7.15, 8, 2.42, .98, .44 + br * .035, '#4aa79c', { ang, pivot: 7.15, end: '#3f9a8f' })
    hump(7.15, 9.2, 8, 2.42, .95, .4, '#469f95', { end: '#3f9a8f' })
    hump(11.25, 12.45, 8, 2.42, .8, .4, '#4aa79c')
    // head on the pillow, or lifted when sitting up
    const headP = T(4.72, 8, 2.76 + sit * .1)
    const lying = sit < .5
    ball(headP, .5, '#e3ad8a', {
      paint: (c, R) => {
        ctx.save(); disc(ctx, c[0], c[1], R); ctx.clip()
        if (site !== SITES.head || !lying) {
          ctx.fillStyle = '#7fb3dc'
          const crown = lying ? [-cs, -sn * sp] : [0, -1]
          ctx.beginPath(); ctx.ellipse(c[0] + crown[0] * R * .75, c[1] + crown[1] * R * .75, R * 1.05, R * .85, Math.atan2(crown[1], crown[0]), 0, TAU); ctx.fill()
        }
        if (lying) {
          const fcx = c[0] + (sn * 0) * R, fcy = c[1] - R * .55
          ctx.strokeStyle = '#7a4a34'; ctx.lineWidth = Math.max(.8, R * .06)
          for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(fcx + s * R * .3 * cs + R * .12, fcy + s * R * .3 * sn * sp, R * .1, .2, PI - .2); ctx.stroke() }
          if (site !== SITES.head) {
            ctx.fillStyle = 'rgba(140,214,190,.75)'; ctx.beginPath(); ctx.ellipse(fcx + R * .45, fcy + R * .35, R * .32, R * .26, .5, 0, TAU); ctx.fill()
          }
        } else {
          const fcx = c[0] + R * .25, fcy = c[1] + R * .05
          ctx.fillStyle = '#2a2a2a'
          for (const s of [-1, 1]) { disc(ctx, fcx + s * R * .25, fcy - R * .1, R * .07); ctx.fill() }
          ctx.strokeStyle = '#7a3a2a'; ctx.lineWidth = Math.max(.8, R * .07)
          ctx.beginPath(); ctx.arc(fcx, fcy + R * .12, R * .2, .3, PI - .3); ctx.stroke()
        }
        ctx.restore()
      },
    })
    // the near arm on its arm board, or waving
    box(6.62, 9.15, 1.9, .76, 2.05, .1, '#c5ced2')
    box(6.66, 9.2, 2.0, .68, 1.95, .08, '#33454b')
    if (p.sit < .05) {
      rod([6.98, 9.45, 2.27], [7.04, 10.85, 2.25], .19, '#e3ad8a')
      ball([7.06, 11.08, 2.24], .18, '#e3ad8a')
    } else {
      const sh = T(5.55, 8.85, 2.65), wv = Math.sin(now / 140) * .35 * p.wave
      const hand = add(sh, [.55 + .2 * p.wave, .5, 1.05 * p.wave + .2])
      rod(sh, add(hand, [0, wv, 0]), .19, '#4aa79c')
      ball(add(hand, [0, wv, .05]), .2, '#e3ad8a')
    }
    // the operating site
    if (lying) {
      decal(at(0, 0, .005), site.u, .01 * site.s, .9, g => woundArt(g), .05)
      for (const port of S.ports) {
        if (port.s > .01) cyl(port.p[0], port.p[1], port.p[2], .1 * Math.max(.7, site.s), .42 * port.s, '#3d4a50', { n: 10, top: '#3d68d8' })
      }
    }
    if (S.flyer) {
      const f = S.flyer
      put(sub(f.p, [.3, .3, .05]), add(f.p, [.3, .3, .05]), () => mapTo(f.p, [Math.cos(f.spin) * .01 * site.s * 1.4, Math.sin(f.spin) * .01 * site.s * 1.4, 0], [-Math.sin(f.spin) * .01 * site.s * 1.4, Math.cos(f.spin) * .01 * site.s * 1.4, 0], g => plaster(g, 1)), .1)
    }
    if (S.thread) tube(S.thread, .012, '#2a56c6', { bias: .04 })
  }
  function plaster(g, sq) {
    g.save(); g.rotate(-.12); g.scale(1, sq)
    g.fillStyle = '#e6c098'; rr(g, -42, -17, 84, 34, 14); g.fill()
    g.strokeStyle = 'rgba(120,80,40,.35)'; g.lineWidth = 1.5; g.stroke()
    g.fillStyle = '#fbf2e6'; rr(g, -15, -11, 30, 22, 5); g.fill()
    g.fillStyle = 'rgba(120,80,40,.3)'
    for (const x of [-32, -24, 24, 32]) for (const y of [-6, 6]) { disc(g, x, y, 1.4); g.fill() }
    g.restore()
  }
  function woundArt(g) {
    const w = S.wound, L = w.len || 70
    g.lineCap = 'round'; g.lineJoin = 'round'
    if (site.window) {
      g.fillStyle = '#e8b393'; rr(g, -L - 28, -34, 2 * L + 56, 68, 20); g.fill()
      g.fillStyle = 'rgba(176,96,48,.3)'; g.fill()
      g.strokeStyle = 'rgba(0,50,45,.25)'; g.lineWidth = 2; g.stroke()
    }
    if (w.marker > 0) {
      g.strokeStyle = 'rgba(112,64,200,' + .9 * w.marker + ')'; g.lineWidth = 3
      g.setLineDash([8, 7]); g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.setLineDash([])
      for (const u of [-L * .5, 0, L * .5]) { g.beginPath(); g.moveTo(u, -8); g.lineTo(u, 8); g.stroke() }
    }
    if (w.scar > 0) {
      g.strokeStyle = 'rgba(214,140,140,' + w.scar * .9 + ')'; g.lineWidth = w.fine ? 2 : 3.5
      g.beginPath(); g.moveTo(-L * .9, 0); g.lineTo(L * .9, 0); g.stroke()
    }
    if (w.cut > 0 && w.open < .02) {
      const end = -L + 2 * L * w.cut, a = 1 - w.scar
      g.strokeStyle = 'rgba(150,30,48,' + a + ')'; g.lineWidth = w.fine ? 2 : 4.5
      g.beginPath(); g.moveTo(-L, 0)
      if (w.jag) for (let u = -L + 8; u <= end; u += 8) g.lineTo(u, (u / 8 & 1 ? 3.5 : -3.5))
      g.lineTo(end, 0); g.stroke()
      if (w.glow >= 0 && w.glow < 1) {
        const gr = g.createRadialGradient(end, 0, 0, end, 0, 26)
        gr.addColorStop(0, 'rgba(255,240,200,.95)'); gr.addColorStop(1, 'rgba(255,190,120,0)')
        g.fillStyle = gr; disc(g, end, 0, 26); g.fill()
      }
    }
    if (w.open > .02) {
      const lens = k => {
        g.beginPath()
        for (let i = 0; i <= 24; i++) { const u = -L + 2 * L * i / 24; g.lineTo(u, -Math.sin(PI * i / 24) * 26 * w.open * k) }
        for (let i = 24; i >= 0; i--) { const u = -L + 2 * L * i / 24; g.lineTo(u, Math.sin(PI * i / 24) * 26 * w.open * k) }
        g.closePath()
      }
      lens(1); const gr = g.createRadialGradient(0, 0, 2, 0, 0, L)
      gr.addColorStop(0, '#f08a7c'); gr.addColorStop(.6, '#cf4b55'); gr.addColorStop(1, '#9b2335')
      g.fillStyle = gr; g.fill(); g.strokeStyle = '#7d1f2c'; g.lineWidth = 2.5; g.stroke()
      lens(.55); g.fillStyle = 'rgba(110,20,40,.55)'; g.fill()
      g.fillStyle = 'rgba(255,255,255,.55)'
      for (const [u, v] of [[-20, -6], [8, 5], [30, -3]]) { g.beginPath(); g.ellipse(u, v * w.open, 5, 1.8, .2, 0, TAU); g.fill() }
      if (w.inside > 0 && w.inside < 1) {
        g.strokeStyle = 'rgba(42,86,198,.9)'; g.lineWidth = 1.6
        const n = Math.floor(w.inside * 5)
        for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(-16 + i * 8, -4); g.lineTo(-12 + i * 8, 4); g.stroke() }
      }
      if (w.frame > 0) {
        g.strokeStyle = 'rgba(200,210,214,' + w.frame + ')'; g.lineWidth = 5
        g.beginPath(); g.ellipse(0, 0, L + 14, 26 * w.open + 16, 0, 0, TAU); g.stroke()
        g.fillStyle = 'rgba(160,172,178,' + w.frame + ')'
        for (const s of [-1, 1]) { rr(g, -14, s * (26 * w.open + 10) - 4, 28, 8, 3); g.fill() }
      }
    }
    for (let i = 0; i < w.stitches; i++) {
      const u = STITCH_U[i]
      g.strokeStyle = '#1d3d8f'; g.lineWidth = 3
      g.beginPath(); g.moveTo(u - 4, -14); g.lineTo(u + 4, 14); g.stroke()
      g.fillStyle = '#1d3d8f'; disc(g, u - 5, -15, 3); g.fill()
      g.beginPath(); g.moveTo(u - 5, -15); g.lineTo(u - 12, -20); g.stroke()
    }
    for (let i = 0; i < w.staples; i++) {
      const u = -55 + i * 22
      g.strokeStyle = '#59666c'; g.lineWidth = 5.5; g.beginPath(); g.moveTo(u - 1, -13); g.lineTo(u - 1, 13); g.stroke()
      g.strokeStyle = '#e4eaec'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(u, -12); g.lineTo(u, 12); g.stroke()
    }
    if (w.gold > 0) {
      const end = -L + 2 * L * w.gold
      g.strokeStyle = 'rgba(246,183,42,' + (1 - w.scar * .4) + ')'; g.lineWidth = 4
      g.beginPath(); g.moveTo(-L, 0)
      for (let u = -L; u <= end; u += 4) g.lineTo(u, Math.sin(u * .45) * 5)
      g.stroke()
      if (w.gold < 1) {
        const gr = g.createRadialGradient(end, 0, 0, end, 0, 22)
        gr.addColorStop(0, 'rgba(255,248,214,1)'); gr.addColorStop(1, 'rgba(246,183,42,0)')
        g.fillStyle = gr; disc(g, end, 0, 22); g.fill()
      }
    }
    if (w.star > 0) star(g, 0, 0, 30 * w.star, now / 900, 'rgba(246,183,42,.95)')
    if (S.ports.length) {
      for (const port of S.ports) {
        if (port.plaster <= 0) continue
        const [u, v] = PORTS[S.ports.indexOf(port)]
        g.fillStyle = 'rgba(250,246,238,' + port.plaster + ')'; disc(g, u, v, 11); g.fill()
        g.strokeStyle = 'rgba(160,130,100,' + port.plaster * .5 + ')'; g.lineWidth = 1.2; g.stroke()
        g.fillStyle = 'rgba(232,170,150,' + port.plaster + ')'; disc(g, u, v, 4.5); g.fill()
      }
    }
    if (w.bandage) plaster(g, w.squash)
  }

  // ---------- equipment ----------
  function furniture() {
    // anaesthesia machine, monitor and gas cylinders
    shadow(1.6, 9.4, 1.4, 1.2, .2)
    box(.9, 8.6, 0, 1.4, 1.6, 2.75, '#e3e9eb', { face: (i, a, b, z0, z1, f) => { if (i === 1) drawers(a, b, z0, z1, f) } })
    box(.85, 8.55, 2.75, 1.5, 1.7, .12, '#c9d2d5')
    cyl(2.55, 8.85, 0, .16, 1.3, '#3c6fd1', { top: '#e9eef0' })
    cyl(2.55, 9.3, 0, .16, 1.3, '#e9eef0')
    rod([1.6, 9.25, 2.87], [1.7, 9.15, 3.2], .07, '#9aa8ad')
    box(.95, 9.02, 3.18, 1.5, .26, 1.1, '#3a464c', { r: -PI / 4, face: (i, a, b, z0, z1) => { if (i === 2) screen(a, b, z1, z0) } })
    const bag = .17 * (1 + .25 * breath())
    rod([2.3, 8.62, 2.7], [2.5, 8.45, 2.45], .03, '#8fc3e0')
    ball([2.55, 8.4, 2.25], bag, '#2c3a40')
    tube([[2.3, 9.6, 2.55], [3.2, 9.1, 2.15], [4.1, 8.5, 2.75], [4.6, 8.3, 3.08]], .07, '#8fc3e0', { rib: true, alpha: .95 })
    // IV pole and line
    box(4.33, 11.48, 0, .55, .55, .08, '#8d9a9f')
    cyl(4.6, 11.75, .08, .045, 4.9, '#b7c2c6', { n: 8 })
    rod([4.6, 11.75, 4.98], [4.6, 11.48, 4.98], .03, '#b7c2c6')
    box(4.46, 11.37, 4.05, .3, .14, .62, '#f3efc9', { shade: 1.05 })
    tube([[4.61, 11.43, 4.05], [5.1, 11.95, 2.7], [6.3, 11.6, 2.3], [6.98, 11.0, 2.3]], .018, '#d8eef4')
    // Mayo stand with instruments
    rod([13.25, 6.15, .2], [13.25, 6.15, 3.0], .05, '#b7c2c6')
    box(12.95, 5.85, 0, .6, .6, .18, '#8d9a9f')
    const shake = S.tray ? Math.sin(now / 18) * S.tray : 0
    box(11.4 + shake, 6.0, 3.0, 2.0, 1.3, .06, '#cfd8db', { lid: (pts, z) => mapTo([11.4 + shake, 6.0, z], [.01, 0, 0], [0, .01, 0], g => trayTop(g)) })
    // back table, cabinet, bins
    shadow(14.2, 1.8, 1.6, 1.2, .16)
    box(13.0, .95, 0, 2.4, 1.6, 2.2, '#5e86ad', { top: '#7aa2c6', lid: (pts, z) => mapTo([13.0, .95, z], [.01, 0, 0], [0, .01, 0], g => backTop(g)) })
    box(13.0, 0, 0, 2.8, .7, 4.1, '#e8edef', { face: (i, a, b, z0, z1, f) => { if (i === 2) cabinet(a, b, z0, z1, f) } })
    cyl(15.1, 6.5, 0, .34, .95, '#f6b72a', { top: '#d99a12' })
    box(14.85, 7.3, 0, .55, .45, .75, '#e0464f', { top: '#f2d84e' })
    // surgeon console for the robot
    shadow(8.6, 2.9, 1.4, .9, .16)
    box(7.6, 2.2, 0, 2.0, 1.2, 1.7, '#e8edef')
    box(7.5, 3.15, 1.7, 2.2, .45, .16, '#3a464c')
    box(7.85, 2.25, 1.7, 1.5, .75, 1.25, '#3a464c', { top: '#2c363b', face: (i, a, b, z0, z1, f) => { if (i === 2) consoleFace(a, b, z0, z1, f) } })
    box(7.85, 2.25, 2.95, 1.5, .75, .08, '#d99a12')
    // ceiling lamp
    lamp()
    // microscope on its stand (parked, or swung over the site)
    microscope()
    if (S.robot && S.robot.drop > 0) robot()
  }
  function drawers(a, b, z0, z1, f) {
    const d = norm([b[0] - a[0], b[1] - a[1], 0])
    mapTo([a[0], a[1], z1], mul(d, .01), [0, 0, -.01], g => {
      const wd = Math.hypot(b[0] - a[0], b[1] - a[1]) * 100
      g.strokeStyle = tone('#9aa8ad', f); g.lineWidth = 2
      for (const y of [120, 175, 230]) { g.beginPath(); g.moveTo(12, y); g.lineTo(wd - 12, y); g.stroke() }
      g.fillStyle = tone('#7d8a90', f)
      for (const y of [146, 201, 250]) { rr(g, wd / 2 - 16, y, 32, 6, 3); g.fill() }
      g.fillStyle = tone('#3a464c', f); rr(g, 14, 20, wd - 28, 70, 6); g.fill()
      g.fillStyle = '#46e08a'; g.font = '600 16px ' + FONT; g.fillText('O₂  2.0', 24, 48)
      g.fillStyle = '#4fd6f0'; g.fillText('SEVO 2%', 24, 74)
    })
  }
  function screen(a, b, zTop, zBottom) {
    const d = norm([b[0] - a[0], b[1] - a[1], 0])
    mapTo([a[0], a[1], zTop], mul(d, .005), [0, 0, -.005], g => {
      const m = S.monitor
      g.fillStyle = '#0d1b22'; rr(g, 12, 12, 276, 196, 8); g.fill()
      const hr = Math.round(72 + (clockOn ? (1 - clockLeft / clockTotal) ** 2 * 54 : 0) + (m.alarm ? 40 : 0))
      // ECG sweep
      g.save(); rr(g, 12, 12, 276, 196, 8); g.clip()
      g.strokeStyle = '#46e08a'; g.lineWidth = 2.2; g.beginPath()
      const tNow = now / 1000, sweep = (tNow / 3) % 1
      for (let i = 0; i <= 150; i++) {
        const x = i / 150, tau = tNow - ((sweep - x + 1) % 1) * 3
        const ph = (tau * hr / 60) % 1, y = 70 - ecg(ph) * 38
        const gap = (x - sweep + 1) % 1 < .04
        if (gap) { g.stroke(); g.beginPath(); continue }
        g.lineTo(20 + x * 190, y)
      }
      g.stroke()
      g.strokeStyle = '#4fd6f0'; g.lineWidth = 2; g.beginPath()
      for (let i = 0; i <= 150; i++) { const x = i / 150, tau = tNow - ((sweep - x + 1) % 1) * 3; g.lineTo(20 + x * 190, 128 - Math.max(0, Math.sin(((tau * hr / 60) % 1) * PI)) ** 2 * 18) }
      g.stroke()
      g.restore()
      g.font = '700 48px ' + FONT; g.fillStyle = '#46e08a'; g.textAlign = 'right'; g.fillText(hr, 280, 74)
      g.font = '600 14px ' + FONT; g.fillText('HR', 280, 30)
      g.fillStyle = '#4fd6f0'; g.font = '700 30px ' + FONT; g.fillText('98', 280, 136); g.font = '600 13px ' + FONT; g.fillText('SpO₂', 280, 100)
      g.textAlign = 'left'
      // footer: the case clock or the procedure
      g.fillStyle = '#16303a'; rr(g, 20, 158, 260, 40, 6); g.fill()
      if (m.label) {
        g.fillStyle = m.color; g.font = '700 22px ' + FONT; g.fillText(m.label, 32, 186)
      } else if (clockOn) {
        const k = clamp(clockLeft / clockTotal), low = clockLeft <= 7
        g.fillStyle = low ? '#ff6b6b' : '#f6b72a'; rr(g, 96, 172, 172 * k, 12, 6); g.fill()
        g.font = '700 22px ' + FONT; g.fillText('0:' + String(Math.ceil(clockLeft)).padStart(2, '0'), 30, 186)
      } else { g.fillStyle = '#7d8a90'; g.font = '700 18px ' + FONT; g.fillText(phase === 'idle' ? 'STANDBY' : 'NO TIMER', 32, 185) }
      if (m.alarm && Math.sin(now / 90) > -.2) {
        g.fillStyle = 'rgba(255,60,70,.5)'; rr(g, 12, 12, 276, 196, 8); g.fill()
        g.fillStyle = '#fff'; g.font = '800 30px ' + FONT; g.fillText('TIME UP', 36, 112)
      }
      if (m.referred) {
        g.fillStyle = 'rgba(15,27,34,.86)'; rr(g, 12, 12, 276, 196, 8); g.fill()
        g.fillStyle = '#f6b72a'; g.font = '800 28px ' + FONT; g.fillText('CASE', 36, 96); g.fillText('REFERRED', 36, 130)
      }
    })
  }
  function ecg(p) {
    const b = (c, w) => Math.exp(-(((p - c) / w) ** 2))
    return .1 * b(.12, .03) - .14 * b(.23, .01) + 1 * b(.25, .012) - .28 * b(.275, .012) + .22 * b(.5, .05)
  }
  function trayTop(g) {
    g.fillStyle = '#5e86ad'; rr(g, 6, 6, 188, 118, 6); g.fill()
    const tk = S.taken
    const tool = (x, y, l, c, w = 5) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke() }
    if (!tk.scalpel) { tool(18, 24, 50, '#d5dde0'); tool(64, 24, 14, '#f4f8f9', 6) }
    tool(18, 44, 58, '#aab5b9'); g.strokeStyle = '#aab5b9'; g.lineWidth = 3; g.beginPath(); g.arc(14, 44, 6, 0, TAU); g.stroke()
    tool(18, 64, 52, '#c4cdd1'); g.beginPath(); g.arc(14, 61, 5, 0, TAU); g.arc(14, 69, 5, 0, TAU); g.stroke()
    g.fillStyle = '#e4eaec'; rr(g, 100, 18, 40, 22, 6); g.fill(); g.fillStyle = '#3d4a50'; rr(g, 136, 22, 14, 14, 3); g.fill()
    if (!tk.bandage) { g.save(); g.translate(150, 90); plaster(g, 1); g.restore() }
    g.fillStyle = '#f6f8f8'; rr(g, 96, 58, 34, 26, 4); g.fill(); g.strokeStyle = '#d9e1e4'; g.lineWidth = 1; g.stroke()
    g.fillStyle = '#d99a12'; for (let i = 0; i < 4; i++) { rr(g, 22 + i * 12, 88, 6, 20, 2); g.fill() }
  }
  function backTop(g) {
    g.fillStyle = 'rgba(255,255,255,.18)'; rr(g, 10, 10, 220, 140, 8); g.fill()
    g.strokeStyle = '#d5dde0'; g.lineCap = 'round'
    for (let i = 0; i < 6; i++) { g.lineWidth = 4; g.beginPath(); g.moveTo(24 + i * 30, 26); g.lineTo(24 + i * 30, 80); g.stroke() }
    g.fillStyle = '#e8edef'; rr(g, 30, 96, 70, 40, 6); g.fill(); rr(g, 120, 96, 90, 40, 6); g.fill()
    g.fillStyle = '#3d68d8'; disc(g, 160, 116, 10); g.fill()
  }
  function cabinet(a, b, z0, z1, f) {
    const d = norm([b[0] - a[0], b[1] - a[1], 0])
    mapTo([a[0], a[1], z1], mul(d, .01), [0, 0, -.01], g => {
      g.fillStyle = tone('#c4d6dc', f); rr(g, 10, 12, 125, 300, 6); g.fill(); rr(g, 145, 12, 125, 300, 6); g.fill()
      g.fillStyle = tone('#9aa8ad', f)
      for (const y of [90, 170, 250]) { g.fillRect(14, y, 117, 4); g.fillRect(149, y, 117, 4) }
      const boxes = ['#3d68d8', '#e0464f', '#f6b72a', '#2f8f83', '#ffffff', '#7650d8']
      for (let s = 0; s < 3; s++) for (let i = 0; i < 6; i++) {
        g.fillStyle = tone(boxes[(i + s * 2) % 6], f * .95); g.fillRect(18 + i * 41 + (i > 2 ? 18 : 0), 58 + s * 80, 30, 32)
      }
      g.fillStyle = tone('#ffffff', f, .25)
      g.beginPath(); g.moveTo(20, 300); g.lineTo(80, 20); g.lineTo(100, 20); g.lineTo(40, 300); g.fill()
      g.fillStyle = tone('#d5dde0', f); g.fillRect(10, 330, 260, 60)
      g.fillStyle = tone('#9aa8ad', f); rr(g, 120, 350, 40, 8, 4); g.fill()
    })
  }
  function consoleFace(a, b, z0, z1, f) {
    const d = norm([b[0] - a[0], b[1] - a[1], 0])
    mapTo([a[0], a[1], z1], mul(d, .01), [0, 0, -.01], g => {
      g.fillStyle = '#10181c'; rr(g, 20, 12, 110, 46, 14); g.fill()
      g.fillStyle = S.robot ? '#f6b72a' : '#2a3a40'
      disc(g, 52, 35, 12); g.fill(); disc(g, 98, 35, 12); g.fill()
      g.fillStyle = tone('#7d8a90', f); g.font = '700 14px ' + FONT; g.fillText('CONSOLE', 44, 100)
    })
  }
  function lamp() {
    const k = 1 - Math.exp(-dt * 3.5)
    for (let i = 0; i < 3; i++) lampAim[i] += (S.lamp[i] - lampAim[i]) * k
    const off = site.lamp || [.75, .75]
    for (let i = 0; i < 2; i++) lampOff[i] += (off[i] - lampOff[i]) * k
    lampPower += (S.lampOn - lampPower) * (1 - Math.exp(-dt * 8))
    const head = add(lampAim, [lampOff[0], lampOff[1], 2.5]), mount = [7.8, 6.6, 9.5], j = [7.8, 6.6, 7.0]
    rod(mount, j, .09, '#b7c2c6', { bias: 1 })
    ball(j, .17, '#9aa8ad', { bias: 1 })
    const top = add(head, [0, 0, .5])
    rod(j, top, .1, '#c9d2d5', { bias: 1 })
    cyl(head[0], head[1], head[2], .92, .3, '#eef2f3', {
      bias: 1, lid: (x, y, z, r) => mapTo([x, y, z], [.01, 0, 0], [0, .01, 0], g => {
        g.strokeStyle = 'rgba(120,135,140,.5)'; g.lineWidth = 3; disc(g, 0, 0, 62); g.stroke(); disc(g, 0, 0, 34); g.stroke()
        g.fillStyle = '#d99a12'; disc(g, 0, 0, 12); g.fill()
      }),
    })
    ball(top, .16, '#c9d2d5', { bias: 1 })
  }
  function lampLight() {
    if (lampPower < .02) return
    const head = add(lampAim, [lampOff[0], lampOff[1], 2.5]), target = lampAim
    // the beam is the convex hull of the lamp rim and the pool of light on the patient
    const pts = []
    for (let i = 0; i < 20; i++) {
      const a = TAU * i / 20
      pts.push(P(head[0] + Math.cos(a) * .9, head[1] + Math.sin(a) * .9, head[2]))
      pts.push(P(target[0] + Math.cos(a) * 1.05, target[1] + Math.sin(a) * 1.05, target[2]))
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'
    const hs = Pv(head), ts = Pv(target)
    const g = ctx.createLinearGradient(hs[0], hs[1], ts[0], ts[1])
    g.addColorStop(0, 'rgba(255,248,225,' + .1 * lampPower + ')'); g.addColorStop(1, 'rgba(255,248,225,' + .02 * lampPower + ')')
    path(convex(pts)); ctx.fillStyle = g; ctx.fill()
    mapTo(target, [1.25, 0, 0], [0, 1.25, 0], q => {
      const gr = q.createRadialGradient(0, 0, 0, 0, 0, 1)
      gr.addColorStop(0, 'rgba(255,246,214,' + .2 * lampPower + ')'); gr.addColorStop(1, 'rgba(255,246,214,0)')
      q.fillStyle = gr; disc(q, 0, 0, 1); q.fill()
    })
    ctx.restore()
  }
  function convex(pts) {
    const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    const lo = [], hi = []
    for (const q of p) { while (lo.length > 1 && cross(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q) }
    for (const q of p.reverse()) { while (hi.length > 1 && cross(hi.at(-2), hi.at(-1), q) <= 0) hi.pop(); hi.push(q) }
    return lo.slice(0, -1).concat(hi.slice(0, -1))
  }
  function microscope() {
    const base = site.scope, k = S.scope
    const col = [base[0], base[1]], top = [col[0], col[1], 6.1]
    shadow(col[0], col[1], .9, .9, .2)
    box(col[0] - .55, col[1] - .55, 0, 1.1, 1.1, .3, '#dfe5e7')
    cyl(col[0], col[1], .3, .16, 5.8, '#e8edef', { n: 10 })
    // parked: pointing away from the table; deployed: over the site
    const parked = Math.atan2(col[1] - 8, col[0] - 8) + .4
    const want = Math.atan2(site.p[1] - col[1], site.p[0] - col[0])
    let da = want - parked; da = Math.atan2(Math.sin(da), Math.cos(da))
    const a = parked + da * k, reach = mix(1.6, Math.hypot(site.p[0] - col[0], site.p[1] - col[1]), k)
    const end = [col[0] + Math.cos(a) * reach, col[1] + Math.sin(a) * reach, 6.1]
    ball(top, .2, '#9aa8ad')
    rod(top, end, .12, '#e8edef')
    ball(end, .17, '#d99a12')
    const optic = add(end, [0, 0, -1.2 + .2 * (1 - k)])
    rod(end, add(optic, [0, 0, .35]), .07, '#c9d2d5')
    box(optic[0] - .35, optic[1] - .25, optic[2] - .1, .7, .5, .55, '#e8edef', { r: a })
    cyl(optic[0], optic[1], optic[2] - .4, .14, .32, '#3a464c', { n: 10 })
    const eye = [optic[0] - Math.cos(a) * .3, optic[1] - Math.sin(a) * .3, optic[2] + .25]
    rod(eye, add(eye, [-Math.cos(a) * .35, -Math.sin(a) * .35, .1]), .06, '#3a464c')
  }
  function robot() {
    const R = S.robot, hz = mix(12, 6.0, R.drop), hub = [site.p[0], site.p[1], hz]
    rod([hub[0], hub[1], 16], add(hub, [0, 0, .3]), .3, '#e8edef')
    box(hub[0] - .75, hub[1] - .75, hz - .25, 1.5, 1.5, .55, '#f2f5f6', { r: PI / 4, top: '#ffffff', lid: (pts, z) => mapTo([hub[0], hub[1], z], [.01, 0, 0], [0, .01, 0], g => { g.strokeStyle = '#d99a12'; g.lineWidth = 8; disc(g, 0, 0, 40); g.stroke() }) })
    for (let k = 0; k < 4; k++) {
      const u = R.unfold[k], ang = PI / 4 + k * PI / 2, d = [Math.cos(ang), Math.sin(ang), 0]
      const S0 = add(hub, add(mul(d, .62), [0, 0, -.25]))
      const tip = at(Math.cos(ang) * 46, Math.sin(ang) * 30, .04)
      const wDeployed = add(tip, add(mul(d, .3 * site.s + .2), [0, 0, 1.3]))
      const eDeployed = add(S0, add(mul(d, 1.35), [0, 0, -.35]))
      const wFolded = add(S0, add(mul(d, .25), [0, 0, .35])), eFolded = add(S0, add(mul(d, .55), [0, 0, .1]))
      const E = mixP(eFolded, eDeployed, u), Wr = mixP(wFolded, wDeployed, u), T = mixP(add(wFolded, [0, 0, -.4]), tip, u)
      group(() => {
        ball(S0, .19, '#d99a12')
        rod(S0, E, .17, '#f2f5f6')
        ball(E, .17, '#d99a12')
        rod(E, Wr, .13, '#f2f5f6')
        ball(Wr, .12, '#d99a12')
        rod(Wr, T, .045, '#2f3a40')
      })
      R['tip' + k] = T
    }
  }

  // ---------- walls and floor ----------
  const WALLS = [
    { n: [1, 0], o: [0, 16], d: [0, -1], art: leftWall },
    { n: [0, 1], o: [0, 0], d: [1, 0], art: backWall },
    { n: [-1, 0], o: [16, 0], d: [0, 1], art: rightWall },
    { n: [0, -1], o: [16, 16], d: [-1, 0], art: frontWall },
  ]
  const WALL_H = 5.4
  function wallSlab(w, h) {
    const out = [-w.n[0] * .3, -w.n[1] * .3]
    const a = [w.o[0] - w.d[0] * .3, w.o[1] - w.d[1] * .3], b = [w.o[0] + w.d[0] * 16.3, w.o[1] + w.d[1] * 16.3]
    return [ccw([a, b, [b[0] + out[0], b[1] + out[1]], [a[0] + out[0], a[1] + out[1]]]), h]
  }
  function drawWalls() {
    for (const w of WALLS) {
      if (!faces([w.n[0], w.n[1], 0])) continue
      const [pts] = wallSlab(w, WALL_H)
      drawPrism(pts, 0, WALL_H, '#e1e7e9', { flat: true, top: '#cfd8db' })
      const f = lit([w.n[0], w.n[1], 0])
      mapTo([w.o[0] + w.n[0] * .005, w.o[1] + w.n[1] * .005, WALL_H], [w.d[0] * .01, w.d[1] * .01, 0], [0, 0, -.01], g => {
        const T = (c, a = 1) => tone(c, f, a)
        g.fillStyle = T('#d2dcdf'); g.fillRect(0, 430, 1600, 110)
        g.fillStyle = T('#b9c5c9'); g.fillRect(0, 424, 1600, 8)
        g.fillStyle = T('#c6d0d3'); g.fillRect(0, 528, 1600, 12)
        w.art(g, T)
      })
    }
  }
  function wallStubs() {
    for (const w of WALLS) {
      if (faces([w.n[0], w.n[1], 0])) continue
      const [pts] = wallSlab(w, .6)
      prism(pts, 0, .6, '#d4dcdf', { flat: true, top: '#c3cdd0' })
    }
  }
  function drawFloor() {
    drawPrism([[0, 0], [16, 0], [16, 16], [0, 16]], -.5, 0, '#c4ced2', { flat: true, top: '#e8edef' })
    ctx.fillStyle = tone('#dce3e6')
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      if ((i + j) & 1) continue
      path([P(i, j, 0), P(i + 1, j, 0), P(i + 1, j + 1, 0), P(i, j + 1, 0)]); ctx.fill()
    }
    mapTo([0, 0, .002], [.01, 0, 0], [0, .01, 0], g => {
      g.strokeStyle = 'rgba(47,143,131,.45)'; g.lineWidth = 5; g.setLineDash([26, 14])
      rr(g, 310, 380, 1080, 820, 30); g.stroke(); g.setLineDash([])
      g.fillStyle = 'rgba(47,143,131,.06)'; g.fill()
    })
  }
  function leftWall(g, T) {
    // double doors
    const dx = 230
    g.fillStyle = T('#aab5b9'); g.fillRect(dx - 10, 160, 380, 380)
    for (const k of [0, 1]) {
      const x = dx + k * 182
      g.fillStyle = T('#e9eef0'); g.fillRect(x, 172, 176, 368)
      g.fillStyle = T('#b9c5c9'); g.fillRect(x, 470, 176, 70)
      g.fillStyle = T('#2b3f4b'); disc(g, x + 88, 260, 36); g.fill()
      g.fillStyle = T('#ffffff', .18); g.beginPath(); g.arc(x + 88, 260, 30, PI * 1.1, PI * 1.6); g.lineTo(x + 88, 260); g.fill()
      g.strokeStyle = T('#9aa8ad'); g.lineWidth = 6; disc(g, x + 88, 260, 38); g.stroke()
      g.fillStyle = T('#c9d2d5'); g.fillRect(x + (k ? 14 : 132), 320, 30, 60)
    }
    // sign above
    g.fillStyle = T('#2c3a40'); rr(g, dx + 60, 80, 250, 60, 10); g.fill()
    const on = phase !== 'idle'
    g.fillStyle = on ? '#ff4d5a' : T('#5a2228'); rr(g, dx + 196, 92, 100, 36, 8); g.fill()
    if (on) { g.shadowColor = '#ff4d5a'; g.shadowBlur = 18; g.fill(); g.shadowBlur = 0 }
    g.fillStyle = on ? '#fff' : T('#a7868a'); g.font = '800 20px ' + FONT; g.fillText('IN USE', dx + 210, 117)
    g.fillStyle = T('#e9eef0'); g.font = '700 22px ' + FONT; g.fillText('THEATRE 3', dx + 72, 118)
    // clock
    clockFace(g, T, 750, 110, 44)
    // whiteboard: today's list
    const bx = 960, by = 100
    g.fillStyle = T('#aab5b9'); rr(g, bx, by, 540, 290, 8); g.fill()
    g.fillStyle = T('#fbfcfc'); rr(g, bx + 8, by + 8, 524, 258, 4); g.fill()
    g.fillStyle = T('#9aa8ad'); g.fillRect(bx + 20, by + 272, 500, 10)
    for (const [i, c] of ['#1f4fa8', '#e0464f', '#2f8f83'].entries()) { g.fillStyle = T(c); rr(g, bx + 40 + i * 50, by + 266, 38, 8, 3); g.fill() }
    g.fillStyle = T('#1f4fa8'); g.font = '800 24px ' + FONT; g.fillText("TODAY'S LIST", bx + 24, by + 42)
    g.font = '600 15px ' + FONT; g.fillStyle = T('#5a6f70'); g.fillText('Theatre 3', bx + 420, by + 40)
    rows.forEach((r, i) => {
      const y = by + 66 + i * 28
      if (r.state === 'now') { g.fillStyle = T('#fff3c4'); g.fillRect(bx + 16, y - 4, 508, 26) }
      g.fillStyle = T('#2c3a40'); g.font = '700 17px ' + FONT; g.fillText(String(i + 1), bx + 26, y + 15)
      g.font = '600 17px ' + FONT; g.fillText(r.topic, bx + 52, y + 15)
      if (r.name) {
        g.fillStyle = T(r.color); rr(g, bx + 330, y - 1, 180, 22, 11); g.fill()
        g.fillStyle = r.ink === '#ffffff' ? T('#ffffff') : T(r.ink); g.font = '700 14px ' + FONT; g.fillText(r.name, bx + 344, y + 15)
      } else if (r.state === 'miss') {
        g.strokeStyle = T('#9aa8ad'); g.lineWidth = 2; g.setLineDash([6, 5]); rr(g, bx + 330, y - 1, 180, 22, 11); g.stroke(); g.setLineDash([])
        g.fillStyle = T('#7d8a90'); g.font = '600 14px ' + FONT; g.fillText(r.miss || 'Referred', bx + 344, y + 15)
      } else if (r.state === 'now') {
        g.fillStyle = T('#d99a12'); g.font = '800 15px ' + FONT; g.fillText('IN THEATRE ▸', bx + 344, y + 15)
      }
    })
  }
  function clockFace(g, T, x, y, r) {
    g.fillStyle = T('#ffffff'); disc(g, x, y, r); g.fill()
    g.strokeStyle = T('#3a464c'); g.lineWidth = 6; g.stroke()
    g.lineWidth = 2
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .78, y + Math.sin(a) * r * .78); g.lineTo(x + Math.cos(a) * r * .9, y + Math.sin(a) * r * .9); g.stroke() }
    const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12 + m / 60
    const hand = (a, l, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke() }
    hand(h / 12 * TAU, r * .5, 4, T('#2c3a40')); hand(m / 60 * TAU, r * .75, 3, T('#2c3a40')); hand(d.getSeconds() / 60 * TAU, r * .8, 1.5, '#e0464f')
  }
  function backWall(g, T) {
    // lightbox with today's film
    g.fillStyle = T('#e9eef0'); rr(g, 90, 110, 250, 200, 8); g.fill()
    g.strokeStyle = T('#aab5b9'); g.lineWidth = 3; g.stroke()
    g.fillStyle = '#e8f3fb'; g.fillRect(100, 120, 230, 180)
    g.save(); g.translate(110, 128); g.fillStyle = '#152430'; g.fillRect(0, 0, 210, 164); xray(g, film); g.restore()
    g.fillStyle = T('#aab5b9'); rr(g, 190, 100, 50, 12, 3); g.fill()
    // observation gallery
    const gx = 460, gy = 50, gw = 620, gh = 215
    g.fillStyle = T('#55646a'); rr(g, gx - 14, gy - 14, gw + 28, gh + 34, 10); g.fill()
    const glass = g.createLinearGradient(0, gy, 0, gy + gh)
    glass.addColorStop(0, T('#2b3f4b')); glass.addColorStop(1, T('#45606e'))
    g.fillStyle = glass; g.fillRect(gx, gy, gw, gh)
    g.fillStyle = T('#22323b'); g.fillRect(gx, gy + gh - 50, gw, 50)
    const people = ['#d9a37e', '#8d5a3c', '#f0c7a2', '#b97a56', '#e3b08c', '#6b4430']
    const coats = ['#f3f6f7', '#78acd8', '#f3f6f7', '#2f8a86', '#f3f6f7', '#e07a8a']
    for (let i = 0; i < 6; i++) {
      const x = gx + 60 + i * 100, ph = i * 1.7
      const hop = S.cheer * Math.abs(Math.sin(now / 160 + ph)) * 18 + Math.sin(now / 1300 + ph) * 1.5
      const y = gy + 150 - hop
      g.fillStyle = T(coats[i]); rr(g, x - 32, y + 18, 64, 70, 22); g.fill()
      if (S.cheer > 0) {
        g.strokeStyle = T(coats[i]); g.lineWidth = 12; g.lineCap = 'round'
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 24, y + 30); g.lineTo(x + s * (30 + 6 * Math.sin(now / 120 + ph)), y - 26 * S.cheer); g.stroke() }
      }
      g.fillStyle = T(people[i]); disc(g, x, y, 21); g.fill()
      g.fillStyle = T('#1f2d33'); for (const s of [-1, 1]) { disc(g, x + s * 7, y - 2, 2.4); g.fill() }
      if (S.cheer > 0) { g.strokeStyle = T('#1f2d33'); g.lineWidth = 2; g.beginPath(); g.arc(x, y + 5, 7, .2, PI - .2); g.stroke() }
    }
    g.fillStyle = T('#ffffff', .1)
    g.beginPath(); g.moveTo(gx + 40, gy + gh); g.lineTo(gx + 150, gy); g.lineTo(gx + 200, gy); g.lineTo(gx + 90, gy + gh); g.fill()
    g.beginPath(); g.moveTo(gx + 330, gy + gh); g.lineTo(gx + 440, gy); g.lineTo(gx + 460, gy); g.lineTo(gx + 350, gy + gh); g.fill()
    g.fillStyle = T('#aab5b9'); g.fillRect(gx - 20, gy + gh + 12, gw + 40, 12)
    g.fillStyle = T('#7d8a90'); g.font = '700 18px ' + FONT; g.fillText('OBSERVATION', gx + gw / 2 - 64, gy - 26)
  }
  function rightWall(g, T) {
    g.fillStyle = T('#ffffff'); rr(g, 300, 90, 220, 290, 10); g.fill()
    g.fillStyle = T('#2f8f83'); g.font = '800 26px ' + FONT; g.fillText('WASH', 330, 140); g.fillText('HANDS', 330, 172)
    g.strokeStyle = T('#2f8f83'); g.lineWidth = 6
    for (let i = 0; i < 3; i++) { disc(g, 380 + i * 34, 260, 18); g.stroke() }
    const gas = [['#ffffff', 'O₂'], ['#1f2d33', 'AIR'], ['#f6b72a', 'VAC']]
    gas.forEach(([c, t], i) => { g.fillStyle = T('#e9eef0'); rr(g, 800 + i * 90, 240, 70, 90, 8); g.fill(); g.fillStyle = T(c); disc(g, 835 + i * 90, 280, 18); g.fill(); g.fillStyle = T('#5a6f70'); g.font = '700 14px ' + FONT; g.fillText(t, 818 + i * 90, 320) })
  }
  function frontWall(g, T) {
    g.fillStyle = T('#fff3c4'); rr(g, 520, 90, 320, 240, 10); g.fill()
    g.fillStyle = T('#2c3a40'); g.font = '800 28px ' + FONT; g.fillText('TIME OUT', 560, 140)
    g.font = '600 18px ' + FONT
    for (const [i, t] of ['Patient name', 'Procedure', 'Site marked', 'Allergies'].entries()) {
      g.strokeStyle = T('#2f8f83'); g.lineWidth = 3; g.strokeRect(560, 166 + i * 38, 20, 20)
      g.beginPath(); g.moveTo(564, 176 + i * 38); g.lineTo(570, 182 + i * 38); g.lineTo(578, 168 + i * 38); g.stroke()
      g.fillStyle = T('#2c3a40'); g.fillText(t, 596, 182 + i * 38)
    }
  }
  function xray(g, kind) {
    g.strokeStyle = 'rgba(235,245,255,.85)'; g.fillStyle = 'rgba(235,245,255,.75)'; g.lineWidth = 3; g.lineCap = 'round'
    const L = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke() }
    if (kind === 'skull') {
      g.beginPath(); g.ellipse(100, 70, 62, 54, 0, PI * .8, PI * 2.25); g.stroke()
      g.beginPath(); g.ellipse(82, 82, 16, 13, 0, 0, TAU); g.stroke()
      L([[150, 95], [150, 120], [128, 146], [90, 150], [70, 132]])
      for (let i = 0; i < 6; i++) { g.fillRect(96 + i * 8, 128, 5, 8) }
      g.globalAlpha = .4; g.beginPath(); g.ellipse(112, 58, 40, 30, 0, 0, TAU); g.fill(); g.globalAlpha = 1
    } else if (kind === 'chest') {
      for (let i = 0; i < 9; i++) g.fillRect(101, 12 + i * 16, 8, 12)
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(105, 40 + i * 18, 74, 22, 0, s < 0 ? PI * 1.05 : PI * 1.55, s < 0 ? PI * 1.45 : PI * 1.95); g.stroke() }
      L([[40, 22], [100, 32], [160, 22]])
      g.globalAlpha = .35; g.beginPath(); g.ellipse(118, 110, 30, 26, .4, 0, TAU); g.fill(); g.globalAlpha = 1
    } else if (kind === 'pelvis') {
      for (let i = 0; i < 5; i++) g.fillRect(98, 8 + i * 18, 14, 14)
      g.beginPath(); g.moveTo(98, 98); g.bezierCurveTo(40, 60, 20, 120, 62, 132); g.stroke()
      g.beginPath(); g.moveTo(112, 98); g.bezierCurveTo(170, 60, 190, 120, 148, 132); g.stroke()
      disc(g, 72, 138, 12); g.stroke(); disc(g, 138, 138, 12); g.stroke()
      L([[86, 132], [124, 132]])
    } else {
      L([[90, 160], [96, 108]]); L([[118, 160], [114, 108]])
      for (const [x, y] of [[88, 96], [102, 92], [116, 94], [92, 82], [106, 78], [120, 82]]) { disc(g, x, y, 6); g.fill() }
      for (let i = 0; i < 5; i++) {
        const a = -PI / 2 + (i - 2) * .28 - (i === 0 ? .5 : 0), x0 = 104 + (i - 2) * 9, y0 = 72
        const x1 = x0 + Math.cos(a) * 34, y1 = y0 + Math.sin(a) * 34
        L([[x0, y0], [x1, y1]]); L([[x1 + Math.cos(a) * 4, y1 + Math.sin(a) * 4], [x1 + Math.cos(a) * (i ? 28 : 20), y1 + Math.sin(a) * (i ? 28 : 20)]])
      }
    }
  }

  // ---------- insets ----------
  function endoscope(k, t) {
    const sc = Pv(site.p), w = Math.min(W * .46, 330), h = w * .64
    const x = clamp(sc[0] + 50, 12, W - w - 12), y = clamp(sc[1] - h - 90, 60, H - h - 12)
    ctx.save()
    const e = outBack(k)
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(e, e); ctx.translate(-w / 2, -h / 2)
    ctx.shadowColor = 'rgba(11,34,38,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8
    ctx.fillStyle = '#1c262b'; rr(ctx, -9, -9, w + 18, h + 34, 14); ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = '#7d8a90'; ctx.font = '700 11px ' + FONT; ctx.fillText('ENDOSCOPE', 4, h + 17)
    if (Math.sin(now / 300) > 0) { ctx.fillStyle = '#ff4d5a'; disc(ctx, w - 10, h + 13, 4); ctx.fill() }
    ctx.save(); rr(ctx, 0, 0, w, h, 8); ctx.clip(); ctx.scale(w / 320, h / 205)
    const g = ctx
    const bg = g.createRadialGradient(160, 100, 10, 160, 100, 190)
    bg.addColorStop(0, '#f6b3a8'); bg.addColorStop(.5, '#d0606a'); bg.addColorStop(1, '#4a1020')
    g.fillStyle = bg; g.fillRect(0, 0, 320, 205)
    g.fillStyle = 'rgba(247,214,138,.55)'
    for (const [cx, cy, r] of [[40, 30, 26], [290, 170, 30], [270, 30, 18], [30, 180, 22]]) { disc(g, cx, cy, r); g.fill() }
    // a duct and its artery
    g.lineCap = 'round'
    g.strokeStyle = '#a3223a'; g.lineWidth = 12; g.beginPath(); g.moveTo(20, 196); g.bezierCurveTo(120, 150, 190, 120, 310, 30); g.stroke()
    const cut = t >= 2600
    const duct = (a, b) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke() }
    g.strokeStyle = '#9c7a52'; g.lineWidth = 24; duct([30, 160], [300, 70])
    g.strokeStyle = '#f1d7b6'; g.lineWidth = 19; duct([30, 160], [300, 70])
    if (cut) { g.strokeStyle = '#6e1d2c'; g.lineWidth = 24; duct([196, 106], [204, 103]) }
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; duct([40, 152], [290, 66])
    const pt = u => [30 + 270 * u, 160 - 90 * u]
    const clips = [[1800, .55], [2200, .67]]
    for (const [ms, u] of clips) {
      if (t < ms) continue
      const [cx, cy] = pt(u)
      g.save(); g.translate(cx, cy); g.rotate(1.25)
      g.fillStyle = '#5e6a70'; g.fillRect(-15, -5, 30, 10); g.fillStyle = '#e8eef0'; g.fillRect(-14, -3.5, 28, 7)
      g.restore()
    }
    // grasper from the left holding the duct
    const gp = pt(.32)
    g.strokeStyle = '#2f3a40'; g.lineWidth = 11; duct([-20, 30], [gp[0] - 10, gp[1] - 16])
    g.strokeStyle = '#7d8a90'; g.lineWidth = 4; duct([gp[0] - 10, gp[1] - 16], [gp[0] + 6, gp[1] - 2]); duct([gp[0] - 10, gp[1] - 16], [gp[0] - 6, gp[1] + 8])
    // clip applier or scissors from the right
    const aim = t < 2000 ? pt(.55) : t < 2400 ? pt(.67) : pt(.61)
    const come = t < 2000 ? span(t, 1450, 1800) * (1 - span(t, 1800, 1950)) : t < 2400 ? span(t, 1950, 2200) * (1 - span(t, 2200, 2350)) : span(t, 2350, 2600) * (1 - span(t, 2650, 2850))
    const from = [340, 210], head = [mix(from[0], aim[0] + 10, come), mix(from[1], aim[1] + 14, come)]
    g.strokeStyle = '#2f3a40'; g.lineWidth = 11; duct(from, head)
    g.strokeStyle = '#c4cdd1'; g.lineWidth = 4
    const open = t >= 2350 && t < 2600 ? 9 : 4
    duct(head, [head[0] - 16, head[1] - 6 - open]); duct(head, [head[0] - 16, head[1] - 6 + open])
    g.fillStyle = 'rgba(255,255,255,.35)'
    for (const [cx, cy] of [[120, 60], [220, 160], [80, 120]]) { g.beginPath(); g.ellipse(cx, cy, 9, 3, .5, 0, TAU); g.fill() }
    const vg = g.createRadialGradient(160, 102, 90, 160, 102, 200)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.7)')
    g.fillStyle = vg; g.fillRect(0, 0, 320, 205)
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 12px ' + FONT; g.fillText('1080p · 30°', 12, 20)
    ctx.restore(); ctx.restore()
  }
  function eyepiece(k, t) {
    const R = Math.min(W, H) * .2 * outC(k)
    if (R < 2) return
    const sc = Pv(site.p), cx = clamp(sc[0] + R * .6, R + 14, W - R - 14), cy = clamp(sc[1] - R - 110, R + 60, H - R - 14)
    ctx.save()
    ctx.shadowColor = 'rgba(11,34,38,.4)'; ctx.shadowBlur = 30
    ctx.fillStyle = '#10181c'; disc(ctx, cx, cy, R + 12); ctx.fill(); ctx.shadowColor = 'transparent'
    disc(ctx, cx, cy, R); ctx.clip()
    const g = ctx
    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, R)
    bg.addColorStop(0, '#f6dcc0'); bg.addColorStop(.7, '#d9a184'); bg.addColorStop(1, '#5a2e22')
    g.fillStyle = bg; g.fillRect(cx - R, cy - R, 2 * R, 2 * R)
    const gap = mix(R * .32, 0, inOut(span(t, 1300, 1700))), th = R * .22
    for (const s of [-1, 1]) {
      const x0 = cx + s * R * 1.2, x1 = cx + s * gap / 2
      g.fillStyle = '#b8283a'; g.fillRect(Math.min(x0, x1), cy - th / 2, Math.abs(x1 - x0), th)
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(Math.min(x0, x1), cy - th / 2 + 3, Math.abs(x1 - x0), th * .18)
      if (gap > 2) { g.fillStyle = '#6e1424'; g.beginPath(); g.ellipse(x1, cy, th * .2, th / 2, 0, 0, TAU); g.fill() }
    }
    const stitches = clamp(Math.floor((t - 1700) / 210), 0, 8)
    g.strokeStyle = '#2a56c6'; g.lineWidth = Math.max(1.5, R * .018)
    for (let i = 0; i < stitches; i++) {
      const top = i % 2 === 0, j = Math.floor(i / 2), x = cx + (j - 1.5) * th * .3, y = cy + (top ? -1 : 1) * th / 2
      g.beginPath(); g.moveTo(x - 3, y - (top ? 6 : -6)); g.lineTo(x + 3, y + (top ? 6 : -6)); g.stroke()
    }
    if (t > 3400 && t < 3900) {
      const p = span(t, 3400, 3850), x = cx - R + 2 * R * p
      const fg = g.createRadialGradient(x, cy, 0, x, cy, th * 1.4)
      fg.addColorStop(0, 'rgba(255,220,220,.9)'); fg.addColorStop(1, 'rgba(255,120,130,0)')
      g.fillStyle = fg; g.fillRect(x - th * 1.5, cy - th, th * 3, th * 2)
    }
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1
    g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke()
    const vg = g.createRadialGradient(cx, cy, R * .6, cx, cy, R)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)')
    g.fillStyle = vg; g.fillRect(cx - R, cy - R, 2 * R, 2 * R)
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '700 ' + Math.max(11, R * .1 | 0) + 'px ' + FONT; g.fillText('×12', cx - R * .2, cy + R * .78)
    ctx.restore()
    ctx.strokeStyle = '#3a464c'; ctx.lineWidth = 4; disc(ctx, cx, cy, R + 10); ctx.stroke()
  }
  function lasers() {
    const R = S.robot
    if (!R || S.lasers <= 0) return
    const c = Pv(site.p)
    ctx.save(); ctx.globalCompositeOperation = 'lighter'
    for (let k = 0; k < 4; k++) {
      if (!R['tip' + k]) continue
      const s = Pv(R['tip' + k]), fl = .7 + .3 * Math.sin(now / 40 + k)
      line(s, c, 'rgba(255,90,70,' + .35 * S.lasers * fl + ')', 6)
      line(s, c, 'rgba(255,230,190,' + .9 * S.lasers * fl + ')', 1.6)
    }
    const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 40)
    g.addColorStop(0, 'rgba(255,240,200,' + .9 * S.lasers + ')'); g.addColorStop(1, 'rgba(255,120,80,0)')
    ctx.fillStyle = g; disc(ctx, c[0], c[1], 40); ctx.fill()
    ctx.restore()
  }

  // ---------- frame ----------
  let dt = 0, last = performance.now()
  function update(ts) {
    dt = Math.min(.05, (ts - last) / 1000); last = ts; now = ts
    S = fresh()
    let t = 0
    if (act) {
      t = held ?? Math.min(act.def.dur, now - act.t0)
      if (held == null) {
        while (act.cue < act.def.cues.length && act.def.cues[act.cue][0] <= t) api.onSound?.(act.def.cues[act.cue++][1])
        while (act.fx < act.def.fx.length && act.def.fx[act.fx][0] <= t) act.def.fx[act.fx++][1]()
      }
      act.def.pose(t, S)
      S.monitor.label = act.def.label; S.monitor.color = act.color
      if (S.monitor.alarm || S.monitor.referred) S.monitor.label = null
      if (t >= act.def.dur && !act.finished && held == null) {
        act.finished = true
        const done = act.done
        act.done = null
        setTimeout(() => done?.(), 60)
      }
    }
    if (now - fumbleAt < 700) {
      const f = (now - fumbleAt) / 700
      S.tray = .06 * (1 - f)
      S.nurse.face += Math.sin(f * PI * 6) * .5 * (1 - f)
    }
    if (!act && phase === 'ask') idleMotion(S)
    stepParts(held == null ? dt : 0)
    // camera
    const orbit = act?.def.orbit
    if (orbit && !reducedMotion.matches) cam.yaw = YAW + TAU * inOut(span(t, orbit[0], orbit[1]))
    else cam.yaw = YAW
    let zoom = 1, f = ROOM
    if (phase === 'ask') { zoom = 1.12; f = mixP(ROOM, site.p, .3) }
    if (act) { zoom = act.def.zoom * (act.def.orbit ? 1 : site.zoom || 1); f = add(site.p, [0, 0, S.lift || 0]) }
    const target = fit * zoom, k = held != null || reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 3)
    cam.s += (target - cam.s) * k
    for (let i = 0; i < 3; i++) cam.f[i] += (f[i] - cam.f[i]) * k
    const cy = free ? (free.top + free.bottom) / 2 / H : .55
    cam.cy += (cy - cam.cy) * k
  }
  function idleMotion(S) {
    const q = now / 1000
    const n = S.nurse
    hold(n, 'rh', add(TRAY, [-.3 + .35 * Math.sin(q * .9), -.2, 0]), .75 + .25 * Math.sin(q * 1.3))
    hold(S.anaes, 'rh', [2.62, 8.5, 2.3 + .05 * breath()], .9)
    const low = clockOn && clockLeft < 7
    if (low) S.surgeon.bob = Math.abs(Math.sin(q * 9)) * .03
  }
  function render() {
    setCamera()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#eef2f3'); bg.addColorStop(1, '#c9d3d6')
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
    items = []; shadows = []
    // solid items
    wallStubs()
    furniture()
    patient()
    for (const who of [S.anaes, S.nurse, S.assistant, S.surgeon]) person(who)
    // static passes
    drawFloor()
    for (const s of shadows) s()
    drawWalls()
    for (const it of ordered()) it.draw()
    lampLight()
    if (S.light < 1) {
      const c = Pv(site.p), r = 3.2 * cam.s
      const g = ctx.createRadialGradient(c[0], c[1], r * .25, c[0], c[1], r * 2.2)
      g.addColorStop(0, 'rgba(6,16,24,0)'); g.addColorStop(1, 'rgba(6,16,24,' + (1 - S.light) * 1.2 + ')')
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    }
    lasers()
    drawParts()
    if (S.pip > 0) endoscope(S.pip, act ? (held ?? now - act.t0) : 0)
    if (S.iris > 0) eyepiece(S.iris, act ? (held ?? now - act.t0) : 0)
  }
  function frame(ts) {
    requestAnimationFrame(frame)
    if (!W) return
    update(ts)
    render()
  }

  // ---------- API ----------
  const api = {
    onSound: null,
    layout(band) {
      const r = canvas.getBoundingClientRect()
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
      if (band) free = band
      const top = free?.top ?? 0, bottom = free?.bottom ?? H
      fit = Math.min(W / (W < 700 ? 12.5 : 18.5), Math.max(200, bottom - top) / 11)
    },
    start(art) {
      site = SITES[SITE_OF[art] || 'abdomen']; film = XRAY[art] || 'pelvis'
      phase = 'ask'; act = null; held = null; parts = []
    },
    idle() { phase = 'idle'; act = null; held = null; parts = [] },
    perform(level, color, done) { play(ACTS[level], color, done) },
    miss(kind, done) { play(MISSES[kind], '#f6b72a', done) },
    fumble() { fumbleAt = performance.now(); api.onSound?.('error') },
    skip() {
      if (!act || act.finished) return false
      act.t0 = performance.now() - act.def.dur; act.cue = act.def.cues.length; act.fx = act.def.fx.length; parts = []
      return true
    },
    playing: () => !!act && !act.finished,
    clock(left, total, on) { clockLeft = left; clockTotal = total; clockOn = on },
    board(list) { rows = list },
    _seek(ms) { held = ms },
    _release() { held = null },
  }
  function play(def, color, done) {
    phase = 'act'; parts = []
    act = { def, color, t0: performance.now(), cue: 0, fx: 0, done, finished: false }
    if (reducedMotion.matches) { act.t0 -= def.dur - 400; act.cue = def.cues.length; act.fx = def.fx.length }
  }
  requestAnimationFrame(frame)
  return api
})()
