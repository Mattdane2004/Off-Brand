// Made-up logos, generated from a seed. Every brand in the game is fictional.
import { type HSB, hsbToHex } from './colour'
import { type Rng, pick, randInt, shuffle } from './rng'

export type BaseKind = 'circle' | 'square' | 'round'
export type PieceKind = 'circle' | 'square' | 'round' | 'quarter' | 'triangle' | 'half' | 'diamond' | 'ring'
export type Rot = 0 | 90 | 180 | 270

export const SYMMETRIC: PieceKind[] = ['circle', 'square', 'round', 'diamond', 'ring']
export const ALL_PIECES: PieceKind[] = ['circle', 'square', 'round', 'quarter', 'triangle', 'half', 'diamond', 'ring']

export interface Piece {
  kind: PieceKind
  cell: 0 | 1 | 2 | 3 // which quarter of the mark: top-left, top-right, bottom-left, bottom-right
  rot: Rot
  color: string
}

export interface Logo {
  name: string
  base: BaseKind
  baseColor: HSB
  pieces: Piece[]
  weight: number // font weight of the wordmark
  tracking: number // letter spacing, in em
  textColor: string
  markScale: number
}

export const INK = '#111111'
export const PAPER = '#FFFFFF'

const ONSETS = ['b', 'c', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'br', 'cl', 'fl', 'gr', 'pr', 'st', 'tr', 'sk']
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'o']
const CODAS = ['', '', 'n', 'l', 'r', 's', 'x', 'nd', 'rk', 'lt', 'm']

export function makeName(r: Rng): string {
  const syll = randInt(r, 2, 3)
  let n = ''
  for (let i = 0; i < syll; i++) {
    n += pick(r, ONSETS) + pick(r, VOWELS)
    if (i === syll - 1) n += pick(r, CODAS)
  }
  return n.length > 8 ? n.slice(0, 8) : n
}

export function makeColour(r: Rng): HSB {
  return { h: randInt(r, 0, 359), s: randInt(r, 40, 92), b: randInt(r, 45, 95) }
}

export function makeLogo(r: Rng): Logo {
  const base = pick(r, ['circle', 'square', 'round'] as const)
  const baseColor = makeColour(r)
  const count = randInt(r, 1, 2)
  const cells = shuffle(r, [0, 1, 2, 3] as const)
  const accent = hsbToHex({ h: (baseColor.h + randInt(r, 120, 240)) % 360, s: randInt(r, 50, 90), b: randInt(r, 70, 95) })
  const pieceColours = [INK, PAPER, accent]
  const pieces: Piece[] = []
  for (let i = 0; i < count; i++) {
    const kind = pick(r, ALL_PIECES)
    pieces.push({
      kind,
      cell: cells[i],
      rot: SYMMETRIC.includes(kind) ? 0 : pick(r, [0, 90, 180, 270] as const),
      color: pick(r, pieceColours),
    })
  }
  return {
    name: makeName(r),
    base,
    baseColor,
    pieces,
    weight: pick(r, [700, 800]),
    tracking: Math.round((r() * 0.1 - 0.04) * 1000) / 1000,
    textColor: INK,
    markScale: 1,
  }
}

export const samePiece = (a: Piece, b: Piece) => a.kind === b.kind && a.rot === b.rot && a.color === b.color

// SVG path for a piece, drawn in a box at (x, y) of size s.
export function piecePath(kind: PieceKind, x: number, y: number, s: number): string {
  const h = s / 2
  switch (kind) {
    case 'circle':
      return `M${x} ${y + h}a${h} ${h} 0 1 0 ${s} 0a${h} ${h} 0 1 0 ${-s} 0Z`
    case 'square':
      return `M${x} ${y}h${s}v${s}h${-s}Z`
    case 'round': {
      const k = s * 0.28
      return `M${x + k} ${y}h${s - 2 * k}a${k} ${k} 0 0 1 ${k} ${k}v${s - 2 * k}a${k} ${k} 0 0 1 ${-k} ${k}h${-(s - 2 * k)}a${k} ${k} 0 0 1 ${-k} ${-k}v${-(s - 2 * k)}a${k} ${k} 0 0 1 ${k} ${-k}Z`
    }
    case 'quarter':
      return `M${x} ${y + s}A${s} ${s} 0 0 1 ${x + s} ${y}V${y + s}Z`
    case 'triangle':
      return `M${x} ${y}H${x + s}V${y + s}Z`
    case 'half':
      return `M${x} ${y + s}A${h} ${h} 0 0 1 ${x + s} ${y + s}Z`
    case 'diamond':
      return `M${x + h} ${y}L${x + s} ${y + h}L${x + h} ${y + s}L${x} ${y + h}Z`
    case 'ring': {
      const r2 = h * 0.5
      return `M${x} ${y + h}a${h} ${h} 0 1 0 ${s} 0a${h} ${h} 0 1 0 ${-s} 0ZM${x + h - r2} ${y + h}a${r2} ${r2} 0 1 1 ${2 * r2} 0a${r2} ${r2} 0 1 1 ${-2 * r2} 0Z`
    }
  }
}

export const cellBox = (cell: number) => ({ x: 4 + (cell % 2) * 36, y: 4 + Math.floor(cell / 2) * 36, s: 36 })
