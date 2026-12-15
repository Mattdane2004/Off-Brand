// The daily puzzle: same five rounds for everyone, new each day at midnight UTC.
import { type Round, makeGame, makeGameV1 } from './rounds'

export const DAILY_DIFFICULTY = 'medium' as const
export const LAUNCH_DAY = '2026-12-15'
/** Dailies from this day use the full set of rounds; earlier ones replay exactly as they were. */
export const NEW_ROUNDS_DAY = '2026-12-15'

export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function puzzleNumber(day: string): number {
  const ms = Date.parse(day + 'T00:00:00Z') - Date.parse(LAUNCH_DAY + 'T00:00:00Z')
  return Math.floor(ms / 86400000) + 1
}

export function dailyRounds(day: string): Round[] {
  const seed = `off-brand-daily:${day}`
  return day < NEW_ROUNDS_DAY ? makeGameV1(seed, DAILY_DIFFICULTY) : makeGame(seed, DAILY_DIFFICULTY)
}

export const isDayKey = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
