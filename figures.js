// Vector finishes for the theatre's articulated figures. The skeleton and
// depth sorting live in theatre.js. Draw in local units so a close-up is
// just as crisp as a view of the whole room.
function createFigures(paint) {
  const { g, tone, local, oval, path, gradient, linear, velvet } = paint
  const PI = Math.PI, TAU = 2 * PI
  const { sin, cos, sqrt, max, min, abs, atan2, hypot } = Math
  const clamp = (x, lo = 0, hi = 1) => max(lo, min(hi, x))
  const mix = (a, b, t) => a + (b - a) * t
  const wrap = a => atan2(sin(a), cos(a))

  const dark = 'rgba(10,41,53,.22)', seam = 'rgba(234,255,255,.46)'

  // Wrap a face around a sphere. A signed azimuth turns the features with
  // the character. At the silhouette we clip each latitude to the near side.
  function faceMap(az, pitch) {
    const up = sqrt(1 - pitch * pitch)
    function at(a, z, offset = 0) {
      const d = a + az, r = sqrt(1 - z * z) + offset
      return [-sin(d) * r, cos(d) * r * pitch - z * up]
    }
    function limit(z) { return Math.acos(clamp(-z * pitch / (up * sqrt(1 - z * z)), -1, 1)) }
    function arc(a, b, z, offset = 0, steps = 12) {
      const l = limit(z)
      return Array.from({length: steps + 1}, (_, i) => at(clamp(mix(a, b, i / steps) + az, -l, l) - az, z, offset))
    }
    return { at, arc, limit }
  }

  function staffHead(c, radius, who, angle, tilt, blink) {
    const az = wrap(angle), pitch = .34 + tilt, up = sqrt(1 - pitch * pitch)
    const { at, arc, limit } = faceMap(az, pitch)
    const { skin, cap, mask } = who
    const nurse = who.name === 'nurse'
    const detailed = radius > 10
    local(c, radius)
    const side = az > 0 ? -1 : 1
    // Scrub-cap knot and ties on the back of the head.
    if (abs(az) > .86) {
      const [x, y] = at(side * PI, -.02, .04)
      for (const s of [-1, 1]) {
        path([[x, y], [x + .02 * s, y + .17, x + s * .18, y + .32 + .08 * s]], null, tone(cap, .79), .085)
      }
      oval(x, y, .15, .13, tone(cap))
    }
    oval(0, 0, 1, 1, velvet(skin, .25, -.14, 1.26, 1.09), dark, .013)
    g.save()
    g.clip()
    if (abs(az) > .1) {
      // Hair behind the ears. The two halves meet at the nape.
      const hair = who.name === 'surgeon' ? '#633e33' : who.name === 'nurse' ? '#8f4c31' : '#352832'
      const a = side * 1.24
      const b = side * TAU - a
      const edge = (d, z) => at(clamp(az + d, -limit(z), limit(z)) - az, z)
      path([...arc(a, b, .56), edge(b, .08), edge(b - side * .15, -.16),
        ...arc(b - side * .42, a + side * .42, -.64), edge(a + side * .15, -.16), edge(a, .08)],
        velvet(hair, .4, -.5, 1.65))
    }
    // Recessed edges, soft cheeks and a shadow just under the cap.
    const underCap = linear(0, -.28, 0, .32, [[0, '#49262788'], [1, '#49262700']])
    oval(0, 0, 1, 1, underCap)
    if (abs(az) < 2.55) {
      for (const s of [-1, 1]) {
        if (abs(az + s * 1.24) >= 1.58) continue
        const strap = [at(s * .91, -.18), [...at(s * 1.2, -.12), ...at(s * 1.49, .05)]]
        path(strap, null, dark, .072)
        path(strap, null, '#e8f6fa', .042)
        path([at(s * .8, -.47), at(s * 1.54, -.12)], null, '#d9ebf4', .04)
      }
      // A shaped, pleated mask over the nose, cheeks and chin.
      const edge = .98
      const points = [...arc(-edge, edge, -.12, .025)]
      for (let j = 0; j < points.length; j++) {
        const a = mix(-edge, edge, j / (points.length - 1))
        const nose = Math.exp(-14 * a * a)
        points[j][1] -= nose * .098
        points[j][0] -= sin(az) * nose * .065
      }
      if (abs(az) < limit(-.12) + edge) {
        g.save()
        const fold = linear(-.78, .48, .8, .74, [[0, tone(mask, .79)], [.38, tone(mask, 1.08)], [.8, tone(mask)], [1, tone(mask, .85)]])
        const outline = [...points, ...arc(edge, edge, -.43, .055, 1), ...arc(edge - .06, -edge + .06, -.72, .045), ...arc(-edge, -edge, -.43, .055, 1)]
        path(outline, fold, '#16495938', .022)
        g.clip()
        path(points, null, '#ffffffd9', .055)
        if (detailed) for (const z of [-.29, -.46, -.62]) {
          path(arc(-edge, edge, z, .065), null, '#345d7147', .03)
          path(arc(-edge, edge, z + .025, .065), null, '#fff9', .018)
        }
        g.restore()
      }
      // Eyes, brows and two pinpoint catchlights.
      for (const s of [-1, 1]) {
        const a = s * .362, visibility = cos(az + a)
        if (visibility < .02) continue
        const [x, y] = at(a, .145)
        const w = (.046 + .031 * visibility), h = .105 * blink + .009
        const brow = arc(a - .14, a + .14, .318, 0, 5)
        brow.forEach((pt, j) => pt[1] -= .034 * sin(j / 5 * PI))
        path(brow, null, '#402c32d8', .046)
        if (blink < .2) path([[x - w, y], [x, y + .05, x + w, y]], null, '#2c252b', .032)
        else {
          oval(x, y, w, h, '#152634')
          if (detailed) oval(x + w * .26, y - h * .44, w * .3, h * .22, '#fffffff2')
        }
        if (who.name === 'assistant' && visibility > .14) {
          const rx = .24 * visibility + .025
          oval(x, y, rx, .217, '#afe4f51f', '#234657', .044, .22 * sin(az + a))
          if (detailed) path([[x - rx * .6, y - .09], [x - rx * .18, y - .15]], null, '#ffffffa1', .028)
        }
      }
      if (who.name === 'assistant' && abs(az) < 1.18) path(arc(-.118, .118, .16, .008, 3), null, '#234657', .04)
    }
    g.restore()
    // Ears and the loop of elastic above each ear.
    for (const s of [-1, 1]) {
      if (cos(az + s * 1.54) < -.13) continue
      const [x, y] = at(s * 1.54, 0, .002)
      if (who.name === 'assistant' && abs(az) < 1.82) path([at(s * .56, .145), [x, y - .085]], null, '#234657', .046)
      oval(x, y, .137, .194, tone(skin, .94), '#53303a45', .018)
      if (detailed) {
        oval(x, y + .012, .065, .1, '#8e483950')
        path([[x + s * .11, y - .03], [x, y - .23, x - s * .09, y - .13]], null, '#f1fcff', .034)
      }
    }

    // A soft dome rather than a painted hemisphere. The brim follows the
    // head pitch and the centre seam rotates with its wearer.
    const brim = -.46 * up, sag = pitch * .98
    g.save()
    const hat = velvet(cap, .33, -.88, 1.47, 1.27)
    path([[-1.035, brim], [-1.04, -.94, -.62, -1.14, .02, -1.14],
      [.62, -1.14, 1.04, -.92, 1.035, brim],
      [1.035, brim + sag * 1.34, -1.035, brim + sag * 1.34, -1.035, brim]], hat, '#183b5438', .016)
    g.clip()
    if (nurse) {
      for (let row = 0; row < 4; row++) for (let col = -3; col <= 3; col++) {
        const x = col * .402 + row % 2 * .2
        const y = -.99 + row * .24 - x * x * .15
        oval(x, y, .062, .054, '#fff9')
      }
    }
    if (detailed) {
      const x = -sin(az) * .92
      path([[.04, -1.11], [x * .77, -.94, x, -.57, x, -.21]], null, '#11293627', .023)
      path([[.026, -1.1], [x * .77 - .015, -.94, x - .02, -.56, x - .015, -.2]], null, '#ffffff2e', .021)
      const crease = [[-1.035, brim - .11], [-1, brim - .11 + sag * 1.33, 1, brim - .11 + sag * 1.33, 1.035, brim - .11]]
      path(crease, null, '#13294432', .036)
      g.translate(0, .035)
      path(crease, null, '#ffffff47', .02)
    }
    g.restore()
    g.restore()
  }

  // A tapered, round-ended volume, in the direction of the projected bone.
  // The seam bends towards the viewer as the limb turns in depth.
  function sleeve(a, b, r0, r1, base, depth, trim = '') {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy)
    if (l < .1) { oval(...a, r0, r0, base); return }
    const length = l / r0, end = r1 / r0
    const light = clamp((.35 * dy + dx) / l, -1, 1)
    local(a, r0, atan2(dy, dx))
    const shade = linear(0, -1.06, 0, 1.06, [
      [0, tone(base, .78 + .075 * light)], [.38 - .18 * light, tone(base, 1.085)],
      [.67 - .12 * light, tone(base, .97)], [1, tone(base, .735 - .085 * light)]
    ])
    const bottom = length * .79
    path([[0, -1], [length * .33, -1.06, bottom, -end * 1.03, length, -end],
      [length + end * 1.33, -end, length + end * 1.33, end, length, end],
      [bottom, end * 1.03, length * .33, 1.06, 0, 1], [-1.33, 1, -1.33, -1, 0, -1]],
      shade, '#102d3e24', .048)
    if (trim && length > 1) {
      g.clip()
      const id = trim === 'wristband'
      const x = length - (id ? .26 : .7) * end, k = clamp(depth / max(l, 1), -.96, .96)
      const bow = (x, colour, width) => path([[x, -1.15], [x - k * 1.65, 0, x, 1.15]], null, colour, width)
      bow(x + .1, dark, id ? .58 : .23)
      bow(x, id ? '#d1f1f5' : trim, id ? .53 : .26)
      if (id) {
        bow(x - .185, '#78baca', .116)
        for (let i = 0; i < 4; i++) {
          const y = (i - 1.5) * .13
          const p = x - k * .818 * (1 - (y / 1.15) ** 2)
          path([[p - .04, y], [p + .16, y]], null, '#24496092', .042)
        }
      } else if (r0 > 4) {
        bow(x - .24, '#28415952', .07)
        const wrinkle = .27 * length
        path([[wrinkle, -1], [wrinkle - .37, -.2, wrinkle - .05, .33]], null, '#102f491e', .11)
        path([[wrinkle + .15, -1], [wrinkle - .14, -.38, wrinkle, -.05]], null, '#fff2', .08)
      }
    }
    g.restore()
  }

  function glove(c, from, r, base, side, grip) {
    local(c, r, atan2(c[1] - from[1], c[0] - from[0]))
    g.scale(1, side)
    const palm = velvet(base, .1, -.36, 1.58, 1.09)
    path([[-1.25, -.64], [-.5, -.66, -.28, -1.04, .43, -.92],
      [1.08, -.81, 1.17, -.45, 1.16, .16], [1.15, .74, .74, 1, .05, .84],
      [-.54, .74, -.72, .6, -1.25, .64]], palm, '#342e3a2b', .055)
    if (r > 2.8) {
      for (const y of [-.45, -.02, .39]) {
        path([[1.1, y], [grip ? .59 : .41, y + .12]], null, '#533d3138', .066)
      }
    }
    oval(.03, -.71, .72, .355, velvet(base, .16, -.95, 1.18), '#532e2d26', .049, grip ? .29 : -.39)
    g.restore()
  }

  // Rubber clogs with a raised heel and a thin contrast sole.
  function clog(c, scale, az, colour) {
    local(c, scale)
    const dx = -sin(az), dy = cos(az) * .57
    const a = atan2(dy, dx), w = .26 + .125 * hypot(dx, dy), h = .205
    const x = dx * .108, y = dy * .108
    oval(x, y + .08, w, h, '#3a5567', dark, .015, a)
    oval(x, y + .042, w, h, '#bdd2dc', null, 0, a)
    oval(x, y, w, h, velvet(colour, x + .06, y - .08, .45), '#23537650', .013, a)
    if (scale > 21) {
      g.translate(x, y); g.rotate(a)
      path([[-.22, -.15], [-.15, -.05, -.18, .15]], null, '#eff9fb88', .033)
      for (const k of [-1, 0, 1]) oval(.208 - .025 * abs(k), k * .07, .021, .018, '#12354966')
    }
    g.restore()
  }

  // Scrub top. Its flared hem and shoulders are projected ellipses in
  // different planes as the wearer leans forward over the table.
  function scrubs(hem, shoulder, scale, who, az) {
    local(hem, scale)
    const x = (shoulder[0] - hem[0]) / scale, y = (shoulder[1] - hem[1]) / scale
    const co = cos(az), si = sin(az), col = who.gown
    const w = who.name === 'nurse' ? .47 : .52, d = .39
    const angle = atan2(-w * co, -d * si)
    const at = (a, t, k = 1) => [
      x * t - (d * si * cos(a) + w * co * sin(a)) * k,
      y * t + .577 * (d * co * cos(a) - w * si * sin(a)) * k
    ]
    const arc = (t, k) => Array.from({length: 15}, (_, i) => at(angle + PI * i / 14, t, k))
    const hemline = arc(0, 1.08), l = hemline.at(-1), r = hemline[0]
    const [lx, ly] = at(angle + PI, 1), [rx, ry] = at(angle, 1)
    const fabric = linear(l[0], 0, r[0], x / -y * (r[0] - l[0]), [
      [0, tone(col, .61)], [.12, tone(col, .76)], [.46, tone(col, .96)],
      [.8, tone(col, 1.09)], [1, tone(col, .9)]
    ])
    path([...hemline, [l[0] + .09 + x * .35, y * .43, lx + .04, ly + .22, lx, ly],
      [lx - .035, ly - .4, rx + .035, ry - .4, rx, ry],
      [rx - .06, ry + .36, r[0] - .09 + x * .41, y * .43, r[0], r[1]]],
      fabric, '#13334d30', .013)
    g.clip()
    path(arc(.056, 1.052), null, '#16375236', .024)
    path(arc(.072, 1.052), null, '#ffffff36', .014)
    if (scale > 18) {
      for (const a of [-.83, -.58, .41, .83]) {
        const u = a - az
        path([at(u - .09, .02), [...at(u, .16, .97), ...at(u + .03, .36, .89)]], null, '#1d375225', .029)
      }
    }
    if (who.name === 'surgeon' || who.name === 'assistant') {
      path(arc(.45, .92), null, '#0e345442', .084)
      path(arc(.47, .92), null, '#ffffff40', .05)
      if (co < -.34) {
        const [bx, by] = at(PI, .47, .93)
        for (const k of [-1, 1]) {
          path([[bx, by], [bx + k * .13, by - .12, bx + k * .18, by + .1, bx, by],
            [bx + k * .036, by + .17, bx + k * .095, by + .29]], null, tone(col, 1.16), .034)
        }
      }
    }
    // Collar and badge follow the front of the torso.
    if (co > -.15) {
      const neck = [at(.5, 1.13, .61), at(0, .87, .97), at(-.5, 1.13, .61)]
      path(neck, tone(col, .51), tone(col, .77), .068)
      path(neck, null, '#e7f7ff99', .021)
      const u = az > 0 ? -.64 : .64
      const corners = [at(u + .24, .815), at(u - .24, .815), at(u - .24, .697), at(u + .24, .697)]
      path(corners, '#effbff', '#142f453f', .015)
      path(corners.slice(0, 2), null, who.cap, .056)
      if (scale > 25) for (const v of [.763, .732]) path([at(u - .14, v), at(u + .14, v)], null, '#48627099', .015)
    }
    oval(x, y - .05, .56, .36, gradient(g.createRadialGradient(x, y - .07, .09, x, y - .07, .49), [[0, '#051e3e77'], [1, '#051e3e00']]))
    g.restore()
  }

  // The patient turns with the hinged backrest. Pitch is signed here:
  // during a camera orbit we sometimes see the face from above the cap.
  function patientHead(c, radius, az, pitch, tilt, skin, eyes, unmasked, cap) {
    local(c, radius, tilt)
    const { at, arc, limit } = faceMap(az, clamp(pitch, -.98, .98))
    const up = sqrt(1 - pitch * pitch)
    for (const side of [-1, 1]) {
      const angle = side * 1.55
      if (cos(az + angle) > -.1) oval(...at(angle, -.04, .03), .14, .185, tone(skin, .84))
    }
    oval(0, 0, 1, 1, velvet(skin, -.05, .05, 1.17, 1.08), '#573e3e47', .015)
    g.save()
    g.clip()
    // A bouffant cap, elastic edge and a few gathers.
    const crown = cap ? .44 : .72
    const bow = arc(-az + PI, -az - PI, crown, 0, 30)
    const edge = -crown * up
    path([[-1.05, edge], ...bow, [1.05, edge], [1.05, -1.06], [-1.05, -1.06]],
      velvet('#7aafd2', .25, -.86, 1.45))
    path(bow, null, '#18445659', .065)
    path(arc(-az - PI, -az + PI, crown + .04, 0, 30), null, '#b7ddf1', .049)
    if (radius > 12) {
      for (let a = -1.3; a < 1.35; a += .23) {
        if (abs(a) > limit(crown + .075)) continue
        path([at(a - az, crown + .065), at(a - az + .065, crown + .197)], null, '#234c6336', .025)
      }
    }
    const lids = clamp(eyes)
    for (const s of [-1, 1]) {
      const a = s * .365
      if (abs(az + a) > limit(.145)) continue
      const [x, y] = at(a, .135)
      const rw = .075 + .078 * Math.max(0, cos(az + a))
      const brow = arc(a - .16, a + .16, .305, 0, 6)
      brow.forEach((p, i) => { p[1] -= .03 * sin(i * PI / 6) })
      path(brow, null, '#623d33b5', .034)
      if (lids > .12) {
        // Heavy upper lids cover the top of each iris while the patient is groggy.
        const h = .112 * lids, top = y + .055 * (1 - lids)
        oval(x, top, .074, h, '#28323a')
        if (lids > .45) oval(x + .025, top - .035 * lids, .02, .02, '#ffffffd0')
        const lid = arc(a - rw, a + rw, .135 + .1 * lids, 0, 6)
        lid.forEach((p, i) => { p[1] -= .018 * sin(i * PI / 6) })
        path(lid, null, '#472c2e', .04)
      } else {
        const eyelid = arc(a - rw, a + rw, .16, 0, 6)
        eyelid.forEach((p, i) => { p[1] += .071 * sin(i * PI / 6) })
        path(eyelid, null, '#472c2e', .047)
      }
      if (abs(az + a) < limit(-.075)) oval(...at(a + s * .12, -.08), .145, .072, '#d55e4d2a')
    }
    if (abs(az) < limit(-.34)) {
      const mouth = arc(-.163, .163, -.34, 0, 7)
      mouth.forEach((p, i) => { p[1] += (.025 - .012 * lids) * sin(i * PI / 7) })
      path(mouth, null, '#743a31', .044)
    }
    if (unmasked < 1 && abs(az) < 1.74) {
      // A translucent mask with a narrow seal and side straps.
      g.globalAlpha *= 1 - unmasked
      for (const s of [-1, 1]) {
        const strap = arc(s * .35, s * 1.48, -.26, 0, 7)
        strap.forEach((p, i) => { p[1] -= i * .013 })
        path(strap, null, '#397c7dd1', .062)
        path(strap, null, '#83cfc1', .026)
      }
      const mask = [...arc(-.125, .125, -.015, .015, 4), ...arc(.3, .3, -.25, .07, 1),
        ...arc(.392, -.392, -.56, .04, 8), ...arc(-.3, -.3, -.25, .07, 1)]
      path(mask, '#60c7bbab', '#328779', .03)
      path([at(.09, -.115), at(.22, -.33)], null, '#dbfffae0', .057)
    }
    g.restore()
    g.restore()
  }

  return { staffHead, sleeve, glove, clog, scrubs, patientHead }
}
