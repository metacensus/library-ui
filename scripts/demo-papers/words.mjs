// Seeded randomness and invented words. Nothing here calls Math.sin, cos, log,
// pow or exp, whose last bit a platform's libm may vary: the papers' bytes are
// the same on every machine.

/** A mulberry32 stream. */
export function mulberry32(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The stream for one purpose of one paper, so editing a purpose shifts no other. */
export function stream(seed, purpose) {
  let h = 2166136261
  for (const c of purpose) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return mulberry32(seed ^ h)
}

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)]

const onsets = 'b d f g k l m n p r s t v z br st tr kl sh ch gr pl'.split(' ')
const vowels = 'a e i o u a e o ae ou'.split(' ')
const codas = ['', '', '', 'n', 'r', 's', 'l', 'm', 't', 'k']

/** About 400 invented words, the short ones first. */
export function vocabulary(seed) {
  const rnd = stream(seed, 'vocabulary')
  const words = new Set()
  while (words.size < 400) {
    let word = ''
    const syllables = 1 + Math.floor(rnd() * rnd() * 3)
    for (let i = 0; i < syllables; i++)
      word += pick(rnd, onsets) + pick(rnd, vowels) + pick(rnd, codas)
    words.add(word)
  }
  return [...words].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
}

/** A word drawn with weight toward the front of the list, as function words recur. */
export const draw = (rnd, vocab) => {
  const u = rnd()
  return vocab[Math.floor(vocab.length * u * u)]
}

/** The words of one sentence of 6 to 18, capitalised, with commas and a stop. */
export function sentence(rnd, vocab) {
  const words = Array.from({ length: 6 + Math.floor(rnd() * 13) }, () =>
    draw(rnd, vocab),
  )
  words[0] = words[0][0].toUpperCase() + words[0].slice(1)
  for (let i = 3; i < words.length - 2; i++) if (rnd() < 0.1) words[i] += ','
  words[words.length - 1] += '.'
  return words
}

/** The words of a paragraph of `count` sentences, 4 to 7 when not given. */
export function paragraph(rnd, vocab, count = 4 + Math.floor(rnd() * 4)) {
  return Array.from({ length: count }, () => sentence(rnd, vocab)).flat()
}

/** Two to four words, capitalised. */
export function title(rnd, vocab) {
  const words = Array.from({ length: 2 + Math.floor(rnd() * 3) }, () =>
    draw(rnd, vocab),
  )
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

/** A reference line: invented initials, a name, words, a year and a volume. */
export function reference(rnd, vocab) {
  const initial = () => 'ABCDEFGHJKLMNPRSTVWZ'[Math.floor(rnd() * 20)]
  const name = draw(rnd, vocab)
  return [
    `${initial()}. ${name[0].toUpperCase()}${name.slice(1)},`,
    ...Array.from({ length: 4 + Math.floor(rnd() * 4) }, () =>
      draw(rnd, vocab),
    ),
    `${1990 + Math.floor(rnd() * 34)},`,
    `vol. ${1 + Math.floor(rnd() * 90)}.`,
  ]
}

/** A number with `digits` decimals in [0, `max`). */
export const number = (rnd, max, digits = 1) => (rnd() * max).toFixed(digits)
