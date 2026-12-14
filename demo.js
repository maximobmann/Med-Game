// Each row is one distinct answer [points, display name, ...accepted aliases].
// The author chooses the score once per answer, independent of response volume.
// Each tier is a layer of the body. Rarer answers send the cell deeper.
const tiers = [
  { name: 'Skin',        points: 10,  color: '#f08a64', ink: '#3d1406', note: 'The answers most people think of first.' },
  { name: 'Tissue',      points: 25,  color: '#d9466c', ink: '#ffffff', note: 'Familiar, but a step past the obvious.' },
  { name: 'Bloodstream', points: 50,  color: '#b3163b', ink: '#ffffff', note: 'Less common answers that take real recall.' },
  { name: 'Cell',        points: 75,  color: '#7c4dea', ink: '#ffffff', note: 'Specialist knowledge.' },
  { name: 'Nucleus',     points: 100, color: '#2f62e0', ink: '#ffffff', note: 'Unusual details few players reach.' },
  { name: 'Helix',       points: 150, color: '#f6b72a', ink: '#2e1d00', note: 'Only one or two answers per question reach the helix.' },
]

const samples = [
  {
    topic: 'Anatomy', icon: 'skull', art: 'skull', prompt: 'Name one of the 22 bones of the human skull.',
    hint: 'Think of the bones around your eyes, your jaw, or the roof of your mouth.',
    answers: [
      [10,'Mandible','jawbone','lower jaw','jaw','mandibular bone'],
      [10,'Frontal bone','frontal','forehead'], [25,'Parietal bone','parietal'],
      [25,'Temporal bone','temporal'], [50,'Occipital bone','occipital'],
      [50,'Maxilla','maxillae','upper jaw','maxillary','maxillary bone'], [50,'Zygomatic bone','zygomatic','cheekbone','malar bone'],
      [75,'Sphenoid bone','sphenoid'], [75,'Nasal bone','nasal'],
      [100,'Ethmoid bone','ethmoid'], [100,'Vomer','vomer bone'], [100,'Lacrimal bone','lacrimal'],
      [150,'Palatine bone','palatine'], [150,'Inferior nasal concha','inferior nasal turbinate','inferior turbinate','inferior concha','inferior nasal conchae'],
    ]
  },
  {
    topic: 'Physiology', icon: 'pulse', art: 'pituitary', prompt: 'Name a hormone released by the pituitary gland.',
    hint: 'Think of growth, milk production, or the regulation of other endocrine glands.',
    answers: [
      [10,'Growth hormone','GH','HGH','somatotropin','human growth hormone'],
      [10,'Oxytocin'], [25,'Antidiuretic hormone','ADH','vasopressin','AVP','arginine vasopressin'],
      [25,'Prolactin','PRL'], [50,'Thyroid-stimulating hormone','TSH','thyrotropin'],
      [50,'Follicle-stimulating hormone','FSH'], [75,'Luteinizing hormone','LH','luteinising hormone'],
      [100,'Adrenocorticotropic hormone','ACTH','corticotropin','adrenocorticotrophic hormone'],
      [150,'Beta-endorphin','β-endorphin']
    ]
  },
  {
    topic: 'Biochemistry', icon: 'dna', art: 'molecule', prompt: 'Name one of the 20 standard amino acids.',
    hint: 'Consider the amino acids you get from your diet or the simplest one, with only hydrogen as its side chain.',
    answers: [
      [10,'Glycine','Gly'], [10,'Alanine','Ala'], [10,'Leucine','Leu'], [25,'Tryptophan','Trp'],
      [25,'Lysine','Lys'], [25,'Valine','Val'], [25,'Glutamine','Gln'], [50,'Arginine','Arg'],
      [50,'Cysteine','Cys'], [50,'Proline','Pro'], [50,'Tyrosine','Tyr'], [75,'Serine','Ser'],
      [75,'Isoleucine','Ile'], [75,'Histidine','His'], [75,'Glutamic acid','Glu','glutamate'],
      [100,'Phenylalanine','Phe'], [100,'Methionine','Met'], [100,'Aspartic acid','Asp','aspartate'],
      [150,'Threonine','Thr'], [150,'Asparagine','Asn']
    ]
  },
  {
    topic: 'Neurology', icon: 'pulse', art: 'brain', prompt: 'Name one of the 12 cranial nerves.',
    hint: 'Start with smell or vision. Several other nerves help control eye movement.',
    answers: [
      [10,'Optic','CN II','CN 2'], [10,'Vagus','CN X','CN 10'], [10,'Olfactory','CN I','CN 1'],
      [25,'Facial','CN VII','CN 7'], [25,'Trigeminal','CN V','CN 5'],
      [50,'Oculomotor','CN III','CN 3'], [50,'Vestibulocochlear','CN VIII','CN 8','auditory','acoustic'],
      [75,'Glossopharyngeal','CN IX','CN 9'], [75,'Hypoglossal','CN XII','CN 12'],
      [100,'Trochlear','CN IV','CN 4'], [150,'Abducens','CN VI','CN 6','abducent'],
      [150,'Accessory','CN XI','CN 11','spinal accessory']
    ]
  },
  {
    topic: 'Nutrition', icon: 'dna', art: 'citrus', prompt: 'Name one of the 13 essential vitamins.',
    hint: 'A letter or a B vitamin with its number works. Some vitamins are also known by their chemical names.',
    answers: [
      [10,'Vitamin C','ascorbic acid','ascorbate'], [10,'Vitamin D','calciferol','D2','D3','cholecalciferol','ergocalciferol'],
      [25,'Vitamin B12','cobalamin','cyanocobalamin'], [25,'Vitamin A','retinol'],
      [50,'Vitamin K','phylloquinone','K1','K2'], [50,'Vitamin E','tocopherol'],
      [75,'Vitamin B6','pyridoxine'], [75,'Vitamin B9','folate','folic acid'], [100,'Vitamin B1','thiamine','thiamin'],
      [100,'Vitamin B3','niacin'], [100,'Vitamin B7','biotin'], [100,'Vitamin B2','riboflavin'], [150,'Vitamin B5','pantothenic acid']
    ]
  },
  {
    topic: 'Pharmacology', icon: 'pulse', art: 'capsule', prompt: 'Name a statin used to lower cholesterol.',
    hint: 'Most generic names in this drug class end in “statin”. Brand names work too.',
    answers: [
      [10,'Atorvastatin','Lipitor'], [25,'Rosuvastatin','Crestor'], [50,'Simvastatin','Zocor'],
      [75,'Pravastatin','Pravachol'], [100,'Lovastatin','Mevacor','Altoprev'],
      [100,'Fluvastatin','Lescol'], [150,'Pitavastatin','Livalo','Zypitamag']
    ]
  },
  {
    topic: 'Anatomy', icon: 'skull', art: 'wrist', prompt: 'Name one of the eight carpal bones.',
    hint: 'These small wrist bones sit in two rows between the forearm and the hand.',
    answers: [
      [10,'Scaphoid','carpal navicular'], [25,'Lunate','semilunar'],
      [50,'Hamate','unciform'], [50,'Trapezium','greater multangular'],
      [75,'Capitate','os magnum'], [100,'Trapezoid','lesser multangular'],
      [100,'Pisiform','pisiforme'], [150,'Triquetrum','triquetral','triquetral bone','cuneiform']
    ]
  }
]

function normalize(question, text) {
  let value = text.trim().toLowerCase().replace(/^the\s+/, '')
  if (question.topic === 'Anatomy') value = value.replace(/ bones?$/, '')
  if (question.topic === 'Neurology') value = value.replace(/ nerve$/, '').replace(/^cranial nerve /, 'cn ')
  if (question.topic === 'Nutrition') value = value.replace(/^vitamin\s*/, '')
  return value.replace(/[\s-]+/g, '')
}

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = row
  }
  return previous[b.length]
}

// Exact names first. Then forgive one typo (two in long words) when only one answer is that close.
function matchAnswer(question, text) {
  const key = normalize(question, text)
  if (!key) return null
  let row = question.answers.find(([, ...names]) => names.some(name => normalize(question, name) === key))
  let corrected = false
  if (!row && key.length >= 5 && /^[a-z]+$/.test(key)) {
    let closest = key.length >= 9 ? 3 : 2, found = []
    for (const answer of question.answers) {
      for (const name of answer.slice(1)) {
        const other = normalize(question, name)
        if (other.length < 5) continue
        const d = distance(key, other)
        if (d < closest) { closest = d; found = [answer] }
        else if (d === closest && !found.includes(answer)) found.push(answer)
      }
    }
    if (found.length === 1) { row = found[0]; corrected = true }
  }
  if (!row) return null
  const [points, label] = row
  return { label, tier: tiers.find(tier => tier.points === points), corrected }
}

function tierSize(question, tier) {
  return question.answers.filter(([points]) => points === tier.points).length
}
