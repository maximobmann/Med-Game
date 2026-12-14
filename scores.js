// In a portable copy there is no shared scoreboard. Compute the distribution
// of totals under a stated model: one uniformly selected listed answer per case.
function distribution(cases) {
  let weights = { 0: 1 }
  for (const q of cases) {
    const next = {}
    for (const [score, count] of Object.entries(weights)) {
      for (const [points] of q.answers) {
        const key = Number(score) + points
        next[key] = (next[key] || 0) + count
      }
    }
    weights = next
  }
  return weights
}

function compareScores(weights, points) {
  let count = 0, sum = 0, squares = 0, below = 0
  for (const [key, n] of Object.entries(weights)) {
    const score = Number(key)
    count += n
    sum += n * score
    squares += n * score * score
    if (score < points) below += n
  }
  const mean = count ? sum / count : 0
  const sigma = count ? Math.sqrt(Math.max(0, squares / count - mean * mean)) : 0
  return { count, mean, sigma, below, tied: weights[points] || 0 }
}

// The histogram shows actual counts. The smooth line fits their mean and
// standard deviation. A single occupied bin has no bell-shaped fit.
function curveSVG(stats, bins, score, max) {
  const x = v => 16 + 328 * v / max
  const baseline = 92
  const y = v => baseline - 63 * Math.exp(-.5 * ((v - stats.mean) / stats.sigma) ** 2)
  // Centre the samples on the mean so even two close scores have a visible peak.
  const values = Array.from({ length: 121 }, (_, i) => stats.mean + (i - 60) * stats.sigma / 12)
  const path = [0, ...values.filter(v => v > 0 && v < max), max].map((v, i) => {
    return (i ? 'L' : 'M') + x(v).toFixed(2) + ' ' + y(v).toFixed(2)
  }).join('')
  const marker = x(score), label = Math.max(31, Math.min(329, marker))
  const columns = Array(21).fill(0)
  for (const [key, count] of Object.entries(bins)) columns[Math.min(20, Math.floor(Number(key) / 50))] += count
  const peak = Math.max(1, ...columns)
  const bars = columns.map((n, i) => {
    const h = 59 * n / peak
    return '<rect x="' + x(i * 50) + '" y="' + (baseline - h) + '" width="13" height="' + h + '" rx="2"/>'
  }).join('')
  return `<svg viewBox="0 0 360 115" aria-hidden="true" class="curve">
    <defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#47c5a7" stop-opacity=".45"/><stop offset="1" stop-color="#47c5a7" stop-opacity=".08"/></linearGradient></defs>
    <path d="${path}L344 92H16Z" fill="url(#sea)"/>
    <g fill="#249789" opacity=".26">${bars}</g>
    <path d="${path}" stroke="#138073" stroke-width="2.5"/>
    <path d="M16 92H344" stroke="#96b9bb"/>
    <path d="M${x(stats.mean)} 29V92" stroke="#538387" stroke-dasharray="3 4"/>
    <path d="M${marker} 19V92" stroke="#ac620f" stroke-width="2"/>
    <circle cx="${marker}" cy="${Math.min(89,y(score))}" r="5" fill="#efad32" stroke="white" stroke-width="2"/>
    <rect x="${label-30}" y="0" width="60" height="20" rx="10" fill="#764200"/>
    <text x="${label}" y="14" text-anchor="middle" fill="white">You ${score}</text>
    <g fill="#4e6c72"><text x="16" y="109">0</text><text x="${x(stats.mean)}" text-anchor="middle" y="109">${stats.mean > 135 && stats.mean < max - 170 ? 'Avg ' + Math.round(stats.mean) : ''}</text>
    <text x="344" y="109" text-anchor="end">1,050</text></g></svg>`
}
