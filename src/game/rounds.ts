// Round generation and scoring. Pure code with no browser APIs, so the
// Cloudflare Worker can rebuild a daily puzzle and check a submitted score.
import { type Brand, BRANDS, isColourful } from './brands'
import { type HSB, deltaE2000, hexToHsb } from './colour'
import { type Rng, makeRng, pick, shuffle } from './rng'

export type Difficulty = 'easy' | 'medium' | 'hard'
export type RoundType = 'colour' | 'missing' | 'fake' | 'name'

export const ROUND_NAMES: Record<RoundType, string> = {
  colour: 'Colour match',
  missing: 'Missing piece',
  fake: 'Spot the fake',
  name: 'Name that logo',
}

export const ROUND_LESSONS: Record<RoundType, string> = {
  colour: 'Brand colours are specified to the exact value. A few degrees of hue is the difference between on-brand and off-brand.',
  missing: 'Strong marks are built from a few distinct shapes. Recognising the parts is how designers spot a badly redrawn logo.',
  fake: 'Counterfeits and sloppy reproductions get the small things wrong: proportion, angle, weight and colour.',
  name: 'The best logos are recognisable from shape alone, even in one flat colour. That is why brands test their marks in silhouette.',
}

export interface Settings {
  memoriseMs: number // how long the real colour is shown before Colour match
  colourTime: number // seconds to rebuild a colour
  choiceTime: number // seconds for the pick-one rounds
  options: number // choices in Spot the fake
  colourLimit: number // colour difference that scores zero
  fakeStrength: number // 1 = obvious, smaller = subtler
  tiers: number // which brands can appear: 1 = only the most famous
  nameInColour: boolean
}

// Colour rounds are generous (you see the colour first, and near misses score well);
// the pick-one rounds are quick and subtle.
export const SETTINGS: Record<Difficulty, Settings> = {
  easy: { memoriseMs: 3000, colourTime: 30, choiceTime: 15, options: 3, colourLimit: 45, fakeStrength: 0.7, tiers: 1, nameInColour: true },
  medium: { memoriseMs: 2000, colourTime: 25, choiceTime: 10, options: 4, colourLimit: 38, fakeStrength: 0.4, tiers: 2, nameInColour: false },
  hard: { memoriseMs: 1200, colourTime: 20, choiceTime: 7, options: 4, colourLimit: 30, fakeStrength: 0.25, tiers: 3, nameInColour: false },
}

export interface Tamper {
  flip?: boolean
  rotate?: number
  squash?: number // horizontal scale
  hue?: number // degrees of hue shift
  stroke?: number // extra outline width (thickens the shapes)
}

export interface QuadOption { slug: string; quad: number; flip?: boolean }

export interface ColourRound { type: 'colour'; brand: string; target: HSB }
export interface MissingRound { type: 'missing'; brand: string; quad: number; options: QuadOption[]; correct: number }
export interface FakeRound { type: 'fake'; brand: string; fake: Tamper; options: number; correct: number; tell: string }
export interface NameRound { type: 'name'; brand: string; options: string[]; correct: number }
export type Round = ColourRound | MissingRound | FakeRound | NameRound

export type Answer = { type: 'colour'; value: HSB } | { type: 'choice'; index: number } | null

const pool = (d: Difficulty, used: Set<string>, filter: (b: Brand) => boolean = () => true) =>
  BRANDS.filter((b) => b.tier <= SETTINGS[d].tiers && !used.has(b.slug) && filter(b))

function colourRound(r: Rng, d: Difficulty, used: Set<string>): ColourRound {
  const b = pick(r, pool(d, used, isColourful))
  return { type: 'colour', brand: b.slug, target: hexToHsb(b.hex) }
}

function missingRound(r: Rng, d: Difficulty, used: Set<string>): MissingRound {
  const b = pick(r, pool(d, used, (x) => x.quads.filter((q) => q > 0.2).length >= 2))
  const quad = pick(r, [0, 1, 2, 3].filter((q) => b.quads[q] > 0.2))
  const answer: QuadOption = { slug: b.slug, quad }
  const options: QuadOption[] = [answer]
  // Hard: the right piece, but flipped. Otherwise pieces from other logos, from the same corner.
  if (d !== 'easy' && b.mirrorDiff > 0.15) options.push({ slug: b.slug, quad, flip: true })
  const others = decoys(r, b, pool(d, used, (x) => x.slug !== b.slug && x.quads[quad] > 0.2), 4, d)
  for (const o of others) {
    if (options.length >= 4) break
    options.push({ slug: o.slug, quad })
  }
  const shuffled = shuffle(r, options)
  return { type: 'missing', brand: b.slug, quad, options: shuffled, correct: shuffled.indexOf(answer) }
}

function fakeRound(r: Rng, d: Difficulty, used: Set<string>): FakeRound {
  const s = SETTINGS[d]
  const b = pick(r, pool(d, used))
  const k = s.fakeStrength
  const kinds: string[] = ['rotate', 'squash', 'stroke']
  if (b.mirrorDiff > 0.15) kinds.push('flip', 'flip')
  if (isColourful(b)) kinds.push('hue')
  const kind = pick(r, kinds)
  let fake: Tamper = {}
  let tell = ''
  const sign = r() < 0.5 ? -1 : 1
  switch (kind) {
    case 'flip':
      fake = { flip: true }
      tell = 'The fake was mirrored.'
      break
    case 'rotate':
      fake = { rotate: sign * Math.round(20 * k) }
      tell = `The fake was tilted by ${Math.round(20 * k)}°.`
      break
    case 'squash':
      fake = { squash: Math.round((1 - 0.3 * k) * 100) / 100 }
      tell = 'The fake was squashed sideways.'
      break
    case 'stroke':
      fake = { stroke: Math.round(1.4 * k * 100) / 100 }
      tell = 'The fake was made heavier.'
      break
    case 'hue':
      fake = { hue: sign * Math.max(3, Math.round(16 * k)) }
      tell = `The fake's colour was shifted ${Math.max(3, Math.round(16 * k))}° round the colour wheel.`
      break
  }
  return { type: 'fake', brand: b.slug, fake, options: s.options, correct: Math.floor(r() * s.options), tell }
}

/** How easily two brands could be confused: same first letter, similar colour, similar shape. */
function lookalike(a: Brand, b: Brand): number {
  let score = 0
  if (a.title[0].toLowerCase() === b.title[0].toLowerCase()) score += 3
  if (a.title.slice(0, 2).toLowerCase() === b.title.slice(0, 2).toLowerCase()) score += 1
  const dE = deltaE2000(hexToHsb(a.hex), hexToHsb(b.hex))
  if (dE < 12) score += 2.5
  else if (dE < 25) score += 1.2
  score += Math.max(0, 1 - Math.abs(a.fill - b.fill) * 4)
  return score
}

/** Pick n decoys, favouring lookalikes (stronger on harder levels), with some randomness. */
function decoys(r: Rng, target: Brand, candidates: Brand[], n: number, d: Difficulty): Brand[] {
  const weight = d === 'easy' ? 0.6 : d === 'medium' ? 1 : 1.4
  return candidates
    .map((c) => ({ c, s: lookalike(target, c) * weight + r() * 2.2 }))
    .sort((x, y) => y.s - x.s)
    .slice(0, n)
    .map((x) => x.c)
}

function nameRound(r: Rng, d: Difficulty, used: Set<string>): NameRound {
  const b = pick(r, pool(d, used))
  const candidates = BRANDS.filter((x) => x.slug !== b.slug && x.tier <= Math.max(2, SETTINGS[d].tiers))
  const opts = shuffle(r, [b.title, ...decoys(r, b, candidates, 3, d).map((x) => x.title)])
  return { type: 'name', brand: b.slug, options: opts, correct: opts.indexOf(b.title) }
}

export function makeGame(seed: string, d: Difficulty, count = 5): Round[] {
  const r = makeRng(seed)
  const all: RoundType[] = ['colour', 'missing', 'fake', 'name']
  const types = shuffle(r, all)
  // The fifth round is always a second Colour match: it is the signature round.
  while (types.length < count) types.push('colour')
  const used = new Set<string>()
  return types.slice(0, count).map((t) => {
    const round =
      t === 'colour' ? colourRound(r, d, used) : t === 'missing' ? missingRound(r, d, used) : t === 'fake' ? fakeRound(r, d, used) : nameRound(r, d, used)
    used.add(round.brand)
    return round
  })
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function scoreRound(round: Round, answer: Answer, d: Difficulty): number {
  if (!answer) return 0
  if (round.type === 'colour') {
    if (answer.type !== 'colour') return 0
    const v = answer.value
    if (![v.h, v.s, v.b].every((n) => Number.isFinite(n))) return 0
    const dE = deltaE2000(round.target, v)
    return round2(10 * (1 - Math.pow(Math.min(1, dE / SETTINGS[d].colourLimit), 1.5)))
  }
  return answer.type === 'choice' && answer.index === round.correct ? 10 : 0
}

export function scoreGame(rounds: Round[], answers: Answer[], d: Difficulty) {
  const per = rounds.map((r, i) => scoreRound(r, answers[i] ?? null, d))
  return { per, total: round2(per.reduce((a, b) => a + b, 0)) }
}
