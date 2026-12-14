// Shared local-space canvas primitives for people, room finishes and equipment.
// Colours are sRGB values. The renderer supplies its daylight shading function.
function createPaint(g, tone, font) {
  const TAU = 2 * Math.PI
  function local(c, scale, tilt = 0) {
    g.save()
    g.translate(c[0], c[1])
    g.scale(scale, scale)
    if (tilt) g.rotate(tilt)
    g.lineJoin = g.lineCap = 'round'
  }
  function paint(fill, stroke, weight) {
    if (fill) { g.fillStyle = fill; g.fill() }
    if (stroke) { g.lineWidth = weight; g.strokeStyle = stroke; g.stroke() }
  }
  function oval(x, y, w, h, fill, stroke, weight, tilt = 0) {
    g.beginPath()
    g.ellipse(x, y, w, h, tilt, 0, TAU)
    paint(fill, stroke, weight)
  }
  function path(p, fill, stroke, weight) {
    g.beginPath()
    for (const a of p) {
      if (a.length === 2) g.lineTo(...a)
      else if (a.length === 4) g.quadraticCurveTo(...a)
      else g.bezierCurveTo(...a)
    }
    if (fill) g.closePath()
    paint(fill, stroke, weight)
  }
  function gradient(gr, stops) {
    for (const [at, colour] of stops) gr.addColorStop(at, colour)
    return gr
  }
  function linear(x0, y0, x1, y1, stops) {
    return gradient(g.createLinearGradient(x0, y0, x1, y1), stops)
  }
  function velvet(colour, x, y, r, gloss = 1.13) {
    return gradient(g.createRadialGradient(x, y, 0, x, y, r), [
      [0, tone(colour, gloss)], [.46, tone(colour)], [.88, tone(colour, .78)], [1, tone(colour, .68)]
    ])
  }
  function panel(x, y, w, h, r, fill, stroke, weight) {
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    paint(fill, stroke, weight)
  }
  function label(text, x, y, size, colour, align = 'left', weight = 700) {
    g.font = weight + ' ' + size + 'px ' + font
    g.textAlign = align
    g.fillStyle = colour
    g.fillText(text, x, y)
    g.textAlign = 'left'
  }
  // A specimen jar in the 40 by 52 box that jarSVG in specimens.js uses.
  const shapes = {}
  const shape = d => shapes[d] ||= new Path2D(d)
  function jar(x, y, s, spec, gilded) {
    local([x, y], s)
    oval(20, 50.2, 15, 1.8, '#0b2a3330')
    panel(5, 11, 30, 39, 7, '#eef8fa99', '#a9c6cd', 1.1)
    panel(6.3, 16, 27.4, 32.7, 6, spec.fluid + 'd9')
    if (spec.glow) oval(20, 32, 11, 12, spec.glow + '73')
    g.save()
    g.translate(8, 20)
    if (spec.stroke) { g.strokeStyle = spec.body; g.lineWidth = spec.stroke; g.stroke(shape(spec.d)) }
    else { g.fillStyle = spec.body; g.fill(shape(spec.d), spec.evenodd ? 'evenodd' : 'nonzero') }
    if (spec.dark) { g.fillStyle = spec.accent; g.fill(shape(spec.dark)) }
    if (spec.lines) { g.strokeStyle = spec.ink; g.lineWidth = spec.w || 1; g.stroke(shape(spec.lines)) }
    g.restore()
    oval(20, 16.3, 13.4, 1.5, '#ffffff73')
    path([[9.4, 15.5], [9.4, 44.5]], null, '#ffffff99', 2.2)
    panel(7, 4, 26, 8, 2.4, gilded ? '#f1b51c' : '#5d7480')
    panel(7, 4, 26, 2.6, 1.3, gilded ? '#ffffff8c' : '#ffffff4d')
    oval(20, 8.6, 1.9, 1.9, GRADES[spec.grade].color, '#fff', .8)
    g.restore()
  }
  return { g, tone, local, oval, path, panel, label, gradient, linear, velvet, jar }
}
