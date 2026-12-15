// Round generation and scoring. Pure code with no browser APIs, so the
// Cloudflare Worker can rebuild a daily puzzle and check a submitted score.
import { type HSB, deltaE2000, hsbToHex } from './colour'
import { ALL_PIECES, type Logo, type Piece, type Rot, SYMMETRIC, makeLogo, samePiece } from './logo'
import { type Rng, makeRng, pick, randInt, shuffle } from './rng'

export type Difficulty = 'easy' | 'medium' | 'hard'
export type RoundType = 'colour' | 'missing' | 'fake' | 'spacing'

export const ROUND_NAMES: Record<RoundType, string> = {
  colour: 'Colour match',
  missing: 'Missing piece',
  fake: 'Spot the fake',
  spacing: 'Letter spacing',
}

export const ROUND_LESSONS: Record<RoundType, string> = {
  colour: 'Brand colours are specified exactly. A shift of a few degrees in hue can make a logo feel off-brand.',
  missing: 'Good marks are built from a small set of shapes that relate to each other. Knowing the parts helps you spot when one is wrong.',
  fake: 'Counterfeits and sloppy reproductions usually get the small things wrong: weight, spacing, colour and proportion.',
  spacing: 'Tracking (letter spacing) sets the mood of a wordmark. Tight feels bold and modern, loose feels calm and premium.',
}

export interface Settings {
  memoriseMs: number // how long the target is shown in memory rounds
  timeLimit: number // seconds to answer
  options: number // choices in Spot the fake
  colourLimit: number // colour difference that scores zero
  spacingLimit: number // spacing difference (em) that scores zero
  fakeStrength: number // 1 = obvious, smaller = subtler
}

export const SETTINGS: Record<Difficulty, Settings> = {
  easy: { memoriseMs: 5000, timeLimit: 30, options: 3, colourLimit: 40, spacingLimit: 0.1, fakeStrength: 1 },
  medium: { memoriseMs: 3000, timeLimit: 20, options: 3, colourLimit: 30, spacingLimit: 0.07, fakeStrength: 0.65 },
  hard: { memoriseMs: 2000, timeLimit: 15, options: 4, colourLimit: 22, spacingLimit: 0.05, fakeStrength: 0.4 },
}

export interface ColourRound { type: 'colour'; logo: Logo; target: HSB }
export interface MissingRound { type: 'missing'; logo: Logo; missing: number; options: Piece[]; correct: number }
export interface FakeRound { type: 'fake'; options: Logo[]; correct: number; tell: string }
export interface SpacingRound { type: 'spacing'; logo: Logo; target: number }
export type Round = ColourRound | MissingRound | FakeRound | SpacingRound

export type Answer =
  | { type: 'colour'; value: HSB }
  | { type: 'choice'; index: number }
  | { type: 'spacing'; value: number }
  | null

export const SPACING_MIN = -0.08
export const SPACING_MAX = 0.2

function colourRound(r: Rng): ColourRound {
  const logo = makeLogo(r)
  return { type: 'colour', logo, target: logo.baseColor }
}

function missingRound(r: Rng, d: Difficulty): MissingRound {
  const logo = makeLogo(r)
  const missing = randInt(r, 0, logo.pieces.length - 1)
  const answer = logo.pieces[missing]
  const options: Piece[] = [answer]
  const colours = [...new Set([answer.color, '#111111', '#FFFFFF', ...logo.pieces.map((p) => p.color)])]
  let guard = 0
  while (options.length < 4 && guard++ < 200) {
    let cand: Piece
    const asym = !SYMMETRIC.includes(answer.kind)
    if (d === 'hard' && asym && r() < 0.6) {
      // Same shape, wrong rotation: the hardest kind of distractor
      cand = { ...answer, rot: pick(r, [0, 90, 180, 270] as Rot[]) }
    } else if (d !== 'easy' && r() < 0.35 && colours.length > 1) {
      cand = { ...answer, color: pick(r, colours) }
    } else {
      const kind = pick(r, ALL_PIECES)
      cand = { ...answer, kind, rot: SYMMETRIC.includes(kind) ? 0 : pick(r, [0, 90, 180, 270] as Rot[]) }
    }
    if (!options.some((o) => samePiece(o, cand))) options.push(cand)
  }
  const shuffled = shuffle(r, options)
  return { type: 'missing', logo, missing, options: shuffled, correct: shuffled.findIndex((o) => samePiece(o, answer)) }
}

function fakeRound(r: Rng, d: Difficulty): FakeRound {
  const s = SETTINGS[d]
  const real = makeLogo(r)
  const fake: Logo = { ...real, baseColor: { ...real.baseColor }, pieces: real.pieces.map((p) => ({ ...p })) }
  const k = s.fakeStrength
  const asymPieces = real.pieces.filter((p) => !SYMMETRIC.includes(p.kind))
  const kinds = ['tracking', 'weight', 'colour', 'scale', ...(asymPieces.length ? ['rotate'] : [])]
  const kind = pick(r, kinds)
  let tell = ''
  switch (kind) {
    case 'tracking':
      fake.tracking = real.tracking + (r() < 0.5 ? -1 : 1) * 0.09 * k
      tell = 'The letter spacing was changed.'
      break
    case 'weight':
      fake.weight = real.weight - Math.round((300 * k) / 100) * 100 || real.weight - 100
      tell = 'The wordmark was set in a lighter weight.'
      break
    case 'colour':
      fake.baseColor = { ...real.baseColor, h: (real.baseColor.h + (r() < 0.5 ? -1 : 1) * Math.round(45 * k) + 360) % 360 }
      tell = 'The mark colour was shifted.'
      break
    case 'scale':
      fake.markScale = 1 - 0.3 * k
      tell = 'The mark was shrunk.'
      break
    case 'rotate': {
      const i = fake.pieces.findIndex((p) => !SYMMETRIC.includes(p.kind))
      fake.pieces[i].rot = (((fake.pieces[i].rot + 90) % 360) as Rot)
      tell = 'A shape in the mark was rotated.'
      break
    }
  }
  const options = Array.from({ length: s.options }, () => real)
  const correct = randInt(r, 0, s.options - 1)
  options[correct] = fake
  return { type: 'fake', options, correct, tell }
}

function spacingRound(r: Rng): SpacingRound {
  const logo = makeLogo(r)
  const target = Math.round((r() * 0.2 - 0.05) * 100) / 100
  return { type: 'spacing', logo: { ...logo, tracking: target }, target }
}

export function makeRound(type: RoundType, seed: string, d: Difficulty): Round {
  const r = makeRng(seed)
  switch (type) {
    case 'colour':
      return colourRound(r)
    case 'missing':
      return missingRound(r, d)
    case 'fake':
      return fakeRound(r, d)
    case 'spacing':
      return spacingRound(r)
  }
}

export function makeGame(seed: string, d: Difficulty, count = 5): Round[] {
  const r = makeRng(seed + ':order')
  const types = shuffle(r, ['colour', 'missing', 'fake', 'spacing'] as RoundType[])
  while (types.length < count) types.push(pick(r, ['colour', 'missing', 'fake', 'spacing'] as RoundType[]))
  return types.slice(0, count).map((t, i) => makeRound(t, `${seed}:${i}`, d))
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function scoreRound(round: Round, answer: Answer, d: Difficulty): number {
  const s = SETTINGS[d]
  if (!answer) return 0
  switch (round.type) {
    case 'colour': {
      if (answer.type !== 'colour') return 0
      const v = answer.value
      if (![v.h, v.s, v.b].every((n) => Number.isFinite(n))) return 0
      const dE = deltaE2000(round.target, v)
      return round2(10 * Math.max(0, 1 - dE / s.colourLimit))
    }
    case 'spacing': {
      if (answer.type !== 'spacing' || !Number.isFinite(answer.value)) return 0
      const diff = Math.abs(answer.value - round.target)
      return round2(10 * Math.max(0, 1 - diff / s.spacingLimit))
    }
    case 'missing':
    case 'fake':
      return answer.type === 'choice' && answer.index === round.correct ? 10 : 0
  }
}

export function scoreGame(rounds: Round[], answers: Answer[], d: Difficulty) {
  const per = rounds.map((r, i) => scoreRound(r, answers[i] ?? null, d))
  return { per, total: round2(per.reduce((a, b) => a + b, 0)) }
}

export function describeAnswer(round: Round): string {
  if (round.type === 'colour') return hsbToHex(round.target)
  if (round.type === 'spacing') return `${round.target.toFixed(2)} em`
  return ''
}
