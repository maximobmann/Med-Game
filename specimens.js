// Specimen jars. Each correct answer may leave a specimen for the shelf.
// Rarer procedures drop more often and roll better grades; the robot always
// drops. Rolls are seeded per player, day and case, so reloading can't reroll.
// The JSON between the markers is shared with server.py, which repeats the
// roll to check a submitted round.
const SPECIMEN_DATA = /*specimens*/{
  "dropChance": [0.05, 0.09, 0.16, 0.26, 0.42, 1],
  "gradeOdds": [
    [66, 24, 8, 1.8, 0.19, 0.01],
    [60, 26, 10.5, 3, 0.47, 0.03],
    [53, 28, 13.5, 4.6, 0.85, 0.05],
    [45, 30, 17, 6.6, 1.3, 0.1],
    [36, 31, 20.5, 10, 2.3, 0.2],
    [24, 30, 25, 15, 5.5, 0.5]
  ],
  "gilded": 0.025,
  "grades": [
    {"name": "Common", "color": "#8ea6ad"},
    {"name": "Uncommon", "color": "#1fc26b"},
    {"name": "Rare", "color": "#2f8cff"},
    {"name": "Epic", "color": "#a43dff"},
    {"name": "Legendary", "color": "#ff9a1a"},
    {"name": "Mythic", "color": "#ff2f8e"}
  ],
  "specimens": [
    {"id": "appendix", "name": "Appendix", "grade": 0, "fluid": "#f3e3a0", "body": "#e89a8f", "note": "Nobody knows what it does. Least of all the appendix.",
     "d": "M7 3c3-1 6 1 6 4 0 2-1 3-1 5s2 4 4 5c2 1 3 3 2 4s-3 1-5 0c-3-2-5-5-5-8 0-2 1-3 1-5 0-1-2-2-2-3s0-2 0-2z"},
    {"id": "tonsils", "name": "Tonsils", "grade": 0, "fluid": "#f6dfb3", "body": "#ee8f9a", "note": "Out with the ice cream era.",
     "d": "M3 12a4.5 6.5 0 1 0 9 0a4.5 6.5 0 1 0-9 0zM12 12a4.5 6.5 0 1 0 9 0a4.5 6.5 0 1 0-9 0z", "lines": "M6 10h.5M8 14h.5M15 11h.5M17 15h.5"},
    {"id": "gallstones", "name": "Gallstones", "grade": 0, "fluid": "#e9e6b4", "body": "#9a8a3e", "note": "Collected the hard way.",
     "d": "M4 18a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0zM11 19a4 3.2 0 1 0 8 0a4 3.2 0 1 0-8 0zM7 12a3 2.8 0 1 0 6 0a3 2.8 0 1 0-6 0zM14 12.5a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0zM10 6.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0z"},
    {"id": "wisdom-tooth", "name": "Wisdom tooth", "grade": 0, "fluid": "#d9eef3", "body": "#fbf3dc", "note": "Wiser out than in.",
     "d": "M6 4c2-1.5 4 0 6 0s4-1.5 6 0c2.2 1.8 1.4 5.4.6 7.6C17.8 14 18 20 16 20.5c-1.6.4-2-4.5-4-4.5s-2.4 4.9-4 4.5C6 20 6.2 14 5.4 11.6 4.6 9.4 3.8 5.8 6 4z"},
    {"id": "leech", "name": "Medicinal leech", "grade": 0, "fluid": "#cfe6c4", "body": "#3d3a46", "note": "Still on the payroll in microsurgery.",
     "d": "M3 15c0-4 4-6 8-6 3 0 4 2 7 2 2 0 3 1 3 2.5S19.5 16 17 16c-2 0-3 2-7 2-4 0-7-1-7-3z", "lines": "M7 10.5v6M10 10v7.5M13 10.5v7", "ink": "#6b6676"},
    {"id": "kidney-stone", "name": "Kidney stone", "grade": 0, "fluid": "#f2e7c0", "body": "#c49a4a", "note": "Small. Spiky. Memorable.",
     "d": "M12 3l2.2 4.6L19 6l-1.6 4.8L21 14l-4.8 1.2L16 20l-4-2.8L8 20l-.2-4.8L3 14l3.6-3.2L5 6l4.8 1.6z"},
    {"id": "finger-bone", "name": "Finger bone", "grade": 0, "fluid": "#dceef0", "body": "#e2cf9f", "note": "A phalanx. One of fourteen per hand.",
     "d": "M9 3a2.5 2.5 0 0 1 3 1 2.5 2.5 0 0 1 3-1 2.5 2.5 0 0 1 .5 4.6L15 16.4A2.5 2.5 0 0 1 15 21a2.5 2.5 0 0 1-3-1 2.5 2.5 0 0 1-3 1 2.5 2.5 0 0 1 0-4.6L8.5 7.6A2.5 2.5 0 0 1 9 3z"},
    {"id": "culture", "name": "Strep culture", "grade": 0, "fluid": "#f0d9e4", "body": "#b2508a", "note": "Do not open. Do not lick.",
     "d": "M4 7h6a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4zM12 13h7a2 2 0 0 1 0 4h-7a2 2 0 0 1 0-4zM6 15.5h3a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4zM13 5.5h4a2 2 0 0 1 0 4h-4a2 2 0 0 1 0-4z"},

    {"id": "pig-heart", "name": "Pig heart", "grade": 1, "fluid": "#f4d4cf", "body": "#c8414f", "note": "The classic biology lab dissection.",
     "d": "M8 4c-4 1-5 6-3 10 1.6 3 4.6 5.4 7 7 2.6-2 6-4.4 7.6-8 1.4-3.4.4-7.6-3.2-8-1.6-.2-2.8.4-3.6 1.4C12 4.6 10 3.6 8 4z", "lines": "M11 4.4V1.5M13.5 5V2", "ink": "#8e2633", "w": 1.8},
    {"id": "cow-eye", "name": "Cow’s eye", "grade": 1, "fluid": "#dbeaf0", "body": "#f1ece4", "note": "It is looking at you. Politely.",
     "d": "M12 3a9 9 0 1 0 .01 0z", "dark": "M12 8a4 4 0 1 0 .01 0z", "accent": "#3a2b25"},
    {"id": "kidney", "name": "Kidney", "grade": 1, "fluid": "#f0dcc4", "body": "#a3403f", "note": "Spare. Previous owner kept the other one.",
     "d": "M10 3c-5 0-7 4-7 9s3 9 7 9c3 0 4-2 3.4-4.4-.4-1.8-2-2.6-2-4.6s1.6-2.8 2-4.6C14 5 13 3 10 3z", "lines": "M13.4 12c2 0 3 1 3.6 3s.4 5 .4 6", "ink": "#e3c3a3", "w": 1.4},
    {"id": "tapeworm", "name": "Tapeworm", "grade": 1, "fluid": "#e6ecd0", "body": "#d8c27e", "note": "Several metres, neatly folded.",
     "stroke": 2.4, "d": "M4 4c4 0 6 2 4 4s-3 4 1 4 6 1 3 4-4 3 0 4 8 0 8 2"},
    {"id": "smokers-lung", "name": "Smoker’s lung", "grade": 1, "fluid": "#e2e0d6", "body": "#7d6b6b", "note": "The poster child of every health class.",
     "d": "M10.5 4v5c-1.4-1.4-4-1-5.4 1.6S3.4 18 4.6 19.6 9 20.4 10.5 17.6V4zM13.5 4v5c1.4-1.4 4-1 5.4 1.6s1.7 7.4.5 9-3.9.8-5.4-2V4z", "dark": "M6.5 13a1 1 0 1 0 .01 0zM8 16a.8.8 0 1 0 .01 0zM17 14a1 1 0 1 0 .01 0zM15.5 17.5a.8.8 0 1 0 .01 0z", "accent": "#2b2426"},
    {"id": "hairball", "name": "Trichobezoar", "grade": 1, "fluid": "#ece2cf", "body": "#6e4a35", "note": "A hairball. Fancy name, same hairball.",
     "d": "M4 13c0-5 3.6-8 8-8s8.4 3.6 8 8.4S16.4 20 12 20s-8-2.4-8-7z", "lines": "M6 10c3-2 6 2 9-1M5.5 14c4-1 7 2 12-1M8 17.5c3-.6 5 .8 8-.6", "ink": "#a57a5c", "w": 1},
    {"id": "vertebra", "name": "Vertebra", "grade": 1, "fluid": "#d7ebee", "body": "#dcc596", "note": "One of 33. Collect the set at your peril.",
     "d": "M7 8h10a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM10.5 15h3l1 6h-5zM5 11.5 1.5 10v3zM19 11.5l3.5-1.5v3z"},

    {"id": "brain", "name": "Human brain", "grade": 2, "fluid": "#f2e2e2", "body": "#eaa6ad", "note": "Gently used. Some memories included.",
     "d": "M6 7c-2.4 1-3 4-2 6-1 2 0 5 2.4 5.6.6 2 3 2.8 5 1.6 1.6 1.4 4.4 1 5.4-.8 2.4-.4 3.6-3 2.6-5 1.2-2 .4-4.6-1.8-5.4C17 6 14.6 4.6 12.4 5.4 10.6 4 7.6 4.6 6 7z", "lines": "M8 9c1.5 0 2 1.5 3.5 1M13 8c0 2 2 2 3 3.5M7 14c2 0 2.6 1.6 4.6 1.4M14 14.5c1 1.4 2.6 1 3.6 2M12 11v4", "ink": "#b96b76", "w": 1},
    {"id": "skeleton-hand", "name": "Skeleton hand", "grade": 2, "fluid": "#dce9ec", "body": "#dcc795", "note": "Waves goodbye to the robot.",
     "stroke": 1.7, "d": "M12 22v-7M12 15 8 12V6M12 15V4M12 15l3-2V5M12 15l5.5-1V9M12 15l-6 1-2-3"},
    {"id": "trepanned-skull", "name": "Trepanned skull", "grade": 2, "fluid": "#e7e4d8", "body": "#efe5cc", "note": "Ancient surgery. The patient survived.",
     "d": "M12 3c-4.6 0-8 3.2-8 7.6 0 2.6 1.2 4.2 2.6 5.2V20h10.8v-4.2c1.4-1 2.6-2.6 2.6-5.2C20 6.2 16.6 3 12 3z", "dark": "M7.4 11.4a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0zM12.4 11.4a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0zM12 14.5l-1 2h2zM14 5.8a1.3 1.3 0 1 0 .01 0z", "accent": "#4a3c33", "lines": "M9 18v2M11 18v2M13 18v2M15 18v2", "ink": "#8f8068", "w": 0.8},
    {"id": "phage", "name": "Bacteriophage", "grade": 2, "fluid": "#d9e8fb", "body": "#5b7bd6", "note": "Eats bacteria for breakfast. Literally.",
     "d": "M12 2l4 2.4v4.8L12 11.6 8 9.2V4.4zM11 11.6h2v6h-2z", "lines": "M11 17.6l-4 3.4M13 17.6l4 3.4M11 17.6l-2 4.4M13 17.6l2 4.4", "ink": "#3d58a8", "w": 1.2},
    {"id": "heart-valve", "name": "Mechanical heart valve", "grade": 2, "fluid": "#e0eef2", "body": "#9aa9b4", "note": "Ticks quietly. Lasts for decades.",
     "evenodd": true, "d": "M12 3a9 9 0 1 0 .01 0zM12 6.5a5.5 5.5 0 1 1-.01 0z", "lines": "M8.2 9.2l7.6 5.6M8.2 14.8l7.6-5.6", "ink": "#5f6d78", "w": 1.3},
    {"id": "glass-eye", "name": "Glass eye", "grade": 2, "fluid": "#e2f1f6", "body": "#fbfbf7", "note": "Hand-painted. Never blinks first.",
     "d": "M12 4a8 8 0 1 0 .01 0z", "dark": "M12 8.5a3.5 3.5 0 1 0 .01 0z", "accent": "#2a7fd8", "lines": "M12 11.2v1.6", "ink": "#0d2440", "w": 2.4},

    {"id": "diamond-stone", "name": "Diamond kidney stone", "grade": 3, "fluid": "#e4f5fb", "body": "#bfe9fb", "note": "Painful. Priceless.", "glow": "#9fe8ff",
     "d": "M7 4h10l4 5-9 12L3 9z", "lines": "M3 9h18M7 4l5 17M17 4l-5 17M9.5 4 12 9l2.5-5", "ink": "#6cb8d8", "w": 0.8},
    {"id": "beating-heart", "name": "Heart that still beats", "grade": 3, "fluid": "#ffd3d8", "body": "#ec2f4b", "note": "Nobody has the heart to stop it.", "glow": "#ff6b81", "pulse": true,
     "d": "M8 4c-4 1-5 6-3 10 1.6 3 4.6 5.4 7 7 2.6-2 6-4.4 7.6-8 1.4-3.4.4-7.6-3.2-8-1.6-.2-2.8.4-3.6 1.4C12 4.6 10 3.6 8 4z", "lines": "M11 4.4V1.5M13.5 5V2", "ink": "#a11730", "w": 1.8},
    {"id": "thinking-brain", "name": "Brain that’s still thinking", "grade": 3, "fluid": "#e5dcff", "body": "#f0a8c4", "note": "Currently working on the robot answer.", "glow": "#b28cff",
     "d": "M6 7c-2.4 1-3 4-2 6-1 2 0 5 2.4 5.6.6 2 3 2.8 5 1.6 1.6 1.4 4.4 1 5.4-.8 2.4-.4 3.6-3 2.6-5 1.2-2 .4-4.6-1.8-5.4C17 6 14.6 4.6 12.4 5.4 10.6 4 7.6 4.6 6 7z", "lines": "M8 9c1.5 0 2 1.5 3.5 1M13 8c0 2 2 2 3 3.5M7 14c2 0 2.6 1.6 4.6 1.4M14 14.5c1 1.4 2.6 1 3.6 2M3 2.5l1.6 1.6M21 2.5l-1.6 1.6M12 .5V2", "ink": "#8c5cff", "w": 1},
    {"id": "spare-dna", "name": "Spare DNA", "grade": 3, "fluid": "#d8f4ee", "body": "#18b58f", "note": "In case of emergency, unzip.", "glow": "#6ff0cf",
     "stroke": 1.6, "d": "M8 2c0 5 8 5 8 10s-8 5-8 10M16 2c0 5-8 5-8 10s8 5 8 10", "lines": "M9 5h6M9.6 9h4.8M9.6 15h4.8M9 19h6", "ink": "#0d8a6b", "w": 1},
    {"id": "antidote-bezoar", "name": "Antidote bezoar", "grade": 3, "fluid": "#eaf0d2", "body": "#8a9c3e", "note": "Medieval kings swore by it. Science didn’t.", "glow": "#d9f26a",
     "d": "M12 4c5 0 8 3.6 8 8s-3.6 8-8 8-8-3.4-8-8 3-8 8-8z", "lines": "M8 10c2-2 6-2 8 1M8 14c2 2 6 2 8-1", "ink": "#c8db7a", "w": 1.2},

    {"id": "golden-appendix", "name": "The Golden Appendix", "grade": 4, "fluid": "#fff1c4", "body": "#f3b81c", "note": "Finally, a use for it.", "glow": "#ffd34d",
     "d": "M7 3c3-1 6 1 6 4 0 2-1 3-1 5s2 4 4 5c2 1 3 3 2 4s-3 1-5 0c-3-2-5-5-5-8 0-2 1-3 1-5 0-1-2-2-2-3s0-2 0-2z", "lines": "M8 5.5c1.5-.5 2.6.2 3 1.2", "ink": "#fff6c9", "w": 1.2},
    {"id": "hippocratic-quill", "name": "Hippocratic quill", "grade": 4, "fluid": "#f6efe1", "body": "#fbfaf4", "note": "First, do no typos.", "glow": "#fff0b0",
     "d": "M19 2C11 4 6 10 5 18l-1.6 4 2.4-3c8-1 13-7 13.2-17z", "lines": "M5.8 19C9 13 12.5 8.5 17 4", "ink": "#c9b48a", "w": 1},
    {"id": "unicorn-horn", "name": "Unicorn horn", "grade": 4, "fluid": "#f1e4ff", "body": "#f5f0ff", "note": "Pharmacies sold it for centuries. It was narwhal.", "glow": "#e0b8ff",
     "d": "M10 22 12 2l2 20z", "lines": "M10.4 18l3.4-2M10.8 14l2.6-1.6M11.2 10l2-1.2M11.6 6.4l1-.6", "ink": "#b48ee0", "w": 1},
    {"id": "rod-of-asclepius", "name": "Rod of Asclepius", "grade": 4, "fluid": "#e3f2ea", "body": "#2f9c6a", "note": "The real symbol of medicine. Snake included.", "glow": "#8ff0bd",
     "stroke": 1.8, "d": "M15 4c-3 0-5 2-3 3.5s4 2 1.5 4-5 1.5-2.5 3.5 3.5 2 1 4", "lines": "M12 2v20", "ink": "#8c6a3f", "w": 1.6},

    {"id": "original-helix", "name": "The Original Helix", "grade": 5, "fluid": "#e9ddff", "body": "#ff4fa3", "note": "Where it all began. Do not unzip.", "glow": "#ff8ad0", "rainbow": true,
     "stroke": 1.9, "d": "M8 2c0 5 8 5 8 10s-8 5-8 10M16 2c0 5-8 5-8 10s8 5 8 10", "lines": "M9 5h6M9.6 9h4.8M9.6 15h4.8M9 19h6", "ink": "#ffd34d", "w": 1.1},
    {"id": "third-eye", "name": "Third eye", "grade": 5, "fluid": "#dcd2ff", "body": "#fff7e6", "note": "It has seen every answer. It won’t say.", "glow": "#9c7bff", "rainbow": true,
     "d": "M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7S5 17 2 12z", "dark": "M12 8a4 4 0 1 0 .01 0z", "accent": "#6a2cff", "lines": "M12 1v2M4 3.5l1.4 1.4M20 3.5l-1.4 1.4M12 11v2", "ink": "#ffcf3d", "w": 1.4},
    {"id": "philosophers-gallstone", "name": "The Philosopher’s Gallstone", "grade": 5, "fluid": "#ffd9d2", "body": "#e8173c", "note": "Turns lead into gold. Turns gold into a second opinion.", "glow": "#ff6b4a", "rainbow": true,
     "d": "M12 2.5 19 7v10l-7 4.5L5 17V7z", "lines": "M5 7l7 4.5L19 7M12 11.5v10", "ink": "#ff9a8a", "w": 1}
  ]
}/*end*/

const GRADES = SPECIMEN_DATA.grades
const SPECIMENS = SPECIMEN_DATA.specimens
const specimenById = Object.fromEntries(SPECIMENS.map(s => [s.id, s]))

// FNV-1a over the key, then mulberry32. Unsigned 32-bit throughout so the
// Python copy in server.py reproduces every roll.
function hash32(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = ((t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t) >>> 0
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// One roll per answered case: does it drop, which grade, which jar, gilded?
function rollSpecimen(seed, day, index, tier) {
  if (!(tier >= 0)) return null
  const r = seeded(hash32(seed + '|' + day + '|' + index + '|' + tier))
  if (r() >= SPECIMEN_DATA.dropChance[tier]) return null
  const odds = SPECIMEN_DATA.gradeOdds[tier]
  let u = r() * 100, grade = 0
  while (grade < odds.length - 1 && u >= odds[grade]) { u -= odds[grade]; grade++ }
  const pool = SPECIMENS.filter(s => s.grade === grade)
  const spec = pool[Math.floor(r() * pool.length)]
  return { id: spec.id, grade, gilded: r() < SPECIMEN_DATA.gilded, case: index }
}
function roundDrops(seed, day, tierList) {
  return tierList.map((t, i) => rollSpecimen(seed, day, i, t)).filter(Boolean)
}

// Chance that a single answer of this tier drops a jar of this grade.
function dropOdds(tier, grade) {
  return SPECIMEN_DATA.dropChance[tier] * SPECIMEN_DATA.gradeOdds[tier][grade] / 100
}

function specimenArt(spec, ink) {
  const fill = spec.stroke ? 'none' : spec.body
  const line = spec.stroke ? ' stroke="' + spec.body + '" stroke-width="' + spec.stroke + '"' : ''
  return '<path d="' + spec.d + '" fill="' + fill + '"' + line + (spec.evenodd ? ' fill-rule="evenodd"' : '') + '/>' +
    (spec.dark ? '<path d="' + spec.dark + '" fill="' + (ink || spec.accent) + '"/>' : '') +
    (spec.lines ? '<path d="' + spec.lines + '" fill="none" stroke="' + (ink || spec.ink) + '" stroke-width="' + (spec.w || 1) + '"/>' : '')
}

// A glass jar in SVG. Locked jars show only a silhouette.
function jarSVG(spec, { gilded = false, locked = false, label = '' } = {}) {
  const grade = GRADES[spec.grade]
  const fluid = locked ? '#c9d6da' : spec.fluid
  const lid = gilded ? '#f1b51c' : locked ? '#9fb0b5' : '#5d7480'
  const inner = locked
    ? '<g transform="translate(8 20)" opacity=".38">' + specimenArt({ ...spec, body: '#2c4048' }, '#2c4048') + '</g>'
    : '<g transform="translate(8 20)" class="spec">' + specimenArt(spec) + '</g>'
  const classes = 'jar g' + spec.grade + (gilded ? ' gilded' : '') + (locked ? ' locked' : '') +
    (!locked && spec.pulse ? ' pulse' : '') + (!locked && spec.rainbow ? ' rainbow' : '')
  return '<svg viewBox="0 0 40 52" class="' + classes + '" style="--g:' + grade.color + ';--glow:' + (spec.glow || grade.color) + '" role="img" aria-label="' +
    (label || (locked ? 'Undiscovered ' + grade.name.toLowerCase() + ' specimen' : spec.name)) + '" stroke-linecap="round" stroke-linejoin="round">' +
    '<ellipse cx="20" cy="50.2" rx="15" ry="1.8" fill="#0b2a3326"/>' +
    '<rect x="5" y="11" width="30" height="39" rx="7" fill="#eef8fa" fill-opacity=".5" stroke="#a9c6cd" stroke-width="1.1"/>' +
    '<rect x="6.3" y="16" width="27.4" height="32.7" rx="6" fill="' + fluid + '" fill-opacity=".85"/>' +
    (spec.glow && !locked ? '<ellipse class="halo" cx="20" cy="32" rx="11" ry="12" fill="' + spec.glow + '" opacity=".45"/>' : '') +
    inner +
    '<ellipse cx="20" cy="16.3" rx="13.4" ry="1.5" fill="#fff" fill-opacity=".45"/>' +
    '<path d="M9.4 15.5v29" stroke="#fff" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/>' +
    '<path d="M30.8 20v20" stroke="#fff" stroke-opacity=".25" stroke-width="1.2" stroke-linecap="round"/>' +
    '<rect x="7" y="4" width="26" height="8" rx="2.4" fill="' + lid + '"/>' +
    '<rect x="7" y="4" width="26" height="2.6" rx="1.3" fill="#fff" fill-opacity="' + (gilded ? '.55' : '.3') + '"/>' +
    '<circle cx="20" cy="8.6" r="1.9" fill="' + (locked ? '#c6d3d7' : grade.color) + '" stroke="#fff" stroke-width=".8"/>' +
    (gilded && !locked ? '<path class="glint" d="M31 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9zM8.5 41l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="#fff6c2"/>' : '') +
    '</svg>'
}
