// What this browser remembers: today's daily result and free-play bests.
import type { Answer, Difficulty } from './game/rounds'

export interface DailyRecord { answers: Answer[]; per: number[]; total: number; submitted?: boolean }

// v2: the daily was reset on 2026-12-15 to use the new rounds, so earlier saved results are ignored.
// Bump RESET to wipe every saved daily result and personal best in players' browsers once.
const RESET = '2026-12-15-final'
try {
  if (localStorage.getItem('ob:reset') !== RESET) {
    for (const k of Object.keys(localStorage)) if (k.startsWith('ob:daily') || k.startsWith('ob:best')) localStorage.removeItem(k)
    localStorage.setItem('ob:reset', RESET)
  }
} catch {
  // Storage blocked (private mode): nothing saved to wipe.
}

const dailyKey = (day: string) => `ob:daily:v2:${day}`

export function loadDaily(day: string): DailyRecord | null {
  try {
    const raw = localStorage.getItem(dailyKey(day))
    return raw ? (JSON.parse(raw) as DailyRecord) : null
  } catch {
    return null
  }
}

export function saveDaily(day: string, rec: DailyRecord) {
  localStorage.setItem(dailyKey(day), JSON.stringify(rec))
}

export function loadBest(d: Difficulty): number | null {
  const v = localStorage.getItem(`ob:best:${d}`)
  return v === null ? null : Number(v)
}

export function saveBest(d: Difficulty, total: number): boolean {
  const best = loadBest(d)
  if (best === null || total > best) {
    localStorage.setItem(`ob:best:${d}`, String(total))
    return true
  }
  return false
}
