// Finishes drawn in the local coordinates of each wall or floor.
// The floor measures 1600 by 1600, each wall is 540 high.
function createRoom(paint) {
  const { g, local, path, panel, linear, gradient, oval, label } = paint
  const { PI, sin, cos } = Math

  function floor() {
    g.lineCap = 'round'
    panel(0, 0, 1600, 1600, 0, '#d0dfe4')
    // Pearl-grey tiles with narrow grout lines.
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
      g.fillStyle = (i + j) % 2 ? '#ecf2f4' : '#e0e9ee'
      g.fillRect(i * 100 + 1, j * 100 + 1, 98, 98)
    }
    const wash = gradient(g.createRadialGradient(750, 815, 250, 750, 815, 1060), [
      [0, '#ffffff6b'], [.65, '#a9dbe20b'], [1, '#4c849536']
    ])
    panel(0, 0, 1600, 1600, 0, wash)
    // Sealed floor markings around the operating field.
    panel(301, 362, 1100, 852, 54, '#5cabbe16', '#4b9e9e54', 2.5)
    g.setLineDash([29, 15])
    panel(310, 371, 1082, 834, 45, null, '#43999599', 5)
    g.setLineDash([])
    for (const x of [333, 1369]) for (const y of [394, 1182]) {
      const dx = x === 333 ? 1 : -1, dy = y === 394 ? 1 : -1
      path([[x + dx * 72, y], [x + dx * 19, y],
        [x, y, x, y + dy * 19], [x, y + dy * 72]], null, '#309384a6', 6)
    }
    for (let i = 0; i < 4; i++) {
      panel(0, 0, 1600, 130, 0, linear(0, 0, 0, 130, [
        [0, '#21465957'], [.26, '#30727f26'], [1, '#34788a00']
      ]))
      g.translate(1600, 0)
      g.rotate(PI / 2)
    }
    // A faint sheen from the overhead lights. Keep the centre clear so it
    // doesn't compete with the operating light on the patient.
    for (const x of [60, 1190]) {
      const glare = linear(x, 0, x + 300, 0, [
        [0, '#fff0'], [.38, '#ffffff6e'], [.39, '#ffffff26'], [.46, '#ffffff20'], [.47, '#fff6'], [1, '#fff0']
      ])
      panel(x, 44, 300, 1490, 0, glare)
    }
    for (const [x, y] of [[158, 282], [1154, 1466]]) {
      panel(x, y, 212, 62, 7, '#c1d2d9', '#9fb7c0', 3)
      for (let j = 0; j < 19; j++) panel(x + 13 + j * 10, y + 10, 3.5, 42, 1.8, '#829fab')
    }
    panel(0, 1004, 26, 367, 2, '#abbac6', '#788e9d', 3)
    path([[14, 1012], [14, 1361]], null, '#ecfaff', 4)
  }

  function panels(T) {
    const glaze = linear(0, 0, 0, 538, [
      [0, T('#acc5c9')], [.12, T('#e3f3f3')], [.66, T('#dce8eb')], [1, T('#bbd2d9')]
    ])
    panel(0, 0, 1600, 540, 0, glaze)
    panel(0, 400, 1600, 140, 0, T('#bcd6dd'))
    panel(0, 398, 1600, 8, 0, T('#f7fffe'))
    for (let i = 1; i < 10; i++) {
      panel(i * 160, 0, 2.2, 539, 0, T('#64878e', .32))
      panel(i * 160 + 2, 0, 1.6, 539, 0, T('#ffffff', .67))
    }
    panel(0, 368, 1600, 34, 0, linear(0, 368, 0, 402, [
      [0, T('#638e9c')], [.11, T('#a5d9d9')], [.16, T('#70b9bd')],
      [.8, T('#69a8ae')], [.83, T('#6497a0')], [1, T('#426f7c')]
    ]))
    panel(0, 512, 1600, 28, 0, T('#819da6'))
    panel(0, 515, 1600, 3, 0, T('#b7cfd5'))
    panel(0, 0, 1600, 26, 0, T('#5e919d'))
    panel(0, 1, 1600, 12, 0, T('#a3cccf'))
    for (const x of [128, 659, 1190]) {
      panel(x, 19, 280, 12, 6, '#fff')
      panel(x - 18, 31, 316, 164, 0, gradient(g.createRadialGradient(x + 138, 15, 4, x + 138, 15, 176),
        [[0, '#f1ffffbb'], [1, '#f1ffff00']]))
    }
    const corner = linear(0, 0, 1600, 0, [[0, '#1e596459'], [.075, '#13577100'],
      [.93, '#13577100'], [1, '#1e596459']])
    panel(0, 0, 1600, 540, 0, corner)
  }
  function door(T, inUse) {
    local([412, 0], 1)
    const metal = linear(-182, 480, 153, 508, [[0, T('#849ca8')], [.21, T('#c9d9df')],
      [.4, T('#eef6fa')], [.7, T('#afc6ce')], [1, T('#d5e4eb')]])
    panel(-208, 137, 410, 403, 8, '#24465234')
    panel(-201, 128, 402, 411, [10, 10, 0, 0], '#aec6d1', T('#74919b'), 4)
    panel(-193, 139, 386, 401, [4, 4, 0, 0], T('#466674'))
    panel(-219, 119, 438, 24, 4, metal, '#3a616955', 3)
    panel(-210, 122, 420, 5, 2, T('#f5fcfa'))
    for (const side of [-1, 1]) {
      g.save()
      g.scale(side, 1)
      const leaf = linear(0, 160, 177, 523, [[0, T('#b6ddd9')], [.48, T('#96d0cd')], [1, T('#70acb2')]])
      panel(4, 147, 182, 392, 0, leaf)
      panel(5, 147, 182, 12, 0, '#16455136')
      panel(5, 157, 4, 375, 0, '#e0ffff96')
      // Recessed portholes. Reflections make the glass read at room scale.
      oval(94, 251, 52, 52, '#1839494a')
      oval(94, 245, 51, 51, metal, '#4d7582', 2)
      oval(94, 245, 42, 42, linear(70, 214, 97, 281, [[0, '#123342'], [1, '#3d6974']]), '#365563', 5)
      g.clip()
      path([[43, 262], [80, 198], [103, 198], [47, 298]], '#edffff4a')
      path([[62, 295], [123, 194], [132, 194], [72, 295]], '#edffff32')
      g.restore()
      const x = side > 0 ? 5 : -186
      panel(x, 468, 181, 66, 1, metal)
      panel(x, 467, 181, 4, 0, T('#eef7fa'))
      panel(x, 462, 181, 4, 0, '#153d4e32')
      panel(side * 29 - 13, 329, 26, 83, 4, metal, '#648891', 2.5)
      panel(side * 29 - 6, 338, 12, 65, 6, T('#284953', .79))
      panel(side * 29 - 3, 340, 3, 61, 2, '#e3fbff88')
      for (const h of [173, 422]) panel(side * 186 - 5, h, 10, 34, 2.5, '#77969e')
    }
    // Illuminated status sign and the wall-mounted door release.
    panel(-167, 51, 334, 63, 9, '#2c4652', T('#8ba8b2'), 5)
    panel(-160, 57, 320, 50, 5, '#153641')
    const glow = inUse ? '#ff5367' : '#2ab999'
    panel(25, 64, 128, 37, 6, glow)
    label('THEATRE 3', -65, 91, 25, '#eff9ff', 'center', 800)
    label(inUse ? 'IN USE' : 'READY', 89, 90, 22, '#fff', 'center', 800)
    panel(221, 275, 58, 94, 7, '#d8e8ee', T('#8aa9b3'), 4)
    panel(227, 281, 46, 61, 5, '#244355')
    panel(235, 290, 31, 5, 2, glow)
    for (let i = 0; i < 3; i++) panel(240, 309 + 7 * i, 20, 3, 1.5, '#7191a1')
    oval(250, 354, 5, 5, '#95adba')
    // Glove dispenser on the entrance wall.
    panel(-355, 200, 99, 142, 10, '#17374824')
    panel(-351, 189, 100, 139, 10, T('#ebfafb'), '#3f708844', 3)
    panel(-351, 196, 100, 47, 7, T('#4d90b5'))
    panel(-351, 247, 100, 43, 7, T('#448d88'))
    for (const y of [220, 268]) oval(-301, y, 28, 11.5, '#204b60', '#efffff9c', 2.5)
    path([[-311, 218], [-292, 215], [-280, 251], [-304, 244]], '#c4e5fa')
    path([[-309, 268], [-290, 267], [-284, 286], [-295, 293]], '#a5ded8')
    label('GLOVES', -301, 317, 17, T('#436674'), 'center', 800)
    g.restore()
  }

  function wallClock(T, time) {
    local([788, 132], 1)
    oval(-4, 7, 62, 62, '#112f4938')
    oval(0, 0, 62, 62, T('#4b7080'))
    oval(0, 0, 54, 54, '#fbfffd', T('#c5d9df'), 4)
    for (let i = 0; i < 12; i++) {
      g.rotate(PI / 6)
      path([[0, -50], [0, i % 3 === 2 ? -39 : -44]], null, '#395866', i % 3 === 2 ? 4 : 2)
    }
    const m = time.getMinutes() + time.getSeconds() / 60, h = time.getHours() % 12 + m / 60
    function hand(t, length, width, colour) {
      const a = t * 2 * PI
      path([[-sin(a) * 7, cos(a) * 7], [sin(a) * length, -cos(a) * length]], null, colour, width)
    }
    hand(h / 12, 25, 6, '#254249')
    hand(m / 60, 36, 4.5, '#254249')
    hand(time.getSeconds() / 60, 42, 2, '#de4453')
    oval(0, 0, 4.8, 4.8, '#e14d57')
    g.restore()
  }

  function board(T, rows) {
    local([939, 69], 1)
    panel(-5, 8, 567, 318, 11, '#1e42512b')
    panel(0, 0, 565, 316, 11, T('#f2fbff'), T('#87a5ae'), 7)
    panel(7, 7, 551, 51, 4, '#d0e7ec')
    label("TODAY’S LIST", 23, 43, 27, '#1f5862', 'left', 850)
    label('THEATRE 3', 531, 42, 18, '#507881', 'right')
    for (const [i, r] of rows.entries()) {
      const y = 64 + i * 34
      const selected = r.state === 'now', missed = r.state === 'miss'
      if (selected) panel(10, y, 544, 32, 4, '#fff0b4')
      else if (i % 2 === 1) panel(10, y, 544, 32, 4, '#7da2ac18')
      oval(31, y + 16, 12, 12, r.color || (selected ? '#f2bc3f' : '#cedde3'))
      label(String(i + 1), 31, y + 22, 16, r.ink || '#254856', 'center', 800)
      label(r.topic, 58, y + 23, 19, '#234358')
      if (r.name || missed || selected) {
        const tag = r.name || (missed ? r.miss : 'IN THEATRE')
        panel(347, y + 3, 193, 26, 12, r.color || (missed ? '#cbdade' : '#ffdc68'))
        label(tag, 444, y + 22, 17, r.ink || '#425459', 'center', 800)
      }
    }
    panel(-7, 316, 579, 12, 3, T('#6b8a98'))
    for (const [i, c] of ['#377cc0', '#dc4859', '#298e80'].entries()) {
      const x = 23 + 58 * i
      panel(x, 305, 48, 10, 3, c)
      panel(x + 34, 305, 3, 10, 1, '#fff')
    }
    panel(463, 299, 64, 16, 4, '#3a5e73')
    g.restore()
  }

  function left(T, busy, rows, time) {
    door(T, busy)
    wallClock(T, time)
    board(T, rows)
  }

  const observers = [
    // complexion, hair, uniform, height, glasses
    ['#dca179', '#392334', '#f7fafd', 0, true],
    ['#ad6e4c', '#2a2030', '#659cce', 14, false],
    ['#f3c49a', '#ad5833', '#f2f8fb', 6, false],
    ['#ce936e', '#5e3930', '#309a8f', -3, true],
    ['#834930', '#2f2737', '#dbeef2', 8, false],
    ['#ecb285', '#744334', '#db7688', -5, false],
  ]
  function observer(i, cheer, time) {
    const [skin, hair, coat, tall, glasses] = observers[i]
    const wave = sin(time / 157 + i * 1.72)
    const hop = cheer * Math.abs(wave) * 14
    local([57 + i * 107, 126 - tall - hop], 1)
    const bob = i % 2 === 0
    if (bob) panel(-35, -21, 70, 84, 30, hair)
    else if (i === 5) oval(26, -22, 18, 17, hair)
    const shoulder = linear(-42, 49, 38, 49, [[0, '#000d243e'], [.58, '#ffffff0e'], [1, '#13203836']])
    panel(-42, 31, 84, 86, 24, coat)
    panel(-42, 31, 84, 86, 24, shoulder)
    path([[-22, 31], [0, 68], [22, 31]], '#255366')
    path([[-13, 22], [-12, 39], [0, 53], [12, 39], [13, 22]], skin)
    path([[-24, 36], [0, 73], [24, 36]], null, '#ecf8f8a6', 3)
    panel(9, 61, 20, 14, 2, '#eaf2ff')
    panel(9, 58, 20, 5, 2, '#367b90')
    // Raised sleeves and hands follow the cheering motion.
    if (cheer > .02) {
      for (const s of [-1, 1]) {
        const p = [s * (43 + wave * 6), 67 - cheer * 108]
        const joints = [[s * 33, 47], [s * 48, 66 - cheer * 45], p]
        path(joints, null, '#25375645', 25)
        path(joints, null, coat, 21)
        oval(...p, 10, 12, skin)
      }
    } else if (i === 2 || i === 5) {
      local([-14, 74], 1, i === 5 ? -.15 : .19)
      panel(-19, -18, 39, 50, 4, '#263f54', '#82a3b4', 2)
      panel(-9, -21, 18, 7, 2, '#a2bdc7')
      oval(-19, -2, 8, 10, skin)
      g.restore()
    }
    local([0, 0], 1, (.11 * sin(i * 4) + wave * .09 * cheer))
    for (const s of [-1, 1]) oval(s * 29, 3, 5.2, 8, skin)
    oval(0, 0, 30, 33, skin)
    if (i === 1 || i === 4) {
      for (let k = 0; k < 9; k++) {
        const a = k * PI / 8
        oval(-24 * cos(a), -9 - 19 * sin(a), 10.5, 11 + (i === 4 ? 6 : 0), hair)
      }
    } else {
      path([[-30, 4], [-40, -32, -16, -38, 2, -37],
        [26, -38, 38, -17, 29, 2], [14, -4, 9, -22], [-4, -8, -20, -10, -23, -15]], hair)
      path([[-22, -23], [-11, -34, 9, -31]], null, '#fde1b54a', 4)
    }
    for (const s of [-1, 1]) {
      const x = s * 11
      if (cheer > .4) path([[x - 5, 4], [x, -2, x + 5, 4]], null, '#263039', 3)
      else {
        oval(x, 3, 3, 4, '#1d2a3c')
        oval(x + 1, 1, .95, 1.2, '#fff')
      }
      if (glasses) oval(x, 3, 9.6, 8.4, '#b3e8ee30', '#153448', 2.6)
    }
    if (glasses) path([[-2, 0], [2, 0]], null, '#153448', 2.5)
    path([[-6, 16], [0, 20 + cheer * 7, 6, 16]], null, '#723932', 2.5)
    g.restore()
    g.restore()
  }
  function gallery(T, cheer, time) {
    local([460, 80], 1)
    panel(-22, -11, 685, 260, 13, '#1c48513d')
    panel(-18, -18, 680, 256, 12, T('#879fae'), T('#688593'), 3)
    panel(-8, -9, 660, 237, 6, T('#405665'))
    const glass = linear(0, 0, 0, 220, [[0, '#142f46'], [.63, '#3c6173'], [1, '#203846']])
    g.save()
    panel(0, 0, 644, 219, 3, glass)
    g.clip()
    g.lineCap = g.lineJoin = 'round'
    for (let i = 0; i < 6; i++) {
      panel(25 + 108 * i, 22, 52, 66, 4, '#f2fff809')
      panel(78 + 108 * i, 22, 5, 66, 2, '#30959a38')
    }
    for (let i = 0; i < 3; i++) panel(28 + i * 228, 22, 128, 8, 4, '#d0f7ff70')
    panel(0, 168, 644, 51, 0, '#294657')
    observers.forEach((_, i) => observer(i, cheer, time))
    panel(0, 194, 644, 7, 3, '#7795a3')
    panel(0, 200, 644, 20, 0, '#254654')
    panel(0, 0, 644, 220, 0, '#3795ba19')
    for (const [x, w] of [[-25, 47], [38, 12], [240, 71], [493, 48]]) {
      path([[x, 220], [x + 145, 0], [x + 145 + w, 0], [x + w, 220]], '#efffff17')
    }
    g.restore()
    panel(-25, 230, 696, 12, 3, T('#ddebef'))
    panel(220, -32, 205, 30, 5, '#315e6c')
    label('OBSERVATION', 322, -10, 18.5, '#dbf6ff', 'center', 800)
    g.restore()
  }

  function gasRail(T, x, y) {
    local([x, y], 1)
    panel(0, 5, 312, 91, 8, '#12304133')
    panel(0, 0, 312, 91, 8, T('#e0ebee'), T('#8ba3af'), 3)
    const ports = [['#6cbf89', 'O₂'], ['#e8f4f5', 'AIR'], ['#f6c04b', 'VAC']]
    ports.forEach(([c, t], i) => {
      const a = i * 74 + 38
      panel(a - 30, 8, 61, 76, 6, T('#f6fdfc'), T('#a1bac3'), 2)
      oval(a, 36, 22, 22, c, '#79929d', 2)
      oval(a, 36, 12, 12, '#224451', '#cadddf', 4)
      label(t, a, 76, 14, '#467184', 'center', 800)
    })
    for (const a of [27, 64]) {
      panel(237, a - 15, 57, 30, 4, T('#bbd1db'), T('#92a9b5'), 2)
      for (const dx of [-7, 7]) oval(265 + dx, a, 4, 6, '#476877')
    }
    g.restore()
  }

  // The lightbox changes with the current case. Bright cortical rims and
  // translucent centres keep the films legible behind the instruments.
  function lightbox(T, film) {
    local([82, 94], 1)
    panel(-10, 8, 312, 253, 10, '#28465633')
    panel(0, 0, 305, 254, 9, '#eaf9fa', T('#7697a2'), 5)
    panel(8, 7, 289, 237, 6, '#fff')
    panel(18, 14, 269, 220, 1, linear(0, 28, 0, 215, [[0, '#0f283f'], [.43, '#163954'], [1, '#0b1e36']]))
    panel(121, -6, 64, 16, 3, T('#8eaab4'))
    for (let i = 0; i < 9; i++) panel(272 - (i % 4 === 0 ? 7 : 0), 65 + 16 * i, i % 4 === 0 ? 11 : 5, 1.7, 0, '#bdf6ff9e')
    label('R', 31, 43, 21, '#f2fcff')
    label('03', 261, 37, 14, '#d4f1ff')
    local([151, 123], 1)
    const bone = '#c8edffcf', tissue = '#8dd4ff42', dark = '#071e35'
    const trace = (a, w = 3) => {
      path(a, null, tissue, w + 5)
      path(a, null, bone, w)
    }
    const pair = draw => {
      for (const s of [-1, 1]) {
        g.save()
        g.scale(s, 1)
        draw(s)
        g.restore()
      }
    }
    if (film === 'skull') {
      oval(0, -29, 67, 69, tissue, bone, 4)
      oval(0, -30, 60, 63, '#b0dcfe19', '#bcf3ffa1', 1.8)
      pair(() => {
        trace([[0, 91], [20, 92, 42, 76, 47, 57], [52, 31], [66, 23], [61, 3]])
        trace([[5, 40], [22, 40], [35, 33, 50, 31]])
        oval(30, 5, 19, 17, dark, bone, 2.5, -.23)
        path([[0, 14], [12, 32], [0, 33]], dark, bone, 1.8)
        for (let i = 0; i < 4; i++) panel(1 + i * 7, 50, 5, 13 - i, 2, '#d5f2ffad')
        trace([[0, 71], [22, 70, 29, 63]], 2)
      })
      trace([[1, -96], [-3, -80], [3, -72], [0, -63], [3, -52]], 1.6)
    } else if (film === 'chest') {
      for (let i = 0; i < 14; i++) panel(-9, -98 + i * 14, 18, 11.5, 3, tissue, bone, 1.5)
      pair(() => {
        path([[15, -66], [80, -50, 80, 58, 79, 69], [58, 62, 28, 65, 16, 83]], dark)
        for (let i = 0; i < 9; i++) {
          const y = i * 16 - 77, x = 73 + 13 * sin(i * .55)
          trace([[8, y], [x - 16, y - 12, x + 25, y + 7, x - 2, y + 25],
            [x - 34, y + 44, 21, y + 19]], 2.6)
        }
        trace([[7, -56], [49, -78, 80, -64, 96, -88]], 5)
      })
      oval(19, 24, 26, 43, '#d2f1ff4f', '#cbeaff72', 1.5, -.58)
    } else if (film === 'pelvis') {
      for (let i = 0; i < 5; i++) panel(-12, -101 + i * 20, 24, 16, 4, tissue, bone, 2)
      pair(() => {
        path([[7, -7], [50, -75, 115, -64, 96, -7], [89, 17, 69, 16, 58, 28],
          [42, 39, 55, 74, 6, 72], [0, 54], [35, 27], [18, 5]], tissue, bone, 3)
        oval(30, 51, 15, 10, dark, bone, 2, -.65)
        oval(62, 43, 16, 16, tissue, bone, 3)
        trace([[71, 48], [94, 60, 92, 79, 88, 97]], 8)
        trace([[0, 37], [30, -15], [0, -22]], 2)
      })
    } else {
      trace([[-12, 100], [-18, 57]], 10)
      trace([[20, 100], [17, 57]], 8)
      for (let i = 0; i < 8; i++) {
        oval(-25 + i % 4 * 16 + (i < 4 ? 4 : 0), i < 4 ? 49 : 34,
          7, 6, tissue, bone, 2.3, i)
      }
      for (let i = 0; i < 5; i++) {
        local([(i - 2) * 14, 27], 1, i === 0 ? -.97 : (i - 2) * .24)
        const lengths = i === 0 ? [39, 18, 17] : [46, 21, 14, 12]
        let y = 0
        for (const h of lengths) {
          panel(-4.6, y - h, 9.2, h, 4, tissue, bone, 2.2)
          y -= h + 5
        }
        g.restore()
      }
    }
    g.restore()
    g.restore()
  }
  function back(T, film, cheer, time) {
    lightbox(T, film)
    gallery(T, cheer, time)
    gasRail(T, 199, 383)
    gasRail(T, 853, 383)
    panel(1167, 78, 346, 81, 6, T('#77939e'), T('#aac5d0'), 6)
    for (let k = 0; k < 7; k++) panel(1173, 83 + k * 10, 334, 4, 2, T('#c5dce4'))
    panel(1170, 201, 85, 154, 8, T('#eef8fd'), T('#8aaab6'), 3)
    panel(1189, 242, 47, 67, 8, T('#78d7da'))
    panel(1186, 322, 54, 20, 7, T('#627e91'))
    label('GEL', 1212, 229, 17, '#3b6474', 'center')
  }
  return { floor, panels, left, back, gasRail }
}
