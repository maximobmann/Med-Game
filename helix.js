// The arena is one tall column: a calm surface, then a layer of the body for each tier.
// The cell rests at the surface and dives as deep as the answer's rarity allows.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const world = (() => {
  const canvas = document.querySelector('#world')
  const ctx = canvas.getContext('2d')
  const tau = Math.PI * 2
  const palettes = [
    ['#e6fbf5', '#aeece0'],
    ['#ffe3d2', '#f2a787'],
    ['#f8a3b2', '#d9577a'],
    ['#b3183d', '#6f0a28'],
    ['#6845cf', '#3b2190'],
    ['#2a3ea4', '#141c66'],
    ['#121a4d', '#05081d'],
  ]
  const counts = [30, 22, 16, 34, 18, 46, 60]
  let w = 0, h = 0, restY = 0, skinTop = 0, LH = 0
  let cam = 0, y = 0, xo = 0, sx = 1, sy = 1, look = 1
  let anim = null, mood = 'happy', reached = 0, shake = 0
  let bubbles = [], sparks = [], rings = [], decor = []
  let last = performance.now(), time = 0

  const top = k => k === 0 ? -h * 3 : skinTop + (k - 1) * LH
  const bottom = k => k === 6 ? top(6) + LH * 2 : top(k + 1)
  const landing = k => top(k) + LH * .46
  const radius = () => Math.max(22, Math.min(38, w * .055, h * .058))

  function seeded(s) { return () => (s = s * 16807 % 2147483647) / 2147483647 }
  const random = seeded(91)
  decor = counts.map(n => Array.from({ length: n }, () => ({ x: random(), y: random(), s: random(), p: random() * tau })))

  function circle(x, y, r, fill, stroke, width = 1) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, tau)
    if (fill) { ctx.fillStyle = fill; ctx.fill() }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke() }
  }
  function glow(x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, inner); g.addColorStop(1, outer)
    circle(x, y, r, g)
  }
  function edge(el, side) {
    if (!el || el.hidden || !el.offsetParent) return null
    return el.getBoundingClientRect()[side] - canvas.getBoundingClientRect().top
  }

  function layout() {
    const box = canvas.getBoundingClientRect()
    if (!box.width) return
    w = box.width; h = box.height
    const dpr = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const above = edge(document.querySelector('#question'), 'bottom') ?? h * .32
    const below = edge(document.querySelector('#dock'), 'top') ?? h * .74
    restY = Math.max(radius() * 2, (above + below) / 2)
    skinTop = restY + radius() * 1.55 + 6
    LH = Math.max(h * .92, 380)
    if (!anim && !reached) { y = restY; cam = 0 }
    if (!anim && reached) { y = landing(reached); cam = y - restY }
  }
  new ResizeObserver(layout).observe(canvas)

  // Layer artwork, positioned in world space so it scrolls past during a dive.
  function paintLayer(k) {
    const a = top(k), b = bottom(k)
    if (b < cam - 40 || a > cam + h + 40) return
    const y0 = Math.max(a, cam - 40), y1 = Math.min(b, cam + h + 40)
    const ga = k === 0 ? top(1) - h * 1.2 : a, gb = k === 0 ? top(1) : (k === 6 ? a + LH * 1.3 : b)
    const g = ctx.createLinearGradient(0, ga, 0, gb)
    g.addColorStop(0, palettes[k][0]); g.addColorStop(1, palettes[k][1])
    ctx.fillStyle = g; ctx.fillRect(-20, y0, w + 40, y1 - y0)
    const span = k === 0 ? h * 1.3 : (k === 6 ? LH * 1.6 : b - a)
    const place = d => [d.x * w, k === 0 ? top(1) - d.y * span : a + 34 + d.y * (span - 40)]
    const seen = py => py > cam - 90 && py < cam + h + 90

    if (k === 0) {
      for (const d of decor[0]) {
        const [px, py] = place(d)
        if (!seen(py)) continue
        if (d.s > .86) microbe(px, py + Math.sin(time * .7 + d.p) * 6, 12 + d.s * 16, d.p + time * .2)
        else glow(px, py, 4 + d.s * 26, '#ffffff80', '#ffffff00')
      }
    }
    if (k === 1) {
      ctx.lineWidth = 2
      for (let i = 0; i < 5; i++) {
        const ly = a + 40 + i * (b - a - 60) / 5
        if (!seen(ly)) continue
        ctx.beginPath()
        for (let x = -10; x < w + 10; x += 8) ctx.lineTo(x, ly + Math.sin(x * .03 + i) * 7)
        ctx.strokeStyle = '#dc7f5c40'; ctx.stroke()
      }
      for (const d of decor[1]) {
        const [px, py] = place(d)
        if (!seen(py)) continue
        ctx.save(); ctx.translate(px, py); ctx.rotate(Math.sin(d.p) * .25)
        ctx.beginPath(); ctx.ellipse(0, 0, 26 + d.s * 22, 12 + d.s * 7, 0, 0, tau)
        ctx.fillStyle = '#fff4ec66'; ctx.fill(); ctx.strokeStyle = '#d9785766'; ctx.lineWidth = 1.5; ctx.stroke()
        circle(4, 0, 4 + d.s * 2, '#c9694a70')
        ctx.restore()
      }
    }
    if (k === 2) {
      decor[2].forEach((d, i) => {
        const [px, py] = place(d)
        if (i < 7) {
          ctx.beginPath()
          for (let x = -20; x < w + 20; x += 10) ctx.lineTo(x, py + Math.sin(x * .012 + d.p + time * .3) * (18 + d.s * 20))
          ctx.strokeStyle = '#ffe1e855'; ctx.lineWidth = 3 + d.s * 4; ctx.stroke()
        } else if (seen(py)) {
          circle(px, py, 18 + d.s * 26, '#ffeef233', '#ffffff66', 1.5)
        }
      })
    }
    if (k === 3) {
      for (const d of decor[3]) {
        const [, py] = place(d)
        if (!seen(py)) continue
        const px = ((d.x * (w + 120) + time * (36 + d.s * 70)) % (w + 120)) - 60
        if (d.s > .93) {
          for (let j = 0; j < 7; j++) circle(px + Math.cos(j) * 14, py + Math.sin(j * 1.3) * 12, 14, '#f6e7f0')
          circle(px - 4, py, 7, '#8c5ab0'); circle(px + 7, py + 4, 6, '#8c5ab0')
          continue
        }
        ctx.save(); ctx.translate(px, py); ctx.rotate(d.p + time * (d.s - .5) * .6)
        const rx = 15 + d.s * 9
        ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * .62, 0, 0, tau); ctx.fillStyle = '#ef3b55'; ctx.fill()
        ctx.beginPath(); ctx.ellipse(0, 0, rx * .55, rx * .3, 0, 0, tau); ctx.fillStyle = '#b81333'; ctx.fill()
        ctx.beginPath(); ctx.ellipse(-rx * .35, -rx * .25, rx * .3, rx * .12, -.3, 0, tau); ctx.fillStyle = '#ff8a9a88'; ctx.fill()
        ctx.restore()
      }
    }
    if (k === 4) {
      for (const d of decor[4]) {
        const [px, py] = place(d)
        if (!seen(py)) continue
        ctx.save(); ctx.translate(px, py); ctx.rotate(d.p + Math.sin(time * .5 + d.p) * .2)
        const len = 34 + d.s * 26
        ctx.beginPath(); ctx.roundRect(-len, -15, len * 2, 30, 15)
        ctx.fillStyle = '#ff9f7c'; ctx.fill(); ctx.strokeStyle = '#c4543a'; ctx.lineWidth = 2.5; ctx.stroke()
        ctx.beginPath(); ctx.moveTo(-len + 12, 0)
        let n = 0
        for (let x = -len + 12; x < len - 12; x += 10) ctx.lineTo(x + 5, n++ % 2 ? -9 : 9)
        ctx.strokeStyle = '#c4543acc'; ctx.lineWidth = 2; ctx.stroke()
        ctx.restore()
      }
      for (let i = 0; i < 18; i++) {
        const px = (i * 173) % w, py = a + 60 + ((i * 311) % Math.max(1, b - a - 80))
        if (seen(py)) circle(px, py + Math.sin(time + i) * 4, 5 + i % 5, '#c4b5fd55', '#e9e2ff80')
      }
    }
    if (k === 5) {
      const cy = a + (b - a) * .55
      if (seen(cy)) glow(w * .78, cy, Math.min(w, LH) * .22, '#0b1250', '#0b125000')
      for (const d of decor[5]) {
        const [px, py] = place(d)
        if (!seen(py)) continue
        for (let j = 0; j < 4; j++) circle(px + Math.cos(d.p + j * 1.9) * (6 + d.s * 10), py + Math.sin(d.p + j * 2.3) * 8, 3 + (j % 2) * 2, '#8ea6ff50')
      }
    }
    if (k === 6) {
      for (const d of decor[6]) {
        const [px, py] = place(d)
        if (!seen(py)) continue
        circle(px, py, .6 + d.s * 1.8, '#ffffff' + (Math.sin(time * 2 + d.p) > 0 ? 'cc' : '55'))
      }
      helix(a)
    }
  }

  function helix(a) {
    const cx = w / 2, amp = Math.min(120, w * .24), lit = reached === 6
    const colors = ['#f6b72a', '#5eead4', '#f472b6', '#60a5fa']
    const y0 = Math.max(a + 10, cam - 20), y1 = Math.min(a + LH * 1.4, cam + h + 20)
    if (lit) glow(cx, landing(6), amp * 2.2, '#f6b72a55', '#f6b72a00')
    for (const [side, color] of [[1, '#e9b44c'], [-1, '#4fb8a8']]) {
      ctx.beginPath()
      for (let py = y0; py < y1; py += 6) ctx.lineTo(cx + side * Math.sin(py * .022 + time * 1.4) * amp, py)
      ctx.strokeStyle = color + (lit ? 'ff' : 'aa'); ctx.lineWidth = 5; ctx.stroke()
    }
    for (let py = y0 - (y0 % 26); py < y1; py += 26) {
      const phase = py * .022 + time * 1.4
      const s = Math.sin(phase), c = Math.cos(phase)
      ctx.strokeStyle = colors[Math.abs(Math.round(py / 26)) % 4] + (lit ? 'ff' : 'b0')
      ctx.lineWidth = 4
      ctx.beginPath(); ctx.moveTo(cx + s * amp, py); ctx.lineTo(cx - s * amp, py); ctx.stroke()
      circle(cx + s * amp, py, 6 + c * 2, lit ? '#ffe28a' : '#e9b44c')
      circle(cx - s * amp, py, 6 - c * 2, lit ? '#9ff3e4' : '#4fb8a8')
    }
  }

  function membrane(k) {
    const a = top(k)
    if (a < cam - 40 || a > cam + h + 40) return
    const wave = x => a + Math.sin(x * .021 + k * 1.7 + time * .8) * 5 + Math.sin(x * .053 + k) * 3
    ctx.beginPath(); ctx.moveTo(-10, a - 30)
    for (let x = -10; x <= w + 10; x += 6) ctx.lineTo(x, wave(x))
    ctx.lineTo(w + 10, a - 30); ctx.closePath()
    ctx.fillStyle = palettes[k - 1][1]; ctx.fill()
    ctx.beginPath()
    for (let x = -10; x <= w + 10; x += 6) ctx.lineTo(x, wave(x) + 4)
    ctx.strokeStyle = tiers[k - 1].color; ctx.lineWidth = 9; ctx.stroke()
    ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 2; ctx.stroke()
    for (let x = 4; x < w; x += 11) circle(x, wave(x), 2.6, '#ffffffb0')
    const t = tiers[k - 1], label = t.name + ' · ' + t.points
    ctx.font = '650 13px DM, system-ui, sans-serif'
    const tw = ctx.measureText(label).width
    ctx.beginPath(); ctx.roundRect(14, a + 18, tw + 22, 26, 13)
    ctx.fillStyle = t.color; ctx.fill()
    ctx.fillStyle = t.ink; ctx.textBaseline = 'middle'; ctx.fillText(label, 25, a + 31.5)
  }

  function microbe(x, y, r, spin) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(spin); ctx.globalAlpha = .55
    for (let i = 0; i < 18; i++) {
      ctx.rotate(tau / 18)
      ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(0, r * 1.25)
      ctx.strokeStyle = '#159e96'; ctx.lineWidth = 1.5; ctx.stroke()
    }
    circle(0, 0, r, '#8fe3d2', '#ffffff', 2)
    circle(r * .15, r * .1, r * .42, '#2aa399')
    ctx.restore()
  }

  function player(px, py) {
    const r = radius()
    ctx.save(); ctx.translate(px, py); ctx.scale(sx * r / 50, sy * r / 50)
    if (reached) {
      glow(0, 0, 120, tiers[reached - 1].color + '88', tiers[reached - 1].color + '00')
    }
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16 + time * .4
      circle(Math.cos(a) * 50, Math.sin(a) * 50, 4 + Math.sin(time * 4 + i) * 1.2, '#3dbe9d', '#078778', 1.6)
    }
    const g = ctx.createRadialGradient(-14, -22, 0, 0, 0, 49)
    g.addColorStop(0, '#c4ffe9'); g.addColorStop(.68, '#4fdfb5'); g.addColorStop(1, '#0ba691')
    circle(0, 0, 49, g, '#047466', 3)
    circle(0, 0, 43, null, '#b0ffe6', 2)
    for (let i = 0; i < 14; i++) circle(Math.cos(i * 2) * 34, Math.sin(i * 2) * 34, 1.4 + i % 3, '#03786c40')
    circle(-18, -28, 6, '#ffffffc0'); circle(-7, -33, 3, '#ffffffc0')
    const dy = look * 4
    for (const side of [-1, 1]) {
      const ex = side * 16, ey = dy - 2
      if (mood === 'star') {
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(time * 2)
        ctx.beginPath()
        for (let j = 0; j < 10; j++) ctx.lineTo(Math.cos(j * tau / 10) * (j % 2 ? 3.5 : 9), Math.sin(j * tau / 10) * (j % 2 ? 3.5 : 9))
        ctx.fillStyle = '#f6b72a'; ctx.fill(); ctx.strokeStyle = '#7a4b00'; ctx.lineWidth = 1.5; ctx.stroke()
        ctx.restore()
      } else if (mood === 'sad') {
        ctx.beginPath(); ctx.moveTo(ex - 7, ey + 1); ctx.quadraticCurveTo(ex, ey - 5, ex + 7, ey + 1)
        ctx.strokeStyle = '#073e41'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke()
      } else {
        circle(ex, ey, mood === 'wow' ? 8 : 7, '#073e41')
        circle(ex + 2, ey - 3, 2.6, 'white')
      }
      circle(side * 25, dy + 9, 4.5, '#ffb3a0aa')
    }
    ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#06483e'
    ctx.beginPath()
    if (mood === 'wow') { circle(0, dy + 13, 5.5, '#06483e') }
    else if (mood === 'sad') { ctx.moveTo(-7, dy + 16); ctx.quadraticCurveTo(0, dy + 9, 7, dy + 16); ctx.stroke() }
    else { ctx.moveTo(-8, dy + 9); ctx.quadraticCurveTo(0, dy + (mood === 'star' ? 22 : 18), 8, dy + 9); ctx.stroke() }
    ctx.restore()
  }

  function gauge() {
    if (!reached && !anim) return
    const gx = w - 26, g0 = 20, g1 = Math.max(160, Math.min(h * .5, h - 300))
    const full = landing(6) - restY
    const at = k => g0 + (g1 - g0) * (landing(k) - restY) / full
    ctx.save()
    ctx.beginPath(); ctx.roundRect(gx - 7, g0 - 10, 14, g1 - g0 + 20, 7); ctx.fillStyle = '#00000038'; ctx.fill()
    ctx.font = '650 11px DM, system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    for (let k = 1; k <= 6; k++) {
      circle(gx, at(k), 4, tiers[k - 1].color, '#ffffffcc', 1.5)
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#0008'; ctx.shadowBlur = 3
      ctx.fillText(tiers[k - 1].points, gx - 12, at(k)); ctx.shadowBlur = 0
    }
    const f = Math.max(0, Math.min(1, (y - restY) / full))
    circle(gx, g0 + (g1 - g0) * f, 7, '#4fdfb5', '#ffffff', 2.5)
    ctx.restore()
  }

  function burst(k) {
    const color = tiers[k - 1].color
    const [px, py] = [w / 2, landing(k)]
    for (let i = 0; i < 24 + k * 10; i++) {
      const a = Math.random() * tau, v = 80 + Math.random() * (140 + k * 40)
      sparks.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, size: 2 + Math.random() * 4, color: i % 3 ? color : '#ffffff' })
    }
    rings.push({ x: px, y: py, r: radius(), life: 1, color })
    if (k === 6) rings.push({ x: px, y: py, r: radius() * .5, life: 1.4, color: '#ffffff' })
    shake = 3 + k * 1.5
  }

  function frame(now) {
    requestAnimationFrame(frame)
    const dt = Math.min(.05, (now - last) / 1000)
    last = now
    if (!w) return
    const still = reducedMotion.matches
    if (!still) time += dt
    if (anim) {
      const p = Math.min(1, (now - anim.start) / anim.duration)
      anim.update(p, dt)
      if (p >= 1) { const done = anim.done; anim = null; done?.() }
    }
    const target = Math.max(0, y - restY)
    cam = anim && !still ? cam + (target - cam) * Math.min(1, dt * 7) : target
    if (!anim && !reached) y = restY
    shake = Math.max(0, shake - dt * 18)

    if (!still && (anim || Math.random() < .25)) {
      const lead = anim?.diving
      bubbles.push(lead
        ? { x: w / 2 + xo + (Math.random() - .5) * radius() * 1.6, y: y - radius() * .6, r: 2 + Math.random() * 5, vy: -20, life: 1 }
        : { x: Math.random() * w, y: cam + h + 10, r: 1.5 + Math.random() * 4, vy: -30 - Math.random() * 30, life: 1.6 })
    }
    bubbles = bubbles.filter(b => (b.life -= dt * .7) > 0)
    for (const b of bubbles) b.y += b.vy * dt
    sparks = sparks.filter(s => (s.life -= dt * .9) > 0)
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= .96; s.vy = s.vy * .96 + 40 * dt }
    rings = rings.filter(r => (r.life -= dt * 1.4) > 0)

    ctx.save()
    ctx.translate(shake ? (Math.random() - .5) * shake : 0, -cam)
    for (let k = 0; k <= 6; k++) paintLayer(k)
    for (let k = 1; k <= 6; k++) membrane(k)
    for (const b of bubbles) circle(b.x, b.y, b.r, '#ffffff22', '#ffffff' + (b.life > .5 ? 'aa' : '55'), 1.2)
    for (const r of rings) circle(r.x, r.y, r.r + (1 - r.life) * Math.min(w, h) * .5, null, r.color + 'cc', 6 * r.life)
    player(w / 2 + xo, y)
    for (const s of sparks) circle(s.x, s.y, s.size * s.life, s.color)
    ctx.restore()
    gauge()
  }
  requestAnimationFrame(frame)

  function run(duration, update, done, extra = {}) {
    anim = { start: performance.now(), duration, update, done, ...extra }
  }

  function dive(level, onLayer, done) {
    const k = level + 1, y0 = y, y1 = landing(k)
    let crossed = 0
    reached = 0; mood = 'wow'; look = 1
    if (reducedMotion.matches) {
      y = y1; reached = k; mood = k === 6 ? 'star' : 'happy'
      for (let i = 1; i <= k; i++) onLayer?.(i)
      return setTimeout(() => done?.(), 300)
    }
    const wind = 300, fall = 650 + 420 * k, settle = 700
    run(wind + fall + settle, p => {
      const ms = p * (wind + fall + settle)
      if (ms < wind) {
        const u = Math.sin(ms / wind * Math.PI)
        y = y0 - u * radius() * .8; sx = 1 + .2 * u; sy = 1 - .18 * u; look = -1
      } else if (ms < wind + fall) {
        anim.diving = true
        const u = (ms - wind) / fall
        const e = u < .5 ? 4 * u ** 3 : 1 - ((-2 * u + 2) ** 3) / 2
        y = y0 + (y1 - y0) * e
        const stretch = Math.sin(u * Math.PI)
        sx = 1 - .16 * stretch; sy = 1 + .26 * stretch; look = 2
        xo = Math.sin(u * 9) * 10 * stretch
      } else {
        anim.diving = false
        if (!reached) { reached = k; mood = k === 6 ? 'star' : 'happy'; burst(k) }
        const u = (ms - wind - fall) / settle
        y = y1 + Math.sin(u * Math.PI * 3) * (1 - u) * 14
        sx = 1 + .12 * Math.sin(u * tau * 1.5) * (1 - u); sy = 2 - sx; look = 0; xo = 0
      }
      while (crossed < k && y > top(crossed + 1)) { crossed++; onLayer?.(crossed) }
    }, () => { sx = sy = 1; done?.() })
  }

  function miss(done) {
    mood = 'sad'; reached = 0
    if (reducedMotion.matches) return setTimeout(() => done?.(), 300)
    run(800, p => { xo = Math.sin(p * Math.PI * 6) * 10 * (1 - p); sy = 1 - .08 * Math.sin(p * Math.PI) }, () => { xo = 0; sy = 1; done?.() })
  }

  function rise(done) {
    const y0 = y
    mood = 'happy'; look = 1
    if (reducedMotion.matches || y0 === restY) { reached = 0; y = restY; return done?.() }
    reached = 0
    run(750, p => {
      const e = 1 - (1 - p) ** 3
      y = y0 + (restY - y0) * e; look = -2 * (1 - p)
    }, done)
  }

  return { layout, dive, miss, rise }
})()
