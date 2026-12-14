// Artwork mounted on the 3D equipment. Dimensions use hundredths of one
// world unit unless stated otherwise, independent of camera and pixel ratio.
function createEquipment(paint) {
  const { g, tone, local, oval, path, linear, gradient, panel, label, jar } = paint
  const self = { jars: [] }
  const TAU = Math.PI * 2
  const steel = (x, w) => linear(x, 0, x + w, 0, [[0, '#829fac'], [.3, '#e5f0f4'],
    [.55, '#fff'], [.7, '#bacfd7'], [1, '#79919e']])
  const shade = '#16334838'

  function drawer(x, y, w, h, body, accent) {
    panel(x + 1.5, y + 1.5, w - 3, h - 3, 4, body, '#34566770', 1.5)
    const k = Math.min(56, w * .48), l = x + w / 2 - k / 2
    panel(l - 1, y + 10, k + 2, 10, 5, '#1b40554f')
    panel(l, y + 9, k, 7, 3.5, steel(l, k))
    panel(x + 4, y + 3, w - 8, 1.8, 1, '#f1fbff80')
    if (accent) panel(x + 10, y + h - 14, 18, 6, 1, accent)
  }
  function vents(x, y, w, n, colour = '#32556699') {
    for (let j = 0; j < n; j++) panel(x, y + j * 7, w, 3.2, 1.6, colour)
  }

  function lamp(power, detail) {
    const shell = linear(-55, 35, 35, -65, [[0, '#c3d5dc'], [.6, '#f2fafb'], [1, '#fff']])
    const trim = '#526f7e', glass = power > .4 ? '#d4fff9' : '#75a8b2'
    g.lineJoin = g.lineCap = 'round'
    // Six individually hooded LED clusters and the knurled mounting collar.
    oval(0, 0, 56, 56, '#809da6')
    for (let j = 0; j < 6; j++) {
      g.save()
      g.rotate(j * TAU / 6)
      const hood = [[-17, -24], [-36, -43, -41, -68, -22, -80],
        [-9, -89, 9, -89, 22, -80], [41, -68, 36, -43, 17, -24]]
      path(hood, shell, '#93b0bb', 1.8)
      path([[-25, -69], [0, -86, 25, -69]], null, '#ffffff', 3)
      panel(-12, -61, 24, 7, 3.5, trim)
      panel(-9, -60, 18, 4, 2, glass)
      if (detail) {
        for (let i = 0; i < 3; i++) panel(-9, -49 + i * 4.5, 18, 2.5, 1, '#95abb5')
      }
      g.restore()
    }
    oval(0, 0, 40, 40, shell, '#d2e1e6', 4)
    oval(0, 0, 31, 31, trim, '#95b5c5', 2)
    oval(0, 0, 23, 23, '#338e91', glass, 3)
  }
  // Front of the anaesthesia cart, 144 by 232.
  function anaesthesia(f, breath) {
    const metal = tone('#e5f0f3', .33 + .71 * f)
    panel(3, 5, 138, 99, 7, '#355062', '#e2f0f5', 2)
    panel(9, 12, 65, 84, 5, '#0e2938')
    label('O₂', 14, 29, 13, '#8cf9c2')
    for (let i = 0; i < 4; i++) {
      const b = (.73 + .12 * Math.sin(i * 5)) * breath + .08
      panel(17 + 13 * i, 36, 9, 52, 2, '#234353')
      panel(17 + 13 * i, 88 - 50 * b, 9, 50 * b, 2, i % 2 === 0 ? '#42c0dc' : '#4ddda6')
    }
    for (const x of [91, 119]) {
      oval(x, 30, 13, 13, '#e7f3f7', '#80a4b0', 2)
      const angle = x === 91 ? -.2 : 1.6
      const r = angle + breath * .85
      path([[x, 30], [x + 10 * Math.sin(r), 30 - 10 * Math.cos(r)]], null, '#b43444', 2)
      oval(x, 30, 2.5, 2.5, '#254c60')
      oval(x, 73, 11, 11, steel(x - 12, 24), '#1f3b49', 3)
      oval(x, 73, 7, 7, x === 91 ? '#2ebaa0' : '#f4c856')
    }
    panel(4, 109, 136, 15, 4, '#798e9f')
    for (let j = 0; j < 3; j++) drawer(3, 125 + j * 35, 138, 35, metal, ['#5292cc', '#5ab49c', '#f9ca62'][j])
  }

  function cartSide() {
    panel(11, 12, 111, 100, 9, '#36607936')
    panel(16, 16, 101, 91, 7, '#ccdde3', '#7293a3', 2)
    vents(24, 25, 85, 5)
    label('AIR', 64, 93, 19, '#526e80', 'center', 850)
    panel(12, 128, 110, 87, 8, '#638591')
    panel(16, 132, 102, 79, 6, '#446174')
    for (const x of [39, 66, 93]) {
      panel(x - 10, 150, 20, 60, 8, '#e0ecf3')
      panel(x - 8, 143, 16, 13, 2, x === 66 ? '#ffca50' : '#62afa7')
      panel(x - 9, 165, 18, 28, 1, '#fafdfd')
      panel(x - 6, 173, 12, 4, 1, '#72a5bb')
    }
  }

  function heartWave(t) {
    const bump = (c, w) => Math.exp(-(((t - c) / w) ** 2))
    return .13 * bump(.13, .043) - .19 * bump(.226, .023) + bump(.26, .022)
      - .32 * bump(.292, .024) + .225 * bump(.51, .085)
  }

  // The monitor and HUD share the same clock. Use a continuous beat phase,
  // so accelerating the heart rate doesn't jump to a new point in the trace.
  function monitor(m, hr, pulse, progress, footer) {
    panel(0, 0, 300, 220, 14, '#3a5566')
    panel(5, 5, 290, 210, 12, '#203944', '#607e8b', 2)
    panel(11, 11, 278, 198, 8, '#081e2a')
    const green = '#64f5a5', cyan = '#56dbff', traceEnd = 188
    g.lineCap = g.lineJoin = 'round'
    for (let x = 22; x <= traceEnd; x += 14) panel(x, 22, 1, 116, 0, '#34607855')
    for (let y = 25; y <= 142; y += 14) panel(21, y, 168, 1, 0, '#34607855')
    const sweep = (progress % 2.9) / 2.9
    const point = x => 21 + x * (traceEnd - 21)
    const cardiogram = [], oxygen = []
    const count = 164
    for (let i = 0; i <= count; i++) {
      const age = 1 - i / count, x = (sweep - age + 1) % 1
      const f = pulse - age * 2.9 * hr / 60, t = f - Math.floor(f)
      // Leave a small dark gap in front of the sweep.
      if (age > .954) continue
      if (cardiogram.length && point(x) < cardiogram.at(-1)[0]) {
        path(cardiogram, null, green, 2.8)
        path(oxygen, null, cyan, 2.1)
        cardiogram.length = oxygen.length = 0
      }
      cardiogram.push([point(x), 65 - heartWave(t) * 38])
      oxygen.push([point(x), 135 - Math.sin(t * Math.PI) ** 2 * (t < .6 ? 24 : 21)])
    }
    path(cardiogram, null, green, 2.8)
    path(oxygen, null, cyan, 2.1)
    oval(...cardiogram.at(-1), 3, 3, '#d4ffe1')
    panel(16, 91, 265, 1, 0, '#39657473')
    label('HR', 277, 34, 16, green, 'right')
    label(String(hr), 279, 79, 46, green, 'right', 800)
    label('SpO₂', 277, 110, 14, cyan, 'right')
    label('98', 279, 144, 33, cyan, 'right', 800)
    if (m.alarm || m.referred) {
      panel(12, 12, 276, 196, 8, m.alarm ? '#a52845db' : '#19313fdb')
      label(m.alarm ? 'TIME UP' : 'REFERRED', 150, 124, 36, '#f3fafb', 'center', 850)
      return
    }
    panel(19, 156, 262, 43, 6, '#183646')
    if (m.label) {
      panel(24, 161, 7, 33, 3, m.color)
      label(m.label, 40, 186, 23, '#f3ffff')
    } else if (footer.remaining != null) {
      const ink = footer.remaining <= 7 ? '#ff8a78' : '#f6cc65'
      label('0:' + String(Math.ceil(footer.remaining)).padStart(2, '0'), 29, 187, 24, ink)
      panel(101, 172, 168 * footer.fraction, 12, 6, ink)
    } else label(footer.idle ? 'STANDBY' : 'NO TIMER', 29, 186, 22, '#cfe6f6')
  }

  // A 56 × 112 fluid bag with a hollow hook and a falling droplet.
  function ivBag(pulse) {
    g.lineCap = 'round'
    path([[28, 0], [28, 8]], null, '#395e73', 4)
    path([[8, 27], [24, 4], [32, 4], [48, 27]], '#c3dce6d9', '#7091a6', 1.8)
    oval(28, 13, 4.5, 4.5, '#446677')
    panel(4, 19, 48, 66, 9, '#d6f3ffed', '#7399ad', 1.8)
    panel(7, 21, 41, 5, 2.5, '#ffffffc7')
    panel(7, 33, 42, 49, [2, 2, 8, 8], linear(0, 37, 0, 82, [[0, '#a9d9e9'], [1, '#61bace']]))
    path([[7, 34], [20, 36, 38, 32, 49, 34]], null, '#fff', 1.6)
    for (let j = 0; j < 7; j++) panel(39, 40 + j * 5, j % 2 ? 4 : 7, 1.5, 0, '#366678')
    panel(12, 40, 25, 32, 2, '#fcffff')
    panel(13, 42, 23, 6, 1, '#4698a8')
    label('IV', 24, 61, 12, '#235867', 'center', 850)
    panel(16, 65, 16, 3, 0, '#90b4c0')
    panel(18, 84, 20, 7, 2, '#4598ac')
    panel(21, 91, 14, 17, 4, '#d7f2f8eb', '#45819f', 1.4)
    oval(28, 94 + pulse * 11, 2.75, 3.5, '#389ecb')
    panel(23, 106, 10, 6, 2, '#398b9c')
  }

  // The sterilised instrument tray is 200 × 130. Keep the items aligned
  // with the handoff cues and hide them individually when picked up.
  function tray(taken) {
    panel(3, 3, 194, 124, 10, '#9eb6c2')
    panel(7, 7, 186, 116, 7, '#39637c')
    panel(9, 9, 182, 112, 6, linear(0, 10, 0, 116, [[0, '#4987a3'], [1, '#79aebf']]))
    g.lineCap = 'round'
    function shaft(points, w = 3, silver = '#f4fcff') {
      path(points, null, '#325571a3', w + 2)
      path(points, null, silver, w)
    }
    if (!taken.scalpel) {
      shaft([[19, 21], [68, 21]], 6, '#acbfca')
      path([[65, 19], [90, 18], [89, 25, 65, 24]], '#fff')
      for (let x = 26; x < 53; x += 6) path([[x, 19], [x - 2, 23]], null, '#5f8193', 1.8)
    }
    for (const [i, y] of [49, 81].entries()) {
      for (const s of [-1, 1]) {
        oval(23, y + s * 6.5, 6.5, 5.4, '#365b7d2a', i ? '#f2cd76' : '#e4f2f6', 2.4)
        shaft([[29, y + s * 6], [58, y], [89, y - s * (i ? 1.3 : 3.5) - i * 7]], 2.4)
      }
      oval(58, y, 2.5, 2.5, '#8caab8')
    }
    shaft([[87, 101], [19, 104], [88, 110]], 2.3, '#d1e2ed')
    panel(104, 17, 45, 47, 5, shade)
    for (let i = 0; i < 3; i++) {
      panel(102 + i * 2, 18 - i, 40, 42, 3, '#e5edf0', '#b6c9d6', 1.4)
    }
    for (let i = 0; i < 5; i++) panel(111, 22 + 7 * i, 30, 3, 1, '#fff')
    oval(169, 38, 16, 22, '#9dbfcf', '#d0e8ee', 2.8)
    oval(169, 38, 10, 16, '#698e9e')
    for (let i = 0; i < 2; i++) oval(168 + i * 3, 31 + i * 13, 6, 6, '#e9f6f7')
    if (!taken.bandage) {
      local([144, 91], .91, -.07)
      panel(-43, -16, 86, 35, 12, '#41637359')
      panel(-43, -18, 86, 34, 12, '#edbf94', '#c3926d', 1.2)
      panel(-17, -11, 34, 21, 3, '#ffebcc')
      for (const sign of [-1, 1]) for (let i = 0; i < 4; i++) oval(sign * (24 + i % 2 * 8), i > 1 ? 4 : -6, 1.6, 1.6, '#ab795c')
      g.restore()
    }
  }

  // Supply cupboard and the scrub sink on the far wall.
  function cupboard() {
    const glass = linear(0, 0, 0, 168, [[0, '#29425d'], [1, '#7c9ca9']])
    const packs = ['#3f79b5', '#eb7b69', '#e2b044', '#419d91', '#9171c4']
    for (const n of [0, 1]) {
      local([n * 177, 0], 1)
      panel(3, 4, 171, 162, 6, '#dcebee', '#94aebb', 2)
      panel(10, 11, 157, 148, 3, glass)
      for (const i of [0, 1]) {
        const y = 76 + 75 * i
        for (let j = 0; j < 5; j++) {
          // The player's best specimens take the top shelves first.
          const found = self.jars[i * 10 + n * 5 + j]
          if (found) { jar(14 + j * 29, y - 34.5, .66, specimenById[found.id], found.gilded); continue }
          const x = 16 + j * 29, k = (i * 3 + j + n) % 5
          const h = [43, 33, 51, 38, 31][k]
          const col = packs[k]
          if (k % 3) {
            panel(x + 2, y - h + 6, 21, h - 6, 5, '#ecf3f6')
            panel(x + 3, y - h + 13, 19, 11, 1, col)
            panel(x + 5, y - h, 15, 8, 2, col)
          } else {
            panel(x, y - h, 25, h, 1, '#cedde1')
            panel(x, y - h, 25, h * .48, 1, col)
            panel(x + 3, y - 13, 16, 4, 0, '#7392a3')
          }
        }
        panel(11, y, 155, 5, 0, '#b5d2d8')
        panel(12, y + 5, 153, 4, 0, '#2f465c65')
      }
      path([[15, 157], [101, 11], [133, 11], [47, 157]], '#edffff40')
      path([[62, 157], [146, 11], [156, 11], [72, 157]], '#edffff29')
      const x = n ? 17 : 149
      panel(x, 63, 12, 55, 4, '#5e7382')
      panel(x + 2, 65, 8, 50, 4, steel(x + 2, 8))
      g.restore()
    }
  }
  function cupboardsBelow(f) {
    const col = tone('#6e9fc0', f * .56 + .5)
    for (const x of [0, 98]) {
      panel(x + 3, 3, 94, 187, 5, col, '#23486555', 3)
      const k = x ? 112 : 72
      panel(k, 24, 9, 56, 4, steel(k, 9), '#13354a48', 2)
    }
    for (let i = 0; i < 3; i++) drawer(199, i * 64, 152, 64, col, ['#8ef1d3', '#8cc8f1', '#ffe480'][i])
  }

  function basin() {
    const rim = steel(12, 188)
    panel(12, 31, 188, 117, 16, rim, '#708c9b', 2)
    const shade = linear(0, 37, 0, 142, [[0, '#405c71'], [.3, '#95aab7'], [.68, '#afc3ce'], [1, '#829ca9']])
    panel(20, 38, 172, 102, 12, shade)
    panel(37, 64, 138, 67, 13, '#b4cbd5', '#d9eaeb7a', 2.3)
    oval(106, 93, 12, 12, '#536d79', '#e1f1f2', 3)
    oval(106, 93, 3, 3, '#b3c5d2')
    for (const x of [77, 133]) oval(x, 20, 10, 10, x > 100 ? '#4787c6' : '#d96562', '#91aeb9', 3)
    for (let j = 0; j < 9; j++) {
      const x = 219 + j * 15
      panel(x, 30, 7, 110, 3.5, '#7997aa65')
      panel(x, 30, 3, 109, 1.5, '#fafefd')
    }
  }

  function disposal(mark, warning) {
    panel(7, 4, 64, 83, 3, '#eef2efea')
    const col = warning ? '#bd343d' : '#aa6219'
    local([39, 34], 1)
    for (let i = 0; i < 3; i++) {
      g.rotate(TAU / 3)
      g.beginPath()
      g.arc(0, -12, 10, -1.25, 4.45)
      g.strokeStyle = col
      g.lineWidth = 4.2
      g.stroke()
    }
    oval(0, 0, 11, 11, null, col, 2)
    g.restore()
    label(mark, 39, 74, 12.5, '#522a30', 'center', 800)
  }

  function firstAidCase() {
    panel(9, 7, 113, 52, 7, '#ffe9df')
    panel(60, 13, 11, 39, 1, '#c34850')
    panel(46, 27, 39, 11, 1, '#c34850')
    for (const x of [17, 105]) panel(x, 7, 8, 17, 2, '#bec5cc')
  }

  return Object.assign(self, { lamp, anaesthesia, cartSide, monitor, ivBag, tray,
    cupboard, cupboardsBelow, basin, disposal, firstAidCase })
}
