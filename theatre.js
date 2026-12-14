// The operating theatre: a small orthographic 3D renderer drawn on a 2D canvas.
// The room is 16 × 16 world units with 5.4-high walls, z points up. Rarer answers earn finer procedures.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const theatre = (() => {
  const canvas = document.getElementById('world')
  const ctx = canvas.getContext('2d')
  const scenery = document.getElementById('scenery')
  const back = scenery.getContext('2d')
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
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const len = a => Math.hypot(a[0], a[1], a[2])
  const norm = a => mul(a, 1 / (len(a) || 1))
  const inOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
  const outC = t => 1 - (1 - t) ** 3
  const smooth = t => t * t * t * (t * (t * 6 - 15) + 10)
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
  const paint = createPaint(ctx, tone, FONT)
  const figures = createFigures(paint)
  const equipment = createEquipment(paint)
  const room = createRoom(createPaint(back, tone, FONT))
  const lit = n => (.55 + .45 * Math.max(0, dot(n, LIGHT))) / (.55 + .45 * LIGHT[2])

  // ---------- camera ----------
  const ROOM = [8, 8, 2.55]
  const cam = { yaw: YAW, s: 40, f: [...ROOM], cx: .5, cy: .5 }
  let W = 300, H = 300, dpr = 1, cs = 1, sn = 0, ox = 0, oy = 0, V = [0, 0, 1], LX = 0, LY = -1
  const cp = Math.cos(PITCH), sp = Math.sin(PITCH)
  let free = null, fit = 40, reframe = true

  function setCamera() {
    cs = Math.cos(cam.yaw); sn = Math.sin(cam.yaw)
    ox = W * cam.cx; oy = H * cam.cy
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
  function path(pts, g = ctx) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1])
    g.closePath()
  }
  function fill(pts, style, seam = true, g = ctx) {
    path(pts, g); g.fillStyle = style; g.fill()
    if (seam) { g.strokeStyle = style; g.lineWidth = .7; g.stroke() }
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
  function mapTo(O, ex, ey, draw, g = ctx) {
    const o = Pv(O), a = Pv(add(O, ex)), b = Pv(add(O, ey))
    g.save()
    g.setTransform(dpr * (a[0] - o[0]), dpr * (a[1] - o[1]), dpr * (b[0] - o[0]), dpr * (b[1] - o[1]), dpr * o[0], dpr * o[1])
    draw(g)
    g.restore()
  }
  const ccw = pts => {
    const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
    return [...pts].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]))
  }

  // ---------- depth-sorted items ----------
  // Every solid is an axis-aligned bounding box plus a draw function. Boxes that overlap on screen
  // are ordered by a separating axis; anything still tied falls back to centre depth.
  // Boxes separated along two axes that disagree cannot really overlap on screen, so they get no order.
  let items = [], shadows = []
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
      const opacity = ctx.globalAlpha
      if (alpha < 1) ctx.globalAlpha = opacity * alpha
      for (const it of inner) it.draw()
      if (alpha < 1) ctx.globalAlpha = opacity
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
    if (vote) return vote * 2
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
      if (x1 < -2 || x0 > W + 2 || y1 < -2 || y0 > H + 2) { it.culled = true; continue }
      it.hull = convex(corners)
      it.d = (it.min[0] + it.max[0]) / 2 * V[0] + (it.min[1] + it.max[1]) / 2 * V[1] + (it.min[2] + it.max[2]) / 2 * V[2] + it.bias
      it.h = (it.min[0] + it.max[0]) / 2 * V[0] + (it.min[1] + it.max[1]) / 2 * V[1]
      it.before = []; it.seen = false
    }
    items = items.filter(it => !it.culled).sort((a, b) => a.d - b.d)
    const ties = []
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j]
        if (a.r[2] <= b.r[0] || b.r[2] <= a.r[0] || a.r[3] <= b.r[1] || b.r[3] <= a.r[1] || apart(a.hull, b.hull)) continue
        const v = behind(a, b)
        if (v === 2) b.before.push(a)
        else if (v === -2) a.before.push(b)
        else if (v) ties.push(v > 0 ? [a, b] : [b, a])
      }
    }
    // Centre depths are only estimates for intersecting bounds. Do not let
    // them invert a known order, e.g. draw the mattress over the patient
    // because an elbow is touching the edge of the bed.
    let mark = 0
    function dependsOn(a, b) {
      if (a === b) return true
      if (a.mark === mark) return false
      a.mark = mark
      for (const it of a.before) if (dependsOn(it, b)) return true
      return false
    }
    for (const [a, b] of ties) {
      mark++
      if (!dependsOn(a, b)) b.before.push(a)
    }
    const out = []
    const visit = it => {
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
  function drawPrism(pts, z0, z1, color, o = {}, g = ctx) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      const n = norm([b[1] - a[1], a[0] - b[0], 0])
      if (!faces(n)) continue
      const q = [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)]
      const f = lit(n) * (o.shade || 1)
      let style = tone(o.side || color, f)
      if (z1 - z0 > 1 && !o.flat) {
        style = g.createLinearGradient(q[0][0], q[0][1], q[3][0], q[3][1])
        style.addColorStop(0, tone(o.side || color, f * .86)); style.addColorStop(.45, tone(o.side || color, f))
      }
      fill(q, style, true, g)
      o.face?.(i, b, a, z0, z1, f)
    }
    if (o.noTop) return
    const top = pts.map(p => P(p[0], p[1], z1))
    fill(top, tone(o.top || color, o.topShade || 1), true, g)
    o.lid?.(pts, z1)
    if (!o.flat) { path(top, g); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = .8; g.stroke() }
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
  // A suspended hose or lead. Curved control points live in the room, so
  // the same joints line up in stills, in close-up and during the orbit.
  function cable(a, b, c, d, r, color, options = {}) {
    const pts = [], count = cam.s > 48 ? 16 : 10
    for (let i = 0; i <= count; i++) {
      const t = i / count, u = 1 - t
      pts.push(a.map((x, j) => x * u ** 3 + 3 * t * u * (b[j] * u + c[j] * t) + d[j] * t ** 3))
    }
    tube(pts, r, color, options)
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
      if (o.rib && r * cam.s > 1.2) {
        ctx.setLineDash([r * cam.s * .25, r * cam.s * .57]); ctx.strokeStyle = tone(color, .64, o.alpha ?? 1); ctx.stroke(); ctx.setLineDash([])
      }
      ctx.strokeStyle = tone(color, 1.1, o.alpha ?? 1); ctx.lineWidth = r * .7 * cam.s
      ctx.translate(LX * r * .35 * cam.s, LY * r * .35 * cam.s); ctx.stroke(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }, o.bias)
  }
  // Rounded corners in plan, useful for cushions and moulded equipment.
  function softBox(x, y, z, w, d, h, color, radius, options = {}) {
    const r = Math.min(radius, w / 2, d / 2)
    const pts = []
    for (const [cx, cy, corner] of [[w - r, r, -1], [w - r, d - r, 0], [r, d - r, 1], [r, r, 2]]) {
      for (let i = 0; i <= 4; i++) {
        const a = (corner + i / 4) * PI / 2
        pts.push([x + cx + r * Math.cos(a), y + cy + r * Math.sin(a)])
      }
    }
    prism(pts, z, z + h, color, options)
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
    head: { p: [4.705, 8, 3.303], u: [0, 1], s: .44, zoom: 1.2, surgeon: [5.15, 6.05, PI / 2], assistant: [7.25, 6.05, PI / 2], scope: [3.4, 4.1] },
    chest: { p: [6.2, 8, 2.92], u: [1, 0], s: .9, window: true, surgeon: [6.6, 6.05, PI / 2], assistant: [8.7, 6.05, PI / 2], scope: [4.9, 4.1] },
    abdomen: { p: [8.15, 8, 2.83], u: [1, 0], s: .9, window: true, surgeon: [8.25, 6.05, PI / 2], assistant: [10.35, 6.05, PI / 2], scope: [6.5, 4.1] },
    arm: { p: [7.0, 10.35, 2.469], u: [0, 1], s: .55, zoom: 1.1, surgeon: [5.75, 10.6, -.2], assistant: [8.6, 6.05, PI / 2], scope: [4.6, 13.2] },
  }
  const CREW = {
    surgeon: { gown: '#5b92cf', pants: '#4a7fb8', cap: '#2f5f99', mask: '#d3e9f4', skin: '#d9a37e', glove: '#efdcb9', phase: 0 },
    assistant: { gown: '#78acd8', pants: '#5d8fc0', cap: '#3d7a6e', mask: '#d3e9f4', skin: '#8d5a3c', glove: '#efdcb9', phase: 1.3 },
    nurse: { gown: '#2f8a86', pants: '#267370', cap: '#e07a8a', mask: '#d7eef0', skin: '#f0c7a2', glove: '#efdcb9', phase: 2.1 },
    anaes: { gown: '#3d5785', pants: '#334a72', cap: '#f6b72a', mask: '#d7eef0', skin: '#b97a56', glove: '#9b8ae0', phase: 3.4 },
  }
  const TRAY = [12.25, 6.65, 3.1]
  const IV = [5.68, 12.4, 4.96]
  const drip = add(IV, [.28, 0, -1.12])
  const CONSOLE = [8.6, 4.25]
  const XRAY = { skull: 'skull', brain: 'skull', pituitary: 'skull', capsule: 'chest', molecule: 'pelvis', citrus: 'pelvis', wrist: 'hand' }
  const SITE_OF = { skull: 'head', brain: 'head', pituitary: 'head', capsule: 'chest', molecule: 'abdomen', citrus: 'abdomen', wrist: 'arm' }

  let site = SITES.abdomen, film = 'pelvis', phase = 'idle'
  let act = null, held = null, fumbleAt = -1e9, now = 0, actT = 0, night = false
  // Real time to animation time. An act may name a stretch to play in slow motion.
  function warp(def, e) {
    const s = def.slow
    if (!s) return Math.min(def.dur, e)
    const [a, b, f] = s, stretch = (b - a) / f
    return Math.min(def.dur, e < a ? e : e < a + stretch ? a + (e - a) * f : b + e - a - stretch)
  }
  const realDur = def => def.dur + (def.slow ? (def.slow[1] - def.slow[0]) * (1 / def.slow[2] - 1) : 0)
  let rows = [], clockLeft = 25, clockTotal = 25, clockOn = false
  let parts = [], S = null
  const lampHome = [6.12, 8, 2.92], lampAim = [...lampHome], lampHead = [6.16, 9.01, 6.9]
  let lampPower = .63

  // Tool tips and surface markings share the same head curvature and forearm taper.
  function at(u, v = 0, dz = 0) {
    const k = .01 * site.s, h = u * k
    if (site === SITES.head) dz += Math.sqrt(Math.max(0, .53 ** 2 - h ** 2)) - .53
    if (site === SITES.arm) dz -= .1 * h
    return [site.p[0] + site.u[0] * h - site.u[1] * v * k,
      site.p[1] + site.u[1] * h + site.u[0] * v * k, site.p[2] + dz]
  }
  // Where a hand holds an instrument whose tip is at `tip`, seen from a person.
  const grip = (who, tip, reach = .5, up = .42) => {
    const d = norm([who.x - tip[0], who.y - tip[1], 0])
    return add(tip, [d[0] * reach, d[1] * reach, up])
  }
  function hold(who, side, p, w = 1, tool = null) {
    if (tool) {
      // The two handles approach from the sides, even where the tips meet.
      const dx = side === 'lh' ? -.205 : .205
      p = add(p, [Math.sin(who.face) * dx, -Math.cos(who.face) * dx, dx * .19])
      who[side + 'Tool'] = tool
    }
    who[side] = { p, w }
  }

  function staff(name) {
    const base = name === 'nurse' ? [12.95, 4.95, 1.89] : name === 'anaes' ? [3.05, 9.1, -.66] : site[name]
    return { ...CREW[name], name, x: base[0], y: base[1], face: base[2], lean: 0, step: 0, bob: 0 }
  }
  function fresh() {
    return {
      light: 1, lamp: phase === 'idle' ? lampHome : site.p, lampOn: phase === 'idle' ? .63 : 1,
      zoom: null, yaw: null, lift: 0,
      surgeon: staff('surgeon'), assistant: staff('assistant'), nurse: staff('nurse'), anaes: staff('anaes'),
      wound: { marker: phase === 'idle' ? 0 : 1, cut: 0, jag: 0, glow: -1, open: 0, frame: 0, inside: 0, stitches: 0, staples: 0, scar: 0, fine: 0, gold: 0, star: 0, plasters: 0, bandage: 0, squash: 1 },
      ports: [], flyer: null, thread: null, taken: {}, pip: 0, iris: 0, scope: 0, robot: null,
      patient: { sit: 0, wave: 0, raise: 0, eyes: 0, mask: 0, nod: 0, look: 0, twitch: 0 }, focus: null, monitor: { alarm: 0, referred: 0, label: null, color: null },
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
        S.scope = inOut(span(t, 0, 900)) * (1 - inOut(span(t, 3820, 4400)))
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
      dur: 7200, zoom: 1.42, label: 'ROBOTIC', orbit: [2000, 6200], slow: [4950, 5700, .3],
      cues: [[0, 'whoosh'], [600, 'servo'], [2000, 'servo'], [3000, 'laser'], [4150, 'zip'], [4950, 'jackpot'], [5250, 'chime'], [5800, 'servo'], [5950, 'cheer']],
      fx: [[3900, () => burst('spark', at(0, 0, .1), 18, { speed: 1.1, size: .7, colors: ['#fff3c4', '#f6b72a', '#ff8a6b'] })],
        [5250, () => burst('star', at(0, 0, .3), 8, { speed: .7, size: 1.2, color: '#f6b72a', up: .6 })],
        [5950, () => confetti()]],
      pose(t, S) {
        const w = S.wound, n = S.nurse
        // The nearer clinician takes the controls. Nobody crosses the table.
        const wrist = site === SITES.arm
        const s = wrist ? S.assistant : S.surgeon, a = wrist ? S.surgeon : S.assistant
        S.light = 1 - .53 * inOut(span(t, 0, 700)) * (1 - inOut(span(t, 5800, 6500)))
        const walk = .5 - .5 * Math.cos(PI * span(t, 120, 1470))
        const clear = inOut(span(t, 80, 1520)) * (1 - inOut(span(t, 5450, 6830)))
        a.x += (wrist ? -2 : .96) * clear
        a.y += (wrist ? .85 : -.45) * clear
        a.step = TAU * clear
        if (site === SITES.head) {
          S.anaes.y += clear * 1.48
          S.anaes.step = TAU * clear
        }
        const distance = CONSOLE[0] - s.x
        s.x += distance * walk
        s.y = mix(s.y, CONSOLE[1], walk) - .543 * Math.sin(PI * walk)
        s.face = mix(s.face, -PI / 2, inOut(span(t, 0, 330))) + .9 * Math.sin(PI * walk) * Math.min(1, distance)
        s.step = walk * TAU * (distance > 2 ? 2 : 1)
        s.bob = Math.abs(Math.sin(s.step)) * .055
        const reach = inOut(span(t, 1250, 1650))
        s.lean = .69 * reach
        const pulse = Math.sin(t / 120) * .03
        hold(s, 'lh', [CONSOLE[0] + .34, 3.498, 2.986 + pulse], reach)
        hold(s, 'rh', [CONSOLE[0] - .34, 3.498, 2.986 - pulse], reach)
        // the robot
        const drop = inOut(span(t, 600, 2000)) * (1 - inOut(span(t, 6200, 7100)))
        const unfold = [0, 1, 2, 3].map(k => inOut(span(t, 2000 + k * 140, 2700 + k * 140)) * (1 - inOut(span(t, 5800 + k * 80, 6300 + k * 80))))
        S.robot = { drop, unfold, t }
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
      // The patient stirs, the anaesthetist lifts the mask away and the
      // patient props up slowly, still groggy, for a sleepy little wave.
      dur: 3000, zoom: 1.3, label: 'TIME UP',
      cues: [[0, 'alarm'], [650, 'alarm'], [1350, 'pat']],
      fx: [],
      pose(t, S) {
        S.focus = [5.7, 8.7, 2.95]
        S.monitor.alarm = 1 - span(t, 1800, 2600) * .5
        S.lampOn = t < 450 ? (Math.sin(t / 25) > 0 ? 1 : .35) : .45
        if (t > 300) S.lamp = add(site.p, [-1.4, -3, 1.4])
        S.wound.marker = 1 - span(t, 200, 400)
        const p = S.patient
        p.twitch = bell(t, 120, 520)
        const flutter = Math.max(.35 * bell(t, 200, 470), .5 * bell(t, 600, 860))
        const open = .6 * smooth(span(t, 950, 1450)) + .25 * smooth(span(t, 2150, 2550))
        p.eyes = Math.max(flutter, open) * (1 - Math.max(bell(t, 1650, 1800), bell(t, 2620, 2760)))
        p.mask = smooth(span(t, 620, 1050))
        p.sit = smooth(span(t, 950, 2100))
        // The head lags behind the back as it rises, then droops a little.
        p.nod = -.3 * bell(t, 950, 1550) + .16 * smooth(span(t, 1500, 2150)) + .04 * Math.sin(t / 240) * span(t, 1500, 2100)
        p.look = .4 * smooth(span(t, 1750, 2400))
        p.raise = smooth(span(t, 2050, 2380)) * (1 - smooth(span(t, 2700, 3000)))
        p.wave = Math.sin((t - 2150) / 105) * bell(t, 2150, 2780)
        const reach = smooth(span(t, 280, 640)) * (1 - smooth(span(t, 1250, 1700)))
        hold(S.anaes, 'rh', mixP([4.95, 8.2, 3.28], [4.05, 8.75, 3.75], p.mask), reach)
        hold(S.anaes, 'lh', [4.6, 8.75, 3.0], reach * .8)
        // The team startles, steps back and lowers their hands.
        const startle = Math.min(1, bell(t, 60, 1500) * 1.7), back = smooth(span(t, 60, 450)) * .22
        for (const who of [S.surgeon, S.assistant]) {
          const fx = Math.cos(who.face), fy = Math.sin(who.face)
          who.x -= fx * back; who.y -= fy * back
          hold(who, 'lh', [who.x + fx * .7 - fy * .4, who.y + fy * .7 + fx * .4, 3.0], startle)
          hold(who, 'rh', [who.x + fx * .7 + fy * .4, who.y + fy * .7 - fx * .4, 3.0], startle)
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
    const colors = [...tiers.map(t => t.color), '#ffffff']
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
  // Each bone has two endpoints in world space and a tapered outline.
  // Keep it as one sortable item even when seen nearly end-on.
  function segment(a, b, r0, r1, color, trim = '', bias = 0) {
    const min = a.map((v, i) => Math.min(v - r0, b[i] - r1))
    const max = a.map((v, i) => Math.max(v + r0, b[i] + r1))
    put(min, max, () => {
      figures.sleeve(Pv(a), Pv(b), r0 * cam.s, r1 * cam.s, color, dot(sub(b, a), V) * cam.s, trim)
    }, bias)
  }

  function person(o) {
    const fx = Math.cos(o.face), fy = Math.sin(o.face), px = -fy, py = fx
    const alpha = ghosted(o), az = cam.yaw + o.face - PI / 2
    const anaes = o.name === 'anaes', nurse = o.name === 'nurse'
    const q = now / 1000 + o.phase
    const height = nurse ? -.16 : o.name === 'assistant' ? -.085 : anaes ? .01 : .07
    const bob = o.bob + Math.sin(q * 1.85) * .021
    const task = Math.max(o.lh?.w || 0, o.rh?.w || 0)
    const reach = !nurse && !anaes && act && !S.robot && !S.shrug && !S.monitor.alarm ? task : 0
    const lean = clamp(o.lean + reach * .56 + .1 + .04 * Math.sin(q * 1.23))
    const part = (side, forward, z) => [o.x + px * side + fx * forward, o.y + py * side + fy * forward, z]
    const shoulderZ = 3.32 + bob + height - .18 * lean
    const chest = part(0, .34 * lean, shoulderZ)
    const hem = part(0, 0, 1.73 + height * .3 + bob * .3)
    const head = part(0, .12 + .56 * lean, shoulderZ + .748 - .13 * lean)
    const focus = Math.atan2(site.p[1] - o.y, site.p[0] - o.x) - o.face
    const glance = clamp(Math.atan2(Math.sin(focus), Math.cos(focus)), -.42, .42)
    const look = az + (S.robot || o.step ? 0 : glance * .58) + .065 * Math.sin(q * 1.6)
    const blink = clamp(Math.abs(((q + 1) % (3.8 + o.phase * .27)) - 1.7) * 13)
    shadow(o.x, o.y, 1.02, .92, .28)

    const body = group(() => {
      for (const s of [-1, 1]) {
        const stride = Math.sin(o.step) * s, lift = o.step ? Math.max(0, -Math.cos(o.step) * s) * Math.sin(o.step / 4) : 0
        const hip = part(s * .215, 0, 1.98 + bob)
        const foot = part(s * .272, s * .095 + stride * .41, .16 + lift * .23)
        const ankle = add(foot, [0, 0, .145])
        const knee = add(mixP(hip, ankle, .52), [fx * (.08 + lift * .22), fy * (.08 + lift * .22), 0])
        shadow(foot[0], foot[1], .51, .48, .34 - lift * .23)
        segment(hip, knee, .229, .195, o.pants)
        segment(knee, ankle, .195, .174, o.pants, '#ffffff4a')
        put(sub(foot, [.22, .22, .12]), add(foot, [.22, .22, .15]), () =>
          figures.clog(Pv(foot), cam.s, az + s * .17, '#dcebf2'), .06)
      }
      put(sub(hem, [.52, .52, 0]), add(chest, [.52, .52, .27]), () =>
        figures.scrubs(Pv(hem), Pv(chest), cam.s, o, az))
      segment(add(chest, [0, 0, .19]), mixP(chest, head, .52), .192, .184, o.skin)
    }, .1, true, alpha)
    // Only the waist touches the bed. A leaning head and arms must not pull
    // the whole figure in front of a nearer surface in the painter's order.
    for (let k = 0; k < 2; k++) {
      const center = k ? o.y : o.x
      body.min[k] = center - .5
      body.max[k] = center + .5
    }
    group(() => {
      const r = nurse ? .488 : .466
      put(sub(head, [r, r, r]), add(head, [r, r, r]), () =>
        figures.staffHead(Pv(head), cam.s * r, o, look, .042 + .11 * lean, blink), .1)
    }, 0, false, alpha)

    for (const [side, key] of [[1, 'lh'], [-1, 'rh']]) {
      const sh = part(side * (nurse ? .432 : .473), .34 * lean, shoulderZ - .04)
      const sway = Math.sin(q * 2 + side) * .025
      const open = nurse || anaes
      const rest = part(side * (open ? .39 : .245), .34 * lean + (open ? .58 : .775) + sway,
        shoulderZ - (open ? .76 : .49) + .05 * side + sway)
      const target = o[key] ? mixP(rest, o[key].p, clamp(o[key].w)) : rest
      const bend = [px * side * .395 - fx * .23, py * side * .395 - fy * .23, -1]
      const [el, hand] = ik(sh, target, .82, .852, bend)
      const tool = o[key + 'Tool']
      const wrist = mixP(el, hand, .838)
      group(() => segment(sh, el, .199, .166, o.gown), .04, true, alpha)
      group(() => segment(el, wrist, .171, .117, o.gown, '#ecf8ffca'), .18, true, alpha)
      group(() => {
        if (tool && o[key].w > .6) drawTool(hand, tool)
        put(sub(hand, [.15, .15, .15]), add(hand, [.15, .15, .15]), () =>
          figures.glove(Pv(hand), Pv(el), .132 * cam.s, o.glove, side, !!tool), .08)
      }, tool ? .7 : .12, false, alpha)
    }
  }

  // ---------- the patient and the table ----------
  const breath = () => Math.sin(now / 1000 * TAU / 3.6) * .5 + .5
  function patientArm(T, sit, raise, wave, twitch) {
    softBox(6.53, 9.16, 1.89, .92, 2.37, .105, '#c5d6e3', .09)
    softBox(6.57, 9.19, 2, .84, 2.29, .085, '#344d59', .09)
    const shoulder = T(5.8, 8.75, 2.46)
    // Off the arm board, the upper arm hangs at the side and the forearm
    // rests on the lap. A raised forearm gives a small, slow wave.
    const elbow = mixP([6.95, 9.55, 2.323], add(shoulder, [.55, .72, -.95]), sit)
    const lap = add(elbow, [1.08, -.5, .16])
    const up = add(elbow, [.22 + wave * .32, .3 - wave * .08, 1.1])
    const wrist = mixP(mixP([7.03, 10.85, 2.256], lap, sit), up, raise)
    wrist[2] += Math.sin(PI * sit) * .28 + twitch * .05
    const forward = norm(sub(wrist, elbow))
    const palm = add(wrist, mul(forward, .18))
    const side = norm([1, -forward[0] * forward[1], -forward[0] * forward[2]])
    const cuff = mixP(shoulder, elbow, .83)
    segment(shoulder, cuff, .233, .235, '#469f95', '#b9e8dc', .34)
    segment(cuff, elbow, .19, .21, patientSkin, '', .25)
    segment(elbow, wrist, .216, .151, patientSkin, 'wristband', .1)
    group(() => {
      const end = add(palm, mul(forward, .06))
      segment(wrist, end, .143, .162, patientSkin)
      for (let i = 0; i < 4; i++) {
        const s = (i - 1.5) * .075, start = add(end, mul(side, s))
        const tip = add(add(add(start, mul(forward, [.195, .259, .279, .237][i] * (1 - .25 * twitch * (i % 2)))), mul(side, s * (.2 + .6 * raise))), [0, 0, twitch * .04 * ((i + 1) % 2)])
        segment(start, tip, .047, .038, patientSkin)
      }
      segment(add(wrist, mul(side, .109)), add(palm, mul(side, .213)), .077, .054, patientSkin)
    }, .2)
    // The line follows the wrist as the patient sits up.
    const off = Math.max(sit, raise)
    const hub = add(wrist, [.03, .02 + .121 * off, .147 * (1 - off)])
    const sag = mixP([6.98, 12.1, 1.61], [6.73, 11.9, 2.71], sit)
    cable(drip, add(drip, [0, 0, -1.05]), add(sag, [-.49, .3, -.46]), sag, .019, '#b4d7e4')
    cable(sag, add(sag, [.5, -.36, .38]), add(hub, [.35, .41, .14]), hub, .019, '#b4d7e4', { bias: .23 })
    rod(hub, add(hub, [.09, .06, .03]), .047, '#65b6c5', { bias: .4 })
  }

  const patientSkin = '#e6ad87'
  function table() {
    shadow(8.1, 8.1, 5.4, 2.58, .22)
    shadow(8.24, 8, 2.5, 1.65, .33)
    softBox(6.94, 7.2, .03, 2.7, 1.6, .19, '#647f8b', .23)
    softBox(7.03, 7.29, .22, 2.52, 1.42, .14, '#c1ccd0', .19)
    softBox(7.54, 7.46, .36, 1.5, 1.08, 1.06, '#94aeb8', .12)
    for (let i = 0; i < 5; i++) {
      const z = .51 + i * .15
      box(7.55, 7.44, z, 1.48, 1.12, .046, '#647d88')
    }
    softBox(6.83, 7.2, 1.34, 2.92, 1.6, .22, '#57707a', .09)
    softBox(3.84, 6.81, 1.56, 8.57, 2.38, .235, '#cad8df', .2)
    softBox(3.89, 6.86, 1.795, 8.48, 2.28, .25, '#325366', .18, {top: '#4f6977'})
    softBox(4.01, 7.19, 2.045, 1.47, 1.62, .15, '#daebec', .29)
    softBox(4.04, 7.23, 2.195, 1.42, 1.54, .108, '#f7fcfa', .29, {
      lid: (_p, z) => mapTo([4.79, 8, z], [.73, 0, 0], [0, .86, 0], g => {
        const shade = g.createRadialGradient(0, 0, .15, 0, 0, 1)
        shade.addColorStop(0, '#34586f70'); shade.addColorStop(1, '#49707b00')
        disc(g, 0, 0, 1); g.fillStyle = shade; g.fill()
      }),
    })
    // The cloth hangs below the table edge. Project both the folds and the
    // stitched hem onto each visible side, including the foot of the bed.
    box(5.26, 6.68, 1.25, 7.27, 2.64, .95, '#348f89', {
      top: '#4ba398', bias: .5,
      face: (i, a, b, z0, z1, f) => {
        const dir = sub([...b, 0], [...a, 0]), w = len(dir) * 100
        mapTo([...a, z1], mul(norm(dir), .01), [0, 0, -.01], g => {
          const cloth = g.createLinearGradient(0, 0, 0, 95)
          cloth.addColorStop(0, tone('#6ebcb1', f))
          cloth.addColorStop(.075, tone('#449e95', f))
          cloth.addColorStop(1, tone('#317b79', f))
          g.fillStyle = cloth; g.fillRect(0, 0, w, 95)
          for (let j = 0; j < 8; j++) {
            const x = (.06 + j * .128 + Math.sin(j * 8) * .028) * w
            const shift = Math.sin(j * 5) * 14, start = 5 + 21 * Math.cos(j) ** 2
            const fold = g.createLinearGradient(x - 18, 0, x + 22, 0)
            fold.addColorStop(0, '#00353800'); fold.addColorStop(.37, '#083e4129')
            fold.addColorStop(.68, '#d4fff81f'); fold.addColorStop(1, '#f2fff900')
            g.fillStyle = fold
            g.beginPath(); g.moveTo(x - shift, start); g.lineTo(x - 18, 95); g.lineTo(x + 22, 95); g.fill()
          }
          line([0, 82], [w, 82], '#0c3a452e', 3, 'butt', g)
          line([0, 85], [w, 85], '#effff841', 2, 'butt', g)
        })
      },
      lid: (_p, z) => mapTo([5.26, 6.68, z], [.01, 0, 0], [0, .01, 0], g => {
        const shade = g.createLinearGradient(0, 0, 0, 264)
        shade.addColorStop(0, '#f7fffc22'); shade.addColorStop(.4, '#002f3c6e')
        shade.addColorStop(.77, '#002f3c68'); shade.addColorStop(1, '#b8f8ef28')
        g.fillStyle = shade; g.fillRect(0, 0, 727, 264)
        for (const y of [10, 254]) line([0, y], [727, y], '#ccf8e952', 2, 'butt', g)
      })
    })
  }

  // The drape is a continuous loft through shoulders, rib cage, hips, knees
  // and feet. Each cross-section is [distance, half-width, rise, centre dip].
  // The chest expands while the lower part stays in contact with the bed.
  const contours = [
    [5.06, .34, .28], [5.25, .744, .48], [5.47, 1, .61], [5.83, 1, .67],
    [6.17, .942, .692], [6.57, .895, .655], [7.06, .813, .572], [7.34, .844, .556],
    [7.41, .884, .61], [7.53, .882, .60], [8.15, .928, .61], [8.65, .9, .544],
    [8.98, .814, .484, .053], [9.47, .78, .456, .108], [9.85, .75, .524, .14],
    [10.15, .72, .464, .117], [10.66, .68, .343, .112], [11.12, .63, .298, .098],
    [11.38, .614, .38, .109], [11.66, .59, .526, .175], [11.84, .54, .435, .151],
    [11.95, .42, .15, .04], [12.04, .36, .01]
  ]
  function drape(T, br) {
    const sections = cam.s > 52 ? 16 : 10
    const base = '#51b4a7'
    const rings = contours.map(([x, w, h, dip = 0]) => {
      const lift = br * .028 * Math.max(0, 1 - Math.abs(x - 6.17))
      return Array.from({length: sections + 1}, (_, i) => {
        const a = i * PI / sections, u = Math.cos(a)
        const crease = Math.exp(-10 * (u * u)) * dip
        const z = 2.206 + (h + lift) * Math.sin(a) ** .76 - crease
        return { p: T(x, 8 + w * u, z) }
      })
    })
    const light = j => {
      const r = rings[j]
      if (r[0].s) return r
      const before = rings[Math.max(0, j - 1)], after = rings[Math.min(rings.length - 1, j + 1)]
      for (let i = 0; i <= sections; i++) {
        const v = r[i]
        const dx = sub(after[i].p, before[i].p), dy = sub(r[Math.min(i + 1, sections)].p, r[Math.max(0, i - 1)].p)
        const n = norm(cross(dy, dx))
        v.f = (.14 + .86 * lit(n)) * (1 - .18 * Math.exp(-7 * Math.max(0, v.p[2] - 2.2)))
        v.near = dot(n, V)
        v.s = Pv(v.p)
      }
      return r
    }
    // Short runs have independent depths, so the far end of the blanket
    // cannot cover a nearby instrument or the face of a sitting patient.
    function drawRun(start, end) {
      for (let k = start + 1; k <= end; k++) {
        const j = V[0] > 0 ? k : start + end + 1 - k, r = light(j), prev = light(j - 1)
        for (let i = sections; i > 0; i--) {
          const l = V[1] > 0 ? i : sections - i + 1
          const a = prev[l], b = r[l], c = r[l - 1], d = prev[l - 1]
          if (a.near + b.near + c.near + d.near < -.2) continue
          fill([a.s, b.s, c.s, d.s], surfaceShade(base, a, b, c, d))
        }
      }
      for (const j of [2, 8, 9, 17]) {
        if (j <= start || j > end) continue
        const r = rings[j]
        for (let i = 1; i <= sections; i++) {
          if (r[i].near < 0) continue
          line(r[i - 1].s, r[i].s, j === 9 ? '#00505247' : '#dcfff948', Math.max(.7, cam.s * .016))
        }
      }
    }
    for (const [start, end] of [[0, 7], [7, 12], [12, rings.length - 1]]) {
      const lower = [Infinity, Infinity, Infinity], upper = [-Infinity, -Infinity, -Infinity]
      for (let j = start; j <= end; j++) for (const {p} of rings[j]) {
        for (let k = 0; k < 3; k++) { lower[k] = Math.min(lower[k], p[k]); upper[k] = Math.max(upper[k], p[k]) }
      }
      put(lower, upper, () => drawRun(start, end), .07)
    }
  }
  // Interpolate vertex lighting along both projected diagonals. This keeps
  // the highlight continuous as the fabric turns towards the light.
  function surfaceShade(base, a, b, c, d) {
    const u = c.f - a.f, v = d.f - b.f, mid = (a.f + b.f + c.f + d.f) / 4
    const ux = c.s[0] - a.s[0], uy = c.s[1] - a.s[1]
    const vx = d.s[0] - b.s[0], vy = d.s[1] - b.s[1]
    const det = ux * vy - vx * uy
    if (Math.abs(det) < .1 || Math.abs(u) + Math.abs(v) < .023) return tone(base, mid)
    const dx = u * vy - v * uy, dy = ux * v - vx * u
    const k = det * .17 / (dx * dx + dy * dy)
    const x = (a.s[0] + b.s[0] + c.s[0] + d.s[0]) / 4
    const y = (a.s[1] + b.s[1] + c.s[1] + d.s[1]) / 4
    const g = ctx.createLinearGradient(x - dx * k, y - dy * k, x + dx * k, y + dy * k)
    g.addColorStop(0, tone(base, mid - .17))
    g.addColorStop(1, tone(base, mid + .17))
    return g
  }

  function patient() {
    const p = S.patient, br = breath()
    const sit = p.sit, ang = sit * .86
    const ca = Math.cos(ang), sa = Math.sin(ang)
    const T = (x, y, z) => x < 7.35 ? [7.35 + (x - 7.35) * ca + (z - 2.2) * sa * clamp((7.35 - x) / 1.12), y,
      2.2 - (x - 7.35) * sa + (z - 2.2) * mix(1, ca, clamp((7.35 - x) / .98))] : [x, y, z]
    table()
    drape(T, br)
    const head = T(4.78, 8, 2.773 + sit * .12)
    const r = .535, lying = sit < .5
    segment(T(5.14, 8, 2.64), T(5.42, 8, 2.535), .218, .248, patientSkin, '', -1.09)
    const a = ang + .29 * (1 - sit) + p.nod
    const up = [-Math.cos(a), 0, Math.sin(a)], ahead = [Math.sin(a), 0, Math.cos(a)]
    const turn = .32 + .16 * sit + p.look
    put(sub(head, [r, r, r]), add(head, [r, r, r]), () => {
      const az = Math.atan2(-V[1], dot(V, ahead)) + turn
      const pitch = dot(V, up)
      const tilt = Math.atan2(up[0] * cs, up[2] * cp - up[0] * sn * sp)
      figures.patientHead(Pv(head), cam.s * r, az, pitch, tilt, patientSkin, p.eyes, p.mask, site !== SITES.head)
    }, .34)
    // The port sits on the mask, a little below the face's equator. Retract
    // the elbow to the machine before the patient sits up to wave.
    const normal = add(mul(ahead, Math.cos(turn)), [0, Math.sin(turn), 0])
    const seal = add(head, mul(add(mul(up, -.34), mul(normal, 1.025)), r))
    breathingCircuit(seal, normal, p.mask)
    patientArm(T, sit, p.raise, p.wave, p.twitch)

    // the operating site
    if (lying) {
      if (phase !== 'idle') operatingSite()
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
  const ink = document.createElement('canvas').getContext('2d')
  ink.canvas.width = 400
  ink.canvas.height = 256
  function operatingSite() {
    const c = at(0, 0, .009), k = .01 * site.s
    if (site.window) return decal(c, site.u, k, site.s, woundArt, .47)
    const extent = [site.s, site.s, 0]
    put(sub(c, extent), add(c, extent), () => {
      const across = [-k, 0, 0]
      if (site === SITES.arm) return mapTo(c, [0, k, -.1 * k], across, woundArt)
      // Wrap a single drawing around the forehead in narrow tangent strips.
      ink.setTransform(2, 0, 0, 2, 200, 128)
      ink.clearRect(-100, -64, 200, 128)
      woundArt(ink)
      for (let u = -100; u < 100; u += 10) {
        const a = at(u, 0, .009), step = mul(sub(at(u + 10, 0, .009), a), .1)
        if (V[2] * step[1] <= V[1] * step[2]) continue
        mapTo(a, step, across, g => g.drawImage(ink.canvas, (u + 100) * 2, 0, 20, 256, 0, -64, 10.35, 128))
      }
    }, .47)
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
  function breathingCircuit(mask, normal, retract) {
    const socket = [2.345, 8.63, 2.58]
    const low = [3.435, 8.38, 2.14 + .19 * retract]
    const start = mixP(mask, [3.14, 8.39, 2.74], retract)
    const elbow = add(start, mul(normal, .11))
    const bend = add(elbow, [.09, .077, -.024])
    const junction = mixP([4.18, 8.833, 2.46], [3.725, 8.31, 2.73], retract)
    const hose = { rib: true, alpha: .98 }
    cable(socket, [2.69, 8.25, 2.62], [3.11, 8.05, 2.06], low, .057, '#96ccdf', hose)
    cable(low, [3.72, 8.61, 2.25], add(junction, [-.33, -.055, -.15]), junction, .057, '#96ccdf', hose)
    cable(junction, add(junction, [.46, .197, .15]), add(bend, [.25, .73 - .5 * retract, -.36]), bend,
      .057, '#96ccdf', { ...hose, bias: .48 })
    group(() => {
      rod(start, elbow, .081, '#71c5bd')
      rod(elbow, bend, .079, '#e0f1f0', { bias: .07 })
      ball(elbow, .08, '#e7f4f6', { bias: .15 })
    }, .66)
  }
  // Attach artwork to any upright face, independent of the object's rotation.
  // Rounded boxes have four curved corners, so their long faces are 4, 9, 14, 19.
  function surface(a, b, bottom, top, w, h, draw) {
    mapTo([a[0], a[1], top], [(b[0] - a[0]) / w, (b[1] - a[1]) / w, 0], [0, 0, (bottom - top) / h], draw)
  }
  function wheel(x, y, radius = .093) {
    const hub = [x, y, radius]
    ball(hub, radius, '#354b57', { paint: (s, r) => {
      paint.oval(s[0], s[1], .55 * r, .55 * r, '#a3bfca')
      paint.oval(s[0], s[1], .235 * r, .235 * r, '#426073')
    } })
    rod(add(hub, [0, 0, radius * .8]), add(hub, [0, 0, radius * 1.58]), radius * .46, '#8daab4')
  }
  function rollingStand(x, y, radius, z, pole = .052) {
    shadow(x, y, radius * 1.6, radius * 1.6, .28)
    group(() => {
      for (let i = 0; i < 5; i++) {
        const a = TAU * i / 5, u = x + radius * Math.cos(a), v = y + radius * Math.sin(a)
        wheel(u, v, .073)
        rod([x, y, .253], [u, v, .18], .054, '#9eb7c2')
      }
      cyl(x, y, .175, .138, .181, '#6c8894')
    })
    group(() => {
      cyl(x, y, .26, pole * 1.38, z * .44, '#96b0be')
      cyl(x, y, z * .44 + .26, pole, z * .56 - .26, '#cddfe7')
      cyl(x, y, z * .44 + .215, pole * 1.67, .11, '#375965', { bias: .25 })
      cyl(x, y, z * .44 + .237, pole * 1.71, .027, '#6ad2bf', { bias: .33 })
    })
  }
  let heartPhase = 0
  function patientMonitor() {
    shadow(1.6, 9.39, 1.48, 1.54, .29)
    group(() => {
      for (const x of [1.04, 2.14]) for (const y of [8.71, 10.03]) wheel(x, y, .107)
      softBox(.77, 8.49, .245, 1.62, 1.81, .13, '#7b96a3', .1)
    })
    softBox(.83, 8.54, .375, 1.48, 1.71, 2.295, '#daeaed', .092, {
      face(i, a, b, z0, z1, f) {
        if (i === 4) surface(a, b, z0, z1, 144, 232, () => equipment.anaesthesia(f, breath()))
        if (i === 9) surface(a, b, z0, z1, 136, 232, equipment.cartSide)
      }
    })
    softBox(.764, 8.48, 2.67, 1.632, 1.83, .135, '#a3c0ca', .12, { top: '#e2eff1' })
    // Reservoir, intake valve and adjacent gas cylinders.
    for (let j = 0; j < 2; j++) {
      const y = 8.69 + .345 * j, col = j ? '#d2e4eb' : '#477ac2'
      shadow(2.49, y, .32, .33, .26)
      group(() => {
        cyl(2.49, y, .042, .159, 1.35, col)
        ball([2.49, y, 1.39], .158, col)
        cyl(2.49, y, 1.51, .069, .134, '#caccbb')
        rod([2.437, y, 1.64], [2.555, y, 1.64], .033, '#506a75')
        cyl(2.49, y, 1.102, .163, .143, j ? '#2e9078' : '#d9f4fd', { noTop: true, bias: .31 })
      })
    }
    const bag = .135 * (1 + .36 * breath())
    cable([2.29, 8.62, 2.68], [2.45, 8.44, 2.66], [2.55, 8.4, 2.6], [2.55, 8.4, 2.46], .047, '#8fc3e0')
    segment([2.55, 8.4, 2.39], [2.55, 8.4, 2.13], bag * .75, bag, '#2a5665')
    ball([2.345, 8.63, 2.58], .089, '#719ba5')
    group(() => {
      rod([1.52, 9.04, 2.8], [1.52, 9.33, 3.43], .095, '#96b5c2')
      cyl(1.52, 9.04, 2.806, .216, .049, '#507080')
      rod([1.12, 9.04, 3.2], [1.97, 9.04, 3.2], .062, '#597582')
    })
    const m = S.monitor, fraction = clamp(clockLeft / clockTotal)
    const rate = Math.round(72 + (clockOn ? (1 - fraction) ** 2 * 54 : 0) + (m.alarm ? 40 : 0))
    if (held == null) heartPhase = (heartPhase + dt * rate / 60) % 1
    const footer = { idle: phase === 'idle', remaining: clockOn ? clockLeft : null, fraction }
    box(.625, 9.208, 3.135, 1.79, .237, 1.31, '#7693a1', {
      r: -PI / 4, top: '#b0c8cf',
      face(i, a, b, z0, z1) {
        if (i === 2) surface(a, b, z0, z1, 300, 220, () =>
          equipment.monitor(m, rate, heartPhase, now / 1000, footer))
      }
    })
    rod([1.15, 9.62, 4.46], [1.38, 9.39, 4.46], .039,
      m.alarm || clockOn && clockLeft < 7 ? '#ff5770' : '#38cfaa', { bias: .2 })
  }
  function ivStand() {
    const [x, y, z] = IV
    rollingStand(x, y, .555, z)
    group(() => {
      rod(IV, add(IV, [.37, 0, 0]), .033, '#b7cdd7')
      rod(IV, add(IV, [-.26, 0, 0]), .033, '#b7cdd7')
      for (const d of [-.26, .37]) ball(add(IV, [d, 0, 0]), .046, '#47677a')
      ball(IV, .068, '#41a897')
    })
    const d = .28 * Math.SQRT1_2
    const top = [drip[0], drip[1], z]
    const a = add(top, [-d, d, 0]), b = add(top, [d, -d, 0])
    put([a[0], b[1], drip[2]], [b[0], a[1], z], () => {
      const [l, r] = faces([1, 1, 0]) ? [a, b] : [b, a]
      surface(l, r, drip[2], z, 56, 112, () => equipment.ivBag((now / 876) % 1))
    }, .24)
  }
  function instruments() {
    rollingStand(13.25, 6.65, .55, 2.884, .066)
    const shift = S.tray ? Math.sin(now / 18) * S.tray : 0
    group(() => {
      rod([13.25, 6.65, 2.86], [12.15, 6.65, 2.86], .078, '#b4c8ce')
      softBox(11.41 + shift, 6.01, 2.93, 2.01, 1.28, .086, '#92aeb8', .11)
      softBox(11.365 + shift, 5.97, 3.016, 2.09, 1.362, .063, '#e0eaed', .116, {
        lid: (_pts, z) => mapTo([11.405 + shift, 6.0, z], [.01, 0, 0], [0, .01, 0], () => equipment.tray(S.taken))
      })
    })
  }
  function cupboard() {
    shadow(13.85, 1.13, 2.42, 1.67, .28)
    group(() => {
      softBox(12.28, .23, 0, 3.39, 1.554, .192, '#476881', .11)
      softBox(12.167, .181, .18, 3.627, 1.622, 1.885, '#6396b4', .072, {
        face(i, a, b, z0, z1, f) {
          if (i === 9) surface(a, b, z0, z1, 353, 192, () => equipment.cupboardsBelow(f))
        }
      })
      softBox(12.086, .16, 2.065, 3.796, 1.743, .122, '#d2e2e9', .103, {
        top: '#eff7f9',
        lid: (_pts, z) => mapTo([12.142, .249, z], [.01, 0, 0], [0, .01, 0], equipment.basin)
      })
    })
    // Tap with two controls over a stainless scrub basin.
    group(() => {
      const base = [13.2, .45, 2.19], top = [13.2, .46, 2.631]
      cyl(base[0], base[1], base[2], .108, .057, '#87a4b2')
      rod(add(base, [0, 0, .043]), top, .052, '#bdd2df')
      cable(top, [13.2, .47, 3.09], [13.2, 1.079, 3.06], [13.2, 1.079, 2.656], .053, '#c8dbe5')
      cyl(13.2, 1.079, 2.57, .073, .115, '#7594a0', { top: '#9eb6c5', bias: .3 })
      for (const x of [12.914, 13.473]) {
        cyl(x, .45, 2.19, .068, .141, '#9eb8c6', { top: x < 13 ? '#df7e7a' : '#5086cd' })
        rod([x, .45, 2.303], [x, .642, 2.303], .037, '#d5e4ec')
      }
    })
    group(() => {
      for (let j = 0; j < 3; j++) {
        const x = 14.66 + j * .427, z = 2.186, h = j % 2 ? .358 : .52
        const colour = ['#00a69e', '#669eac', '#6e8dc9'][j]
        cyl(x, .693, z, .172, h, '#dce9f0')
        cyl(x, .693, z + .084, .176, h * .43, colour, { noTop: true, bias: .195 })
        cyl(x, .693, z + h, .104, .093, colour, { bias: .4 })
      }
    })
    // The upper cupboard floats clear of the worktop.
    softBox(12.16, .022, 3.04, 3.61, .593, 1.673, '#dfeaed', .054, {
      top: '#f9fcff',
      face(i, a, b, z0, z1) {
        if (i === 9) surface(a, b, z0, z1, 354, 170, equipment.cupboard)
      }
    })
  }

  function disposalBins() {
    for (const [y, red] of [[7.386, false], [8.405, true]]) {
      const x = 15.06, h = red ? .95 : 1.13, colour = red ? '#e2555d' : '#efb832'
      shadow(x, y, .78, .75, .37)
      group(() => {
        softBox(x - .352, y - .352, .05, .704, .704, h, colour, .093, {
          face(i, a, b, z0, z1) {
            if (i === 4 || i === 9) surface(a, b, z0, z1, 78, 113, () => equipment.disposal(red ? 'SHARPS' : 'WASTE', red))
          }
        })
        softBox(x - .393, y - .393, h + .037, .786, .786, .114, red ? '#fac659' : '#d3961a', .108)
        softBox(x - .262, y - .19, h + .154, .524, .38, .052, red ? '#c73e48' : '#f5c554', .089)
        if (red) softBox(x - .19, y - .088, h + .206, .38, .176, .02, '#654557', .068)
        else rod([x - .117, y, h + .209], [x + .117, y, h + .209], .042, '#a16b24')
        box(x - .126, y + .349, .077, .252, .109, .059, '#455963', { bias: .5 })
      })
    }
  }
  function stool() {
    const x = 3.16, y = 14.49
    rollingStand(x, y, .67, 1.305, .081)
    group(() => {
      cyl(x, y, 1.27, .565, .144, '#677f92')
      cyl(x, y, 1.414, .623, .216, '#388e8d', { top: '#5fb6af' })
      cyl(x, y, 1.63, .58, .061, '#4ea8a1', {
        lid: (x, y, z) => mapTo([x, y, z], [.01, 0, 0], [0, .01, 0], () => {
          paint.oval(0, 0, 57, 57, paint.velvet('#55aba6', 10, -12, 81), '#94d4c8', 1.8)
          paint.oval(0, 0, 48, 48, null, '#1c77758a', 1.4)
        })
      })
      rod([x, y, 1.271], [x + .63, y, 1.209], .031, '#5d8994')
      rod([x + .56, y, 1.219], [x + .72, y, 1.194], .061, '#234c5d')
    })
  }
  function linens() {
    const x = 10.25, y = 14.017
    shadow(x, y, 1.99, 1.18, .28)
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const px = x + i * 1.045, py = y + j * .58
      group(() => {
        wheel(px, py, .107)
        cyl(px, py, .226, .056, 1.66, '#9cb9c9', { top: '#466678' })
        cyl(px, py, 1.851, .068, .096, '#407582')
      })
    }
    for (const z of [.338, 1.43]) {
      group(() => {
        softBox(x - 1.144, y - .658, z, 2.288, 1.316, .097, '#9ebcc2', .134, { top: '#ebf5f8' })
        softBox(x - 1.165, y - .681, z + .094, 2.33, 1.362, .113, '#6595a9', .136, { top: '#d5e4ec' })
      })
    }
    group(() => {
      softBox(x - .892, y - .486, .546, 1.26, .947, .674, '#db6469', .101, {
        top: '#f78379',
        face(i, a, b, z0, z1) {
          if (i === 4 || i === 9) surface(a, b, z0, z1, 132, 65, equipment.firstAidCase)
        }
      })
      softBox(x + .394, y - .483, .553, .521, .959, .65, '#608eba', .044)
    })
    group(() => {
      for (let i = 0; i < 3; i++) {
        const h = 1.642 + i * .165, colour = i === 1 ? '#689dcc' : '#50ada7'
        softBox(x - .942 + .034 * i, y - .49 + .028 * i, h, 1.11, .93, .16, colour, .156, { top: i === 1 ? '#91b7de' : '#78cbc0' })
      }
    })
    for (const j of [-1, 1]) {
      const px = x + .626, py = y + j * .227
      cyl(px, py, 1.638, .208, .435, '#f4f8fa', {
        lid: (x, y, z) => mapTo([x, y, z], [.01, 0, 0], [0, .01, 0], () => {
          paint.oval(0, 0, 13, 13, '#f4f8fa', '#96b6bd', 1.65)
          paint.oval(0, 0, 6, 6, '#87a6b8')
        })
      })
    }
    group(() => {
      const rail = x - 1.371
      for (const j of [-1, 1]) rod([x - 1.045, y + j * .58, 1.809], [rail, y + j * .58, 2.021], .051, '#afcad1')
      rod([rail, y - .58, 2.021], [rail, y + .58, 2.021], .073, '#386875')
    })
  }
  function furniture() {
    patientMonitor()
    ivStand()
    instruments()
    cupboard()
    disposalBins()
    stool()
    linens()
    consoleStation()
    lamp()
    microscope()
    if (S.robot && S.robot.drop > 0) robot()
  }
  // A stereo viewing hood, two grips and a foot switch for the robotic case.
  function consoleStation() {
    const x = CONSOLE[0], active = !!S.robot
    const status = active ? '#70ffe0' : '#edb637'
    shadow(x, 3.03, 1.85, 1.33, .29)
    group(() => {
      softBox(x - 1, 2.05, .035, 2, 1.34, .197, '#426176', .207)
      softBox(x - .858, 2.15, .233, 1.716, 1.09, .28, '#c6d8e1', .164)
      softBox(x - .664, 2.204, .515, 1.328, .888, 2.675, '#cedfe8', .139, {
        face(i, a, b, z0, z1) {
          if (i !== 4 && i !== 9) return
          surface(a, b, z0, z1, 110, 247, () => {
            paint.panel(8, 12, 94, 214, 12, '#426177')
            for (let j = 0; j < 6; j++) paint.panel(26, 146 + 10 * j, 58, 4, 2, '#16384e')
            paint.panel(33, 119, 44, 7, 3, status)
          })
        }
      })
      softBox(x - .89, 2.08, 2.989, 1.78, 1.079, .31, '#3f5f75', .15)
    })
    group(() => {
      softBox(x - 1.05, 2.936, 2.178, 2.1, .779, .154, '#d7e4ea', .173)
      softBox(x - .99, 3.419, 2.333, 1.98, .372, .123, '#315064', .091)
      for (const side of [-1, 1]) {
        const base = [x + .778 * side, 3.16, 2.378]
        const lever = [x + side * .34, 3.498, 2.925]
        rod(base, lever, .067, '#95b3c5')
        ball(lever, .109, '#365769')
        rod(lever, add(lever, [0, 0, .165]), .055, status)
      }
    })
    group(() => {
      softBox(x - .893, 2.113, 3.205, 1.786, 1.13, .905, '#eef3f5', .154, {
        face(i, a, b, z0, z1) {
          if (i !== 4 && i !== 14) return
          surface(a, b, z0, z1, 82, 90, () => {
            paint.panel(11, 9, 61, 72, 9, '#32546a')
            paint.oval(41, 43, 19, 19, '#213d50', status, 4)
            paint.label('H', 41, 52, 24, '#e5faff', 'center')
            paint.panel(25, 70, 33, 3, 1.5, status)
          })
        }
      })
      softBox(x - .921, 2.085, 4.11, 1.842, 1.18, .101, '#e9a62f', .19)
      softBox(x - .848, 2.108, 4.211, 1.696, 1.098, .117, '#eff6f8', .16)
      softBox(x - .704, 3.114, 3.31, 1.408, .366, .71, '#284254', .094, {
        bias: .52,
        face(i, a, b, z0, z1) {
          if (i !== 9) return
          surface(a, b, z0, z1, 122, 72, () => {
            for (const dx of [33, 89]) {
              paint.oval(dx, 34, 23, 23, '#102738', '#5387a1', 3)
              paint.oval(dx, 34, 13, 13, active ? '#5cf6d9' : '#40718b', '#9bd7d7', 2)
              paint.oval(dx - 4, 27, 4, 4, '#ffffffbe')
            }
          })
        }
      })
    })
    for (const side of [-1, 1]) softBox(x + side * .316 - .18, 3.38, .024, .36, .489, .129, '#435a6d', .035)
  }

  function joint(p, r, colour) {
    ball(p, r, '#365366', {
      bias: .33,
      paint: ([x, y], radius) => {
        paint.oval(x, y, radius * .785, radius * .785, colour, '#b5d3dd', radius * .092)
        paint.oval(x, y, radius * .428, radius * .428, '#264458')
        paint.oval(x - radius * .065, y - radius * .098, radius * .226, radius * .226, '#dff5fd')
      }
    })
  }
  function link(a, b, radius, colour, trim = '#47979b') {
    group(() => {
      rod(a, b, radius, colour)
      rod(mixP(a, b, .16), mixP(a, b, .84), radius * 1.12, colour, { bias: .4 })
      for (const l of [.147, .829]) {
        rod(mixP(a, b, l), mixP(a, b, l + .027), radius * 1.155, trim, { cap: 'butt', bias: 1.2 })
      }
    })
  }
  function lamp() {
    const k = reducedMotion.matches || held != null ? 1 : 1 - Math.exp(-dt * 5)
    const side = phase !== 'idle' && site === SITES.arm
    const off = side ? [1.45, -1, 4.68] : [.04, 1.01, 3.98]
    if (free?.phase === 'operating') off[2] += .63
    const park = S.robot ? inOut(span(S.robot.t, 0, 940)) * (1 - inOut(span(S.robot.t, 6000, 7050))) : S.scope
    const aim = mixP(add(S.lamp, off), [1.47, 1.92, 5.5], park)
    for (let i = 0; i < 3; i++) {
      lampAim[i] += (S.lamp[i] - lampAim[i]) * k
      lampHead[i] += (aim[i] - lampHead[i]) * k
    }
    lampPower += (S.lampOn * (1 - park) - lampPower) * k

    // A counterbalanced swing arm, attached to the back wall. Its shoulder
    // and elbow stay above the team's sight line as it tracks the field.
    const foot = [.3, .3, 4.98], pivot = [1.13, 1.13, 6.09]
    softBox(.016, .016, 4.37, .5, .5, 1.02, '#aac6cf', .08)
    ball(foot, .253, '#496779')
    link(foot, pivot, .16, '#d6e2e8')
    const n = norm(sub(lampHead, lampAim))
    const top = add(lampHead, mul(n, .378))
    const rail = (top[0] + top[1]) * .295 + .44
    const elbow = [rail, rail + .26, mix(pivot[2], top[2], .57) + .68]
    link(pivot, elbow, .126, '#d8e6e9')
    link(elbow, top, .106, '#e3edf0')
    for (const joint of [pivot, elbow]) {
      ball(joint, .218, '#587983', { bias: .2 })
      ball(add(joint, [0, .087, .084]), .157, '#c8dee1', { bias: .4 })
    }

    const u = norm(cross([0, 1, 0], n)), v = cross(n, u)
    const [x, y, z] = lampHead
    const ring = [x, y, z - .118]
    group(() => {
      rod(add(ring, [0, 0, -.32]), ring, .07, '#70b9bf')
      cyl(x, y, z - .148, .725, .075, '#86c6c5', { top: '#d0efed', shade: 1.1 })
      cyl(x, y, z - .072, .764, .108, '#b4c9d2', { top: '#9bb5c1', bias: .1 })
      put([x - .9, y - .9, z - .2], [x + .9, y + .9, z + .2], () => {
        mapTo(add(lampHead, mul(n, .069)), mul(u, .01), mul(v, .01),
          () => equipment.lamp(lampPower, cam.s > 36))
      }, .37)
      rod(add(lampHead, mul(n, .089)), top, .123, '#95b0ba', { bias: .64 })
      ball(top, .161, '#3b7885', { bias: .73 })
    }, 1)
  }
  function lampLight() {
    if (lampPower < .02) return
    const head = add(lampHead, [0, 0, -.13]), target = lampAim
    // the beam is the convex hull of the lamp rim and the pool of light on the patient
    const pts = []
    for (let i = 0; i < 20; i++) {
      const a = TAU * i / 20
      pts.push(P(head[0] + Math.cos(a) * .7, head[1] + Math.sin(a) * .7, head[2]))
      pts.push(P(target[0] + Math.cos(a) * 1.05, target[1] + Math.sin(a) * 1.05, target[2]))
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'
    const boost = 1 + (night ? 1.7 : 0) + (1 - S.light) * 2
    const hs = Pv(head), ts = Pv(target)
    const g = ctx.createLinearGradient(hs[0], hs[1], ts[0], ts[1])
    g.addColorStop(0, 'rgba(255,248,225,' + .066 * lampPower * boost + ')'); g.addColorStop(1, 'rgba(255,248,225,' + .02 * lampPower * boost + ')')
    path(convex(pts)); ctx.fillStyle = g; ctx.fill()
    mapTo(target, [1.25, 0, 0], [0, 1.25, 0], q => {
      const gr = q.createRadialGradient(0, 0, 0, 0, 0, 1)
      gr.addColorStop(0, 'rgba(255,246,214,' + Math.min(.6, .144 * lampPower * boost) + ')'); gr.addColorStop(1, 'rgba(255,246,214,0)')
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
    const height = mix(4.02, 6.1, k)
    const col = [mix(site === SITES.arm ? 4.48 : 3.6, base[0], k), mix(site === SITES.arm ? 13.62 : 2.35, base[1], k)]
    const top = [col[0], col[1], height]
    rollingStand(col[0], col[1], .603, height, .11)
    cyl(col[0], col[1], height - .4, .143, .3, '#d5e8ed')
    // parked: pointing away from the table; deployed: over the site
    const parked = Math.atan2(col[1] - 8, col[0] - 8) + .4
    const want = Math.atan2(site.p[1] - col[1], site.p[0] - col[0])
    let da = want - parked; da = Math.atan2(Math.sin(da), Math.cos(da))
    const a = parked + da * k, reach = mix(1.05, Math.hypot(site.p[0] - col[0], site.p[1] - col[1]), k)
    const end = [col[0] + Math.cos(a) * reach, col[1] + Math.sin(a) * reach, height]
    const hinge = add(mixP(top, end, .47), [-.17, .08, .47])
    link(top, hinge, .102, '#d0e2ec', '#8366ba')
    link(hinge, end, .087, '#f4f8ff', '#8366ba')
    joint(top, .187, '#8d6ccb')
    joint(hinge, .171, '#6848a1')
    joint(end, .144, '#9679cf')
    const optic = add(end, [0, 0, -1.2 + .2 * (1 - k)])
    rod(end, add(optic, [0, 0, .35]), .07, '#c9d2d5')
    box(optic[0] - .35, optic[1] - .25, optic[2] - .1, .7, .5, .55, '#e8edef', { r: a })
    cyl(optic[0], optic[1], optic[2] - .4, .14, .32, '#3a464c', { n: 10 })
    const eye = [optic[0] - Math.cos(a) * .3, optic[1] - Math.sin(a) * .3, optic[2] + .25]
    cyl(optic[0], optic[1], optic[2] - .273, .166, .074, '#75cced')
    for (const side of [-.13, .13]) {
      const start = add(eye, [side * Math.sin(a), -side * Math.cos(a), 0])
      const end = add(start, [-Math.cos(a) * .36, -Math.sin(a) * .36, .14])
      rod(start, end, .079, '#a2becc')
      ball(end, .102, '#263c50')
    }
  }
  function robot() {
    const R = S.robot, hz = mix(12, site.p[2] + 3.2, R.drop)
    const [x, y] = site.p, hub = [x, y, hz]
    const gold = '#f1ae31', mint = '#65eecf'
    group(() => {
      cyl(x, y, hz + .26, .235, 9, '#8ba8bb')
      cyl(x, y, hz + .865, .342, 6.2, '#dfebef')
      cyl(x, y, hz + .781, .365, .119, '#355166')
      cyl(x, y, hz + .921, .354, .097, gold)
    })
    group(() => {
      cyl(x, y, hz - .488, .561, .2, '#244355')
      cyl(x, y, hz - .34, .765, .125, mint, { shade: 1.14 })
      cyl(x, y, hz - .237, .923, .22, '#456275')
      cyl(x, y, hz - .05, .956, .358, '#ecf5f8', {
        lid: (a, b, z) => mapTo([a, b, z], [.01, 0, 0], [0, .01, 0], () => {
          paint.oval(0, 0, 85, 85, '#d7e5ed', '#b8ced9', 4)
          paint.oval(0, 0, 60, 60, '#35586b', gold, 8)
          paint.oval(0, 0, 47, 47, '#95b1bf', '#f9fcff', 4)
          for (let j = 0; j < 16; j++) {
            ctx.rotate(PI / 8)
            paint.panel(-5, -83, 10, 14, 4, j % 4 === 0 ? mint : '#638a9f')
          }
        })
      })
    })
    for (let k = 0; k < 4; k++) {
      const u = R.unfold[k], angle = PI / 4 + k * PI / 2
      const a = Math.cos(angle), b = Math.sin(angle)
      const d = [a * site.u[0] - b * site.u[1], a * site.u[1] + b * site.u[0], 0]
      const shoulder = add(hub, add(mul(d, .842), [0, 0, -.096]))
      const elbow = add(shoulder, add(mul(d, .51 + u * .834), [0, 0, .485 - .852 * u]))
      const tip = at(a * 60, b * 38, .079 + .044 * Math.sin(R.t / 201 + k))
      const parked = add(shoulder, [0, 0, -.552])
      const wrist = mixP(parked, add(tip, add(mul(d, .66), [0, 0, 1.13])), u)
      const end = mixP(add(parked, [0, 0, -.399]), tip, u)
      link(shoulder, elbow, .162, '#dfeef5', gold)
      link(elbow, wrist, .122, '#f0f6f8', '#40718c')
      joint(shoulder, .239, gold)
      joint(elbow, .234, gold)
      joint(wrist, .166, mint)
      group(() => {
        rod(wrist, end, .039, '#3a5263')
        rod(mixP(wrist, end, .15), mixP(wrist, end, .55), .074, '#a2c1cb')
        rod(mixP(wrist, end, .59), mixP(wrist, end, .67), .066, gold)
        ball(end, .052, S.lasers ? '#fff2b8' : '#d1e6e6', { bias: .3 })
      })
      R['tip' + k] = end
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
      drawPrism(pts, 0, WALL_H, '#a8c4cd', { flat: true, top: '#eef9fb' }, back)
      const f = .68 + .31 * lit([w.n[0], w.n[1], 0])
      mapTo([w.o[0] + w.n[0] * .005, w.o[1] + w.n[1] * .005, WALL_H], [w.d[0] * .01, w.d[1] * .01, 0], [0, 0, -.01], g => {
        const T = (c, a = 1) => tone(c, f, a)
        room.panels(T)
        w.art(g, T)
      }, back)
    }
  }
  function wallStubs() {
    for (const w of WALLS) {
      if (faces([w.n[0], w.n[1], 0])) continue
      const [pts] = wallSlab(w, .41)
      prism(pts, 0, .41, '#c2d6da', { flat: true, top: '#effbfa' })
    }
  }
  function drawFloor() {
    if (free?.phase !== 'operating') {
      // The cutaway is a physical miniature, casting a short contact shadow
      // and a soft, wider penumbra on the page below.
      back.save()
      back.shadowColor = '#1a485c55'
      back.shadowBlur = cam.s * dpr * 1.26
      back.shadowOffsetY = cam.s * dpr * .55
      fill([P(0, 0, -.38), P(16, 0, -.38), P(16, 16, -.38), P(0, 16, -.38)], '#72959d', false, back)
      back.shadowColor = '#12344766'
      back.shadowBlur = cam.s * dpr * .48
      back.shadowOffsetY = cam.s * dpr * .22
      back.fill()
      back.restore()
    }
    const base = [[-.3, -.3], [16.3, -.3], [16.3, 16.3], [-.3, 16.3]]
    drawPrism(base, -.53, -.39, '#587780', { flat: true, noTop: true }, back)
    drawPrism(base, -.39, 0, '#9bb6be', { flat: true, top: '#e1ebee' }, back)
    mapTo([0, 0, .002], [.01, 0, 0], [0, .01, 0], room.floor, back)
  }
  function leftWall(g, T) {
    room.left(T, phase !== 'idle', rows, new Date())
  }
  function backWall(g, T) {
    room.back(T, film, S.cheer, now)
  }
  function rightWall(g, T) {
    g.fillStyle = T('#ffffff'); rr(g, 300, 90, 220, 290, 10); g.fill()
    g.fillStyle = T('#2f8f83'); g.font = '800 26px ' + FONT; g.fillText('WASH', 330, 140); g.fillText('HANDS', 330, 172)
    g.strokeStyle = T('#2f8f83'); g.lineWidth = 6
    for (let i = 0; i < 3; i++) { disc(g, 380 + i * 34, 260, 18); g.stroke() }
    room.gasRail(T, 800, 240)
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
    const gap = mix(R * .32, 0, inOut(span(t, 1300, 1700))), th = R * .29
    const vessel = g.createLinearGradient(cx, cy - th / 2, cx, cy + th / 2)
    vessel.addColorStop(0, '#8c1d32'); vessel.addColorStop(.24, '#ff8583')
    vessel.addColorStop(.54, '#dc3f53'); vessel.addColorStop(1, '#841831')
    for (const s of [-1, 1]) {
      const x0 = cx + s * R * 1.2, x1 = cx + s * gap / 2
      g.fillStyle = vessel; g.fillRect(Math.min(x0, x1), cy - th / 2, Math.abs(x1 - x0), th)
      if (gap > 2) { g.fillStyle = '#6e1424'; g.beginPath(); g.ellipse(x1, cy, th * .2, th / 2, 0, 0, TAU); g.fill() }
    }
    const stitches = clamp((t - 1700) / 210, 0, 8)
    g.strokeStyle = '#213fa1'; g.lineWidth = Math.max(1.5, R * .018); g.lineCap = 'round'
    for (let i = 0; i < stitches; i++) {
      const s = i % 2 === 0 ? -1 : 1, x = cx + (Math.floor(i / 2) - 1.5) * th * .3, y = cy + s * th / 2
      const p = outC(clamp(stitches - i))
      g.beginPath(); g.moveTo(x - th * .1, y + th * .18 * s)
      g.quadraticCurveTo(x + th * (.7 - .65 * p), y - s * th * (1 - p), x + th * .09, y - s * th * .23)
      g.stroke()
      g.fillStyle = '#1f378a'; disc(g, x - th * .1, y + th * .18 * s, th * .056); g.fill()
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
    // Eight indicators light up in time with the stitches.
    ctx.save()
    ctx.lineWidth = 3
    for (let i = 0; i < 8; i++) {
      const a = PI * (1.16 + .085 * i)
      ctx.strokeStyle = stitches === 8 ? '#5affce' : i < Math.floor(stitches) ? '#c6a5ff' : '#53616e'
      ctx.beginPath(); ctx.arc(cx, cy, R + 5, a + .023, a + .24); ctx.stroke()
    }
    ctx.restore()
  }
  function lasers() {
    const R = S.robot
    if (!R || S.lasers <= 0) return
    const c = Pv(at(-68 + 136 * S.wound.cut, 0, .021))
    ctx.save(); ctx.globalCompositeOperation = 'lighter'
    for (let k = 0; k < 4; k++) {
      if (!R['tip' + k]) continue
      const s = Pv(R['tip' + k]), fl = .86 + .14 * Math.sin(now / 84 + k)
      line(s, c, 'rgba(255,90,70,' + .35 * S.lasers * fl + ')', 6)
      line(s, c, 'rgba(255,230,190,' + .9 * S.lasers * fl + ')', 1.6)
    }
    const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 40)
    g.addColorStop(0, 'rgba(255,240,200,' + .9 * S.lasers + ')'); g.addColorStop(1, 'rgba(255,120,80,0)')
    ctx.fillStyle = g; disc(ctx, c[0], c[1], 40); ctx.fill()
    ctx.restore()
  }

  // ---------- frame ----------
  let dt = 0, last = performance.now(), dirty = true, backdropKey = ''
  const resetBackdrop = () => { dirty = true; backdropKey = '' }
  document.fonts?.ready.then(resetBackdrop)
  reducedMotion.addEventListener('change', resetBackdrop)
  function update(ts) {
    dt = clamp((ts - last) / 1000, 0, .09); last = ts; now = ts
    S = fresh()
    let t = 0
    if (act) {
      t = held ?? warp(act.def, now - act.t0)
      actT = t
      if (held == null) {
        while (act.cue < act.def.cues.length && act.def.cues[act.cue][0] <= t) {
          const cue = act.def.cues[act.cue++][1]
          api.onSound?.(cue); api.onCue?.(cue)
        }
        while (act.fx < act.def.fx.length && act.def.fx[act.fx][0] <= t) act.def.fx[act.fx++][1]()
      }
      act.def.pose(t, S)
      // During any procedure the room dims and the lamp pools on the table in the tier colour.
      if (ACTS.includes(act.def)) {
        const env = smooth(span(t, 0, 450)) * (1 - smooth(span(t, act.def.dur - 650, act.def.dur)))
        S.light = Math.min(S.light, 1 - .36 * env)
        S.tint = act.color; S.tintK = env
      }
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
    if (!act && (phase === 'ask' || phase === 'idle')) idleMotion(S)
    stepParts(held == null ? dt : 0)
    // camera
    const orbit = act?.def.orbit
    if (orbit && !reducedMotion.matches) {
      const progress = span(t, orbit[0], orbit[1])
      cam.yaw = YAW + PI * (1 - Math.cos(PI * progress))
    }
    else cam.yaw = YAW
    let zoom = 1, f = ROOM
    if (act && free?.phase === 'operating') {
      zoom = act.def.zoom * (act.def.orbit ? 1 : site.zoom || 1)
      f = S.focus || add(site.p, [0, 0, S.lift || 0])
      if (S.focus) zoom = act.def.zoom
    }
    const target = fit * zoom
    const k = reframe || held != null || reducedMotion.matches || free?.phase === 'results' ? 1 : 1 - Math.exp(-dt * 7)
    reframe = false
    cam.s += (target - cam.s) * k
    for (let i = 0; i < 3; i++) cam.f[i] += (f[i] - cam.f[i]) * k
    if (free) {
      cam.cx += ((free.left + free.width / 2) / W - cam.cx) * k
      cam.cy += ((free.top + free.height / 2) / H - cam.cy) * k
    }
  }
  // The operating team and instruments animate independently of the walls.
  // The rear canvas only changes for a new view, a new case, the clock hand
  // or cheering spectators. Keep the room sharp without repainting it at 60Hz.
  function drawBackdrop() {
    const date = Math.floor(Date.now() / 1000)
    const key = [date, film, phase === 'idle', night, cam.yaw, cam.s.toFixed(2),
      ...P(8, 8, 0).map(v => v.toFixed(1)), S.cheer ? now : 0].join()
    if (key === backdropKey) return
    backdropKey = key
    back.setTransform(dpr, 0, 0, dpr, 0, 0)
    back.clearRect(0, 0, W, H)
    drawFloor()
    drawWalls()
    if (night) nightfall(back)
  }
  // Night shift: deepen everything already drawn, then let screens and the lamp glow.
  function nightfall(g) {
    g.save(); g.globalCompositeOperation = 'source-atop'
    g.fillStyle = 'rgba(9,17,46,.52)'; g.fillRect(0, 0, W, H)
    g.restore()
    if (g !== ctx) return
    g.save(); g.globalCompositeOperation = 'lighter'
    for (const [p, r, c] of GLOWS) {
      const s = Pv(p), R = r * cam.s, gr = g.createRadialGradient(s[0], s[1], 0, s[0], s[1], R)
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr; g.fillRect(s[0] - R, s[1] - R, 2 * R, 2 * R)
    }
    g.restore()
  }
  const GLOWS = [[[2.35, 9.4, 1.9], 1.1, 'rgba(90,200,255,.16)'], [[8, 8, 2.4], 3.2, 'rgba(120,170,255,.07)']]
  function vignette() {
    const x = cam.cx * W, y = cam.cy * H, r = Math.hypot(W, H) * .62
    const g = ctx.createRadialGradient(x, y, r * .45, x, y, r)
    g.addColorStop(0, 'rgba(10,30,40,0)'); g.addColorStop(1, night ? 'rgba(2,6,20,.55)' : 'rgba(17,47,52,.17)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  function idleMotion(S) {
    const q = now / 1000
    const n = S.nurse
    hold(n, 'rh', add(TRAY, [-.3 + .35 * Math.sin(q * .9), -.2, 0]), .75 + .25 * Math.sin(q * 1.3))
    hold(S.anaes, 'rh', [2.62, 8.5, 2.3 + .05 * breath()], .9)
    // The team at ease: the surgeon leans in to talk, the assistant thinks it over.
    const s = S.surgeon, a = S.assistant
    s.lean = .12 + .1 * Math.sin(q * .6)
    const think = Math.max(0, Math.sin(q * .42)) ** 2
    hold(a, 'rh', [a.x + Math.cos(a.face) * .32, a.y + Math.sin(a.face) * .32, 3.75], think * .9)
    const point = Math.max(0, Math.sin(q * .31 + 2)) ** 3
    hold(s, 'lh', add(site.p, [-.4 * Math.cos(s.face), -.4 * Math.sin(s.face), .55]), point * .8)
    const low = phase === 'ask' && clockOn && clockLeft < 7
    if (low) S.surgeon.bob = Math.abs(Math.sin(q * 9)) * .03
  }
  function render() {
    setCamera()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    items = []; shadows = []
    // solid items
    wallStubs()
    furniture()
    patient()
    for (const who of [S.anaes, S.nurse, S.assistant, S.surgeon]) person(who)
    drawBackdrop()
    ctx.save()
    path([P(0, 0, 0), P(16, 0, 0), P(16, 16, 0), P(0, 16, 0)])
    ctx.clip()
    for (const s of shadows) s()
    ctx.restore()
    for (const it of ordered()) it.draw()
    if (night) nightfall(ctx)
    lampLight()
    if (S.light < 1) {
      const c = Pv(site.p), r = 3.2 * cam.s
      const g = ctx.createRadialGradient(c[0], c[1], r * .25, c[0], c[1], r * 2.2)
      g.addColorStop(0, 'rgba(6,16,24,0)'); g.addColorStop(1, 'rgba(6,16,24,' + (1 - S.light) * 1.2 + ')')
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    }
    if (S.tintK > 0) {
      // A pool of coloured light on the operating site
      const c = Pv(site.p), r = 1.5 * cam.s
      ctx.save(); ctx.globalCompositeOperation = 'lighter'
      const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], r)
      g.addColorStop(0, tone(S.tint, 1, .2 * S.tintK)); g.addColorStop(.55, tone(S.tint, 1, .08 * S.tintK)); g.addColorStop(1, tone(S.tint, 1, 0))
      ctx.fillStyle = g; ctx.fillRect(c[0] - r, c[1] - r, 2 * r, 2 * r); ctx.restore()
    }
    vignette()
    lasers()
    drawParts()
    if (S.pip > 0) endoscope(S.pip, act ? actT : 0)
    if (S.iris > 0) eyepiece(S.iris, act ? actT : 0)
  }
  function frame(ts) {
    requestAnimationFrame(frame)
    if (document.hidden || !W || !H || !fit) return
    if (!dirty) {
      if (free?.phase === 'results') return
      const playing = act && !act.finished && held == null
      if (!playing && reducedMotion.matches && ts - last < 999) return
      if (!playing && ts - fumbleAt > 700 && ts - last < 1000 / 24 - 1) return
    }
    dirty = false
    update(ts)
    render()
  }

  // ---------- API ----------
  const api = {
    onSound: null,
    layout(rect) {
      const r = canvas.getBoundingClientRect()
      // Bound the pixel budget for large high-density screens. Small phone
      // screens still get up to two physical pixels per CSS pixel.
      const pixels = r.width * r.height
      const scale = Math.min(2, window.devicePixelRatio || 1, Math.max(1, Math.sqrt(2500000 / pixels)))
      if (W !== r.width || H !== r.height || dpr !== scale) {
        W = r.width; H = r.height; dpr = scale
        canvas.width = scenery.width = Math.round(W * dpr)
        canvas.height = scenery.height = Math.round(H * dpr)
        resetBackdrop()
        reframe = true
      }
      dirty = true
      free = rect
      fit = rect.phase === 'operating'
        ? Math.min(rect.width / 12, rect.height / 10)
        : rect.phase === 'ask' ? Math.min(rect.width / 19, rect.height / 14.8)
        : Math.min(rect.width / 21, rect.height / 16.4)
      if (!fit) {
        ctx.clearRect(0, 0, W, H)
        back.clearRect(0, 0, W, H)
        resetBackdrop()
      }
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
      act.t0 = performance.now() - realDur(act.def); act.cue = act.def.cues.length; act.fx = act.def.fx.length; parts = []
      return true
    },
    playing: () => !!act && !act.finished,
    night(on) { night = !!on; resetBackdrop() },
    clock(left, total, on) { clockLeft = left; clockTotal = total; clockOn = on },
    // Up to twenty specimen jars for the supply cupboard, best first.
    shelf(list) { equipment.jars = list.slice(0, 20) },
    board(list) { rows = list; resetBackdrop() },
    _seek(ms) { held = ms; dirty = true },
    _release() { held = null },
  }
  function play(def, color, done) {
    phase = 'act'; parts = []
    act = { def, color, t0: performance.now(), cue: 0, fx: 0, done, finished: false }
    if (reducedMotion.matches) { act.t0 -= realDur(def) - 400; act.cue = def.cues.length; act.fx = def.fx.length }
  }
  requestAnimationFrame(frame)
  return api
})()
