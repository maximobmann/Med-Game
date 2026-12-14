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
  return { g, tone, local, oval, path, panel, label, gradient, linear, velvet }
}
