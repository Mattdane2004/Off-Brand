// The daily puzzle: same five rounds for everyone, new each day at midnight UTC.
import { type Round, makeGame } from './rounds'

export const DAILY_DIFFICULTY = 'medium' as const
export const LAUNCH_DAY = '2026-12-15'

export function todayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function puzzleNumber(day: string): number {
  const ms = Date.parse(day + 'T00:00:00Z') - Date.parse(LAUNCH_DAY + 'T00:00:00Z')
  return Math.floor(ms / 86400000) + 1
}

export function dailyRounds(day: string): Round[] {
  return makeGame(`off-brand-daily:${day}`, DAILY_DIFFICULTY)
}

export const isDayKey = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
