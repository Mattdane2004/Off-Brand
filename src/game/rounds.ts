// Round generation and scoring. Pure code with no browser APIs, so the
// Cloudflare Worker can rebuild a daily puzzle and check a submitted score.
import { type Brand, BRANDS as CURRENT_BRANDS, LEGACY_BRANDS, isColourful } from './brands'
import { type HSB, deltaE2000, hexToHsb } from './colour'
import { type Rng, makeRng, pick, shuffle } from './rng'
import { GROUPS, MEANINGS, MEANINGS_V2 } from './trivia'

export type Difficulty = 'easy' | 'medium' | 'hard'
export type RoundType = 'colour' | 'real' | 'missing' | 'name' | 'zoom' | 'blur' | 'swap' | 'odd' | 'meaning' | 'fake'

/** The rounds a new game draws from. 'fake' and 'missing' are only kept so earlier dailies still replay. */
export const PLAYABLE: RoundType[] = ['colour', 'real', 'name', 'zoom', 'swap', 'odd', 'meaning']
/** What dailies on 15 and 16 December 2026 drew from (Blur reveal was later removed). */
const PLAYABLE_V2: RoundType[] = ['colour', 'real', 'name', 'zoom', 'blur', 'swap', 'odd', 'meaning']

export const ROUND_NAMES: Record<RoundType, string> = {
  colour: 'Colour match',
  real: 'Spot the real',
  missing: 'Missing piece',
  name: 'Name that logo',
  zoom: 'Zoom in',
  blur: 'Blur reveal',
  swap: 'Colour swap',
  odd: 'Odd one out',
  meaning: 'Hidden meaning',
  fake: 'Spot the fake',
}

export const ROUND_BLURBS: Record<RoundType, string> = {
  colour: 'Rebuild a brand colour',
  real: 'Three fakes, one genuine',
  missing: 'Find the missing piece',
  name: 'Name the mark',
  zoom: 'Name it from a close-up',
  blur: 'Name it through the blur',
  swap: 'Two brands swapped colours',
  odd: 'Which one doesn’t belong?',
  meaning: 'The story behind the mark',
  fake: 'Find the fake',
}

export const ROUND_LESSONS: Record<RoundType, string> = {
  colour: 'Brand colours are specified to the exact value. A few degrees of hue is the difference between on-brand and off-brand.',
  real: 'Counterfeits and sloppy reproductions get the small things wrong: proportion, angle, weight and colour.',
  missing: 'Strong marks are built from a few distinct shapes. Recognising the parts is how designers spot a badly redrawn logo.',
  name: 'The best logos are recognisable from shape alone, even in one flat colour. That is why brands test their marks in silhouette.',
  zoom: 'A good mark has details that are unmistakably its own, even up close.',
  blur: 'Designers squint at logos to test them. If the shape still reads when blurred, it will work tiny on a phone or far away on a billboard.',
  swap: 'Colour does a lot of the recognising. Put a logo in a rival’s colours and it starts to feel wrong straight away.',
  odd: 'Brands in the same field often share a visual language, which is why standing out is so hard.',
  meaning: 'Many famous marks hide a story. Knowing it is part of what makes people attached to a brand.',
  fake: 'Counterfeits and sloppy reproductions get the small things wrong: proportion, angle, weight and colour.',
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
  stretch?: number // vertical scale
  hue?: number // degrees of hue shift
  sat?: number // saturation change, points out of 100
  bri?: number // brightness change, points out of 100
  stroke?: number // extra outline width (thickens the shapes)
}

/** A piece of a logo: one cell of a 2 x 2 or 3 x 3 grid, optionally flipped or turned. */
export interface PieceOption { slug: string; cell: number; flip?: boolean; rot?: number }

export interface ColourRound { type: 'colour'; brand: string; target: HSB }
export interface RealRound { type: 'real'; brand: string; tiles: (Tamper | null)[]; correct: number; tells: string[] }
export interface MissingRound { type: 'missing'; brand: string; grid: 2 | 3; cell: number; options: PieceOption[]; correct: number }
export interface NameRound { type: 'name'; brand: string; options: string[]; correct: number; view?: [number, number, number] }
export interface ZoomRound { type: 'zoom' | 'blur'; brand: string; options: string[]; correct: number; focus: [number, number] }
export interface SwapRound { type: 'swap'; brand: string; logos: string[]; swapped: [number, number] }
export interface OddRound { type: 'odd'; brand: string; logos: string[]; correct: number; group: string; other: string }
export interface MeaningRound { type: 'meaning'; brand: string; options: string[]; correct: number; fact: string }
export interface FakeRound { type: 'fake'; brand: string; fake: Tamper; options: number; correct: number; tell: string }
export type Round =
  | ColourRound
  | RealRound
  | MissingRound
  | NameRound
  | ZoomRound
  | SwapRound
  | OddRound
  | MeaningRound
  | FakeRound

/** t = seconds taken and misses = wrong picks before the right one, for Zoom in and Blur reveal. */
export type Answer =
  | { type: 'colour'; value: HSB }
  | { type: 'choice'; index: number; t?: number; misses?: number[] }
  | { type: 'pair'; a: number; b: number }
  | null

/** How many things there are to tap in a round. */
export function choiceCount(round: Round): number {
  switch (round.type) {
    case 'colour':
      return 0
    case 'real':
      return round.tiles.length
    case 'fake':
      return round.options
    case 'swap':
    case 'odd':
      return round.logos.length
    default:
      return round.options.length
  }
}

/**
 * The brand list the generator draws from. Older dailies are rebuilt from the list as it was then,
 * so they come out identical. Set by makeGame before each (synchronous) generation.
 */
let BRANDS: Brand[] = CURRENT_BRANDS
/** 2 = the rules dailies used on 15 and 16 December 2026; 3 = current rules. */
let RULES: 2 | 3 = 3

const pool = (d: Difficulty, used: Set<string>, filter: (b: Brand) => boolean = () => true) =>
  BRANDS.filter((b) => b.tier <= SETTINGS[d].tiers && !used.has(b.slug) && filter(b))

function colourRound(r: Rng, d: Difficulty, used: Set<string>): ColourRound {
  const b = pick(r, pool(d, used, isColourful))
  return { type: 'colour', brand: b.slug, target: hexToHsb(b.hex) }
}

/** The original Missing piece (dailies before NEW_ROUNDS_DAY). */
function missingRoundV1(r: Rng, d: Difficulty, used: Set<string>): MissingRound {
  const b = pick(r, pool(d, used, (x) => x.quads.filter((q) => q > 0.2).length >= 2))
  const quad = pick(r, [0, 1, 2, 3].filter((q) => b.quads[q] > 0.2))
  const answer: PieceOption = { slug: b.slug, cell: quad }
  const options: PieceOption[] = [answer]
  if (d !== 'easy' && b.mirrorDiff > 0.15) options.push({ slug: b.slug, cell: quad, flip: true })
  const others = decoys(r, b, pool(d, used, (x) => x.slug !== b.slug && x.quads[quad] > 0.2), 4, d)
  for (const o of others) {
    if (options.length >= 4) break
    options.push({ slug: o.slug, cell: quad })
  }
  const shuffled = shuffle(r, options)
  return { type: 'missing', brand: b.slug, grid: 2, cell: quad, options: shuffled, correct: shuffled.indexOf(answer) }
}

/**
 * Missing piece. Easy: a quarter, pieces from other logos.
 * Medium: a quarter, plus the right piece turned or flipped.
 * Hard: a ninth, with turned and flipped copies of the right piece.
 */
function missingRound(r: Rng, d: Difficulty, used: Set<string>): MissingRound {
  const grid: 2 | 3 = d === 'hard' ? 3 : 2
  const fills = (x: Brand) => (grid === 2 ? x.quads : x.cells)
  const busy = (v: number) => v > 0.2 && v < 0.9 // not empty, not solid: something to recognise
  const b = pick(r, pool(d, used, (x) => fills(x).filter(busy).length >= 2))
  const cell = pick(r, fills(b).map((_, i) => i).filter((i) => busy(fills(b)[i])))
  const answer: PieceOption = { slug: b.slug, cell }
  const options: PieceOption[] = [answer]
  if (d !== 'easy') {
    options.push({ slug: b.slug, cell, rot: pick(r, [90, 180, 270]) })
    if (b.mirrorDiff > 0.15) options.push({ slug: b.slug, cell, flip: true })
  }
  const others = decoys(r, b, pool(d, used, (x) => x.slug !== b.slug && busy(fills(x)[cell])), 4, d)
  for (const o of others) {
    if (options.length >= 4) break
    options.push({ slug: o.slug, cell })
  }
  const shuffled = shuffle(r, options)
  return { type: 'missing', brand: b.slug, grid, cell, options: shuffled, correct: shuffled.indexOf(answer) }
}

/** How far each colour fake moves: hue in degrees, saturation and brightness in points out of 100. */
const COLOUR_FAKE: Record<Difficulty, { hue: number; sat: number; bri: number }> = {
  easy: { hue: 20, sat: 32, bri: 26 },
  medium: { hue: 11, sat: 20, bri: 16 },
  hard: { hue: 6, sat: 12, bri: 10 },
}

/** Spot the real: one genuine logo; each fake is a different colour variant (hue, saturation, brightness). */
function realRoundV2(r: Rng, d: Difficulty, used: Set<string>): RealRound {
  const s = SETTINGS[d]
  const b = pick(r, pool(d, used, isColourful))
  const c = hexToHsb(b.hex)
  const k = COLOUR_FAKE[d]
  const away = (v: number, by: number) => (v + by > 100 ? -by : v - by < 0 ? by : r() < 0.5 ? -by : by)
  const hue = r() < 0.5 ? -k.hue : k.hue
  const sat = away(c.s, k.sat)
  const bri = away(c.b, k.bri)
  const fakes: { fake: Tamper; tell: string }[] = shuffle(r, [
    { fake: { hue }, tell: `hue ${hue > 0 ? '+' : '−'}${k.hue}°` },
    { fake: { sat }, tell: sat > 0 ? 'more saturated' : 'less saturated' },
    { fake: { bri }, tell: bri > 0 ? 'lighter' : 'darker' },
  ]).slice(0, s.options - 1)
  const correct = Math.floor(r() * s.options)
  const tiles: (Tamper | null)[] = []
  const tells: string[] = []
  let f = 0
  for (let i = 0; i < s.options; i++) {
    if (i === correct) {
      tiles.push(null)
      tells.push('genuine')
    } else {
      tiles.push(fakes[f].fake)
      tells.push(fakes[f++].tell)
    }
  }
  return { type: 'real', brand: b.slug, tiles, correct, tells }
}

/** How far each Spot the real fake moves, by difficulty. */
const REAL_FAKE: Record<Difficulty, { far: [number, number]; near: { hue: number; sat: number; bri: number }; shape: number }> = {
  easy: { far: [150, 210], near: { hue: 14, sat: 22, bri: 18 }, shape: 1 },
  medium: { far: [70, 120], near: { hue: 9, sat: 15, bri: 12 }, shape: 0.6 },
  hard: { far: [35, 55], near: { hue: 6, sat: 10, bri: 8 }, shape: 0.35 },
}

/**
 * Spot the real: one genuine logo and three fakes, each wrong in a different way:
 * a different colour family, a different lockup (mirrored, tilted, stretched or reweighted),
 * and a near miss (a small hue shift that is also darker and less saturated).
 */
function realRound(r: Rng, d: Difficulty, used: Set<string>): RealRound {
  const s = SETTINGS[d]
  const k = REAL_FAKE[d]
  const b = pick(r, pool(d, used, isColourful))
  const c = hexToHsb(b.hex)
  const sign = () => (r() < 0.5 ? -1 : 1)

  const farBy = Math.round(k.far[0] + r() * (k.far[1] - k.far[0])) * sign()
  const far = { fake: { hue: farBy } as Tamper, tell: 'wrong colour' }

  const shapes: { fake: Tamper; tell: string }[] = [
    { fake: { rotate: sign() * Math.max(6, Math.round(22 * k.shape)) }, tell: 'tilted' },
    { fake: { squash: Math.round((1 - 0.28 * k.shape) * 100) / 100 }, tell: 'squashed' },
    { fake: { stretch: Math.round((1 - 0.28 * k.shape) * 100) / 100 }, tell: 'stretched' },
    { fake: { stroke: Math.round(1.3 * k.shape * 100) / 100 }, tell: 'heavier' },
  ]
  if (b.mirrorDiff > 0.15) shapes.push({ fake: { flip: true }, tell: 'mirrored' }, { fake: { flip: true }, tell: 'mirrored' })
  const shape = pick(r, shapes)

  const near = {
    fake: { hue: sign() * k.near.hue, sat: -Math.min(c.s, k.near.sat), bri: -Math.min(c.b - 5, k.near.bri) } as Tamper,
    tell: 'shade off',
  }

  const fakes = shuffle(r, [far, shape, near]).slice(0, s.options - 1)
  // Easy has three tiles: always keep the near miss so it isn't trivial.
  if (!fakes.includes(near)) fakes[fakes.length - 1] = near
  const correct = Math.floor(r() * s.options)
  const tiles: (Tamper | null)[] = []
  const tells: string[] = []
  let f = 0
  for (let i = 0; i < s.options; i++) {
    if (i === correct) {
      tiles.push(null)
      tells.push('genuine')
    } else {
      tiles.push(fakes[f].fake)
      tells.push(fakes[f++].tell)
    }
  }
  return { type: 'real', brand: b.slug, tiles, correct, tells }
}

/** Hidden meaning: what does the mark stand for? Wrong answers are written for each logo, on its theme. */
function meaningRound(r: Rng, _d: Difficulty, used: Set<string>): MeaningRound {
  const all = MEANINGS.filter((m) => BRANDS.some((b) => b.slug === m.slug))
  const fresh = all.filter((m) => !used.has(m.slug))
  const m = pick(r, fresh.length ? fresh : all)
  const options = shuffle(r, [m.answer, ...m.wrong])
  return { type: 'meaning', brand: m.slug, options, correct: options.indexOf(m.answer), fact: m.fact }
}

/** The original Spot the fake (dailies before NEW_ROUNDS_DAY). */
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

function nameOptions(r: Rng, d: Difficulty, b: Brand) {
  const candidates = BRANDS.filter((x) => x.slug !== b.slug && x.tier <= Math.max(2, SETTINGS[d].tiers))
  const opts = shuffle(r, [b.title, ...decoys(r, b, candidates, 3, d).map((x) => x.title)])
  return { options: opts, correct: opts.indexOf(b.title) }
}

function nameRound(r: Rng, d: Difficulty, used: Set<string>): NameRound {
  const b = pick(r, pool(d, used))
  return { type: 'name', brand: b.slug, ...nameOptions(r, d, b) }
}

/** Name that logo, cropped in so a wordmark doesn't simply spell out the answer. */
function croppedNameRound(r: Rng, d: Difficulty, used: Set<string>): NameRound {
  const b = pick(r, pool(d, used, (x) => x.cells.some((v) => v > 0.2 && v < 0.85)))
  const cell = pick(r, b.cells.map((_, i) => i).filter((i) => b.cells[i] > 0.2 && b.cells[i] < 0.85))
  const w = d === 'easy' ? 15 : d === 'medium' ? 12 : 9
  const fit = (v: number) => Math.min(24 - w / 2, Math.max(w / 2, v))
  const view: [number, number, number] = [fit((cell % 3) * 8 + 4), fit(Math.floor(cell / 3) * 8 + 4), w]
  return { type: 'name', brand: b.slug, view, ...nameOptions(r, d, b) }
}

/** Zoom in / Blur reveal: name the logo as it comes into view. Faster answers score more. */
function zoomRound(r: Rng, d: Difficulty, used: Set<string>, type: 'zoom' | 'blur'): ZoomRound {
  const b = pick(r, pool(d, used, (x) => x.cells.some((v) => v > 0.25 && v < 0.85)))
  const cell = pick(r, b.cells.map((_, i) => i).filter((i) => b.cells[i] > 0.25 && b.cells[i] < 0.85))
  const focus: [number, number] = [(cell % 3) * 8 + 4, Math.floor(cell / 3) * 8 + 4]
  return { type, brand: b.slug, focus, ...nameOptions(r, d, b) }
}

/** Colour swap: four logos, two have traded colours. */
function swapRound(r: Rng, d: Difficulty, used: Set<string>): SwapRound {
  const gap = d === 'easy' ? 40 : d === 'medium' ? 25 : 15
  // Colours must be far enough apart for a swap to show. Relax that, then reuse brands, if the pool runs short.
  const fresh = shuffle(r, pool(d, used, isColourful))
  const any = shuffle(r, BRANDS.filter((b) => b.tier <= Math.max(2, SETTINGS[d].tiers) && isColourful(b)))
  let picked: Brand[] = []
  for (const [list, g] of [[fresh, gap], [fresh, gap * 0.6], [any, gap * 0.6], [any, 10]] as const) {
    picked = []
    for (const b of list) {
      if (picked.every((p) => deltaE2000(hexToHsb(p.hex), hexToHsb(b.hex)) > g)) picked.push(b)
      if (picked.length === 4) break
    }
    if (picked.length === 4) break
  }
  const a = Math.floor(r() * 4)
  const c = (a + 1 + Math.floor(r() * 3)) % 4
  const swapped: [number, number] = a < c ? [a, c] : [c, a]
  return { type: 'swap', brand: picked[swapped[0]].slug, logos: picked.map((p) => p.slug), swapped }
}

/** Odd one out: three brands from one field, one from another. */
function oddRound(r: Rng, d: Difficulty, used: Set<string>): OddRound {
  const ok = (slug: string) => {
    const b = BRANDS.find((x) => x.slug === slug)
    return !!b && b.tier <= Math.max(2, SETTINGS[d].tiers) && !used.has(slug)
  }
  const groups = Object.keys(GROUPS).filter((g) => GROUPS[g].slugs.filter(ok).length >= 3)
  const g = pick(r, groups)
  const three = shuffle(r, GROUPS[g].slugs.filter(ok)).slice(0, 3)
  const otherGroup = pick(r, groups.filter((x) => x !== g))
  const outsider = pick(r, GROUPS[otherGroup].slugs.filter(ok))
  const logos = shuffle(r, [...three, outsider])
  return { type: 'odd', brand: outsider, logos, correct: logos.indexOf(outsider), group: GROUPS[g].label, other: GROUPS[otherGroup].label }
}

/** Hidden meaning: what does the mark stand for? */
function meaningRoundV2(r: Rng, _d: Difficulty, used: Set<string>): MeaningRound {
  const all = MEANINGS_V2.filter((m) => BRANDS.some((b) => b.slug === m.slug))
  const fresh = all.filter((m) => !used.has(m.slug))
  const m = pick(r, fresh.length ? fresh : all)
  const wrong = shuffle(r, all.filter((x) => x !== m)).slice(0, 3)
  const options = shuffle(r, [m.answer, ...wrong.map((w) => w.answer)])
  return { type: 'meaning', brand: m.slug, options, correct: options.indexOf(m.answer), fact: m.fact }
}

function makeRound(t: RoundType, r: Rng, d: Difficulty, used: Set<string>): Round {
  switch (t) {
    case 'colour':
      return colourRound(r, d, used)
    case 'real':
      return RULES === 3 ? realRound(r, d, used) : realRoundV2(r, d, used)
    case 'missing':
      return missingRound(r, d, used)
    case 'name':
      return croppedNameRound(r, d, used)
    case 'zoom':
    case 'blur':
      return zoomRound(r, d, used, t)
    case 'swap':
      return swapRound(r, d, used)
    case 'odd':
      return oddRound(r, d, used)
    case 'meaning':
      return RULES === 3 ? meaningRound(r, d, used) : meaningRoundV2(r, d, used)
    case 'fake':
      return fakeRound(r, d, used)
  }
}

const markUsed = (round: Round, used: Set<string>) => {
  used.add(round.brand)
  if (round.type === 'swap' || round.type === 'odd') round.logos.forEach((s) => used.add(s))
}

/**
 * A game of five rounds. Mixed games have one Colour match (the signature round)
 * and four different others. Pass `only` to play five of a single kind.
 */
export function makeGame(seed: string, d: Difficulty, only?: RoundType, count = 5, rules: 2 | 3 = 3): Round[] {
  RULES = rules
  BRANDS = rules === 3 ? CURRENT_BRANDS : LEGACY_BRANDS
  const r = makeRng(seed)
  let types: RoundType[]
  if (only) types = Array(count).fill(only)
  else {
    types = shuffle(r, (rules === 3 ? PLAYABLE : PLAYABLE_V2).filter((t) => t !== 'colour')).slice(0, count - 1)
    types.splice(Math.floor(r() * count), 0, 'colour')
  }
  const used = new Set<string>()
  return types.map((t) => {
    const round = makeRound(t, r, d, used)
    markUsed(round, used)
    return round
  })
}

/** The first version of the game: colour, missing, fake and name, plus a second colour. */
export function makeGameV1(seed: string, d: Difficulty, count = 5): Round[] {
  RULES = 2
  BRANDS = LEGACY_BRANDS
  const r = makeRng(seed)
  const types = shuffle(r, ['colour', 'missing', 'fake', 'name'] as RoundType[])
  while (types.length < count) types.push('colour')
  const used = new Set<string>()
  return types.slice(0, count).map((t) => {
    const round = t === 'missing' ? missingRoundV1(r, d, used) : t === 'name' ? nameRound(r, d, used) : makeRound(t, r, d, used)
    used.add(round.brand)
    return round
  })
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Seconds a round allows. Zoom and blur reveal over 80% of it. */
export function timeFor(round: Round, d: Difficulty): number {
  const s = SETTINGS[d]
  if (round.type === 'colour') return s.colourTime
  if (round.type === 'zoom' || round.type === 'blur') return s.choiceTime + 6
  if (round.type === 'meaning' || round.type === 'swap' || round.type === 'odd') return s.choiceTime + 5
  return s.choiceTime
}

export function scoreRound(round: Round, answer: Answer, d: Difficulty): number {
  if (!answer) return 0
  if (round.type === 'colour') {
    if (answer.type !== 'colour') return 0
    const v = answer.value
    if (![v.h, v.s, v.b].every((n) => Number.isFinite(n))) return 0
    const dE = deltaE2000(round.target, v)
    return round2(10 * (1 - Math.pow(Math.min(1, dE / SETTINGS[d].colourLimit), 1.5)))
  }
  if (round.type === 'swap') {
    if (answer.type !== 'pair') return 0
    const hits = [answer.a, answer.b].filter((x) => round.swapped.includes(x))
    return answer.a !== answer.b && hits.length === 2 ? 10 : hits.length === 1 ? 3 : 0
  }
  if (answer.type !== 'choice' || answer.index !== round.correct) return 0
  if (round.type === 'zoom' || round.type === 'blur') {
    // Full marks in the first 15% of the time, falling to 4 by the end.
    const limit = timeFor(round, d)
    const t = Number.isFinite(answer.t) ? Math.max(0, answer.t as number) : limit
    const late = Math.min(1, Math.max(0, (t - 0.15 * limit) / (0.85 * limit)))
    // Each wrong guess before the right one costs 3 points, down to a minimum of 1.
    const misses = Array.isArray(answer.misses) ? new Set(answer.misses.filter((m) => m !== round.correct)).size : 0
    return round2(Math.max(1, 10 - 6 * late - 3 * misses))
  }
  return 10
}
export function scoreGame(rounds: Round[], answers: Answer[], d: Difficulty) {
  const per = rounds.map((r, i) => scoreRound(r, answers[i] ?? null, d))
  return { per, total: round2(per.reduce((a, b) => a + b, 0)) }
}
