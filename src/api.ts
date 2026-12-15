import { useCallback, useEffect, useState } from 'react'
import type { Answer } from './game/rounds'

export interface User { id: string; name: string; picture: string | null }
export interface LeaderboardEntry { rank: number; name: string; picture: string | null; score: number; me: boolean }
export interface Leaderboard {
  day: string
  players: number
  entries: LeaderboardEntry[]
  me: { score: number; rank: number; beat: number } | null
}

const TOKEN_KEY = 'ob:token'
const getToken = () => localStorage.getItem(TOKEN_KEY)

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`)
  return data as T
}

export const fetchLeaderboard = (day: string) => api<Leaderboard>(`/api/leaderboard?day=${day}`)
export const submitDaily = (day: string, answers: Answer[]) =>
  api<Leaderboard>('/api/daily/submit', { method: 'POST', body: JSON.stringify({ day, answers }) })

type Listener = (u: User | null) => void
const listeners = new Set<Listener>()
let currentUser: User | null = null
let checked = false

function setUser(u: User | null) {
  currentUser = u
  listeners.forEach((l) => l(u))
}

export function useAuth() {
  const [user, setU] = useState<User | null>(currentUser)

  useEffect(() => {
    listeners.add(setU)
    if (!checked && getToken()) {
      checked = true
      api<{ user: User | null }>('/api/me')
        .then((r) => {
          if (!r.user) localStorage.removeItem(TOKEN_KEY)
          setUser(r.user)
        })
        .catch(() => {})
    }
    return () => {
      listeners.delete(setU)
    }
  }, [])

  const signOut = useCallback(async () => {
    await api('/api/auth/signout', { method: 'POST' }).catch(() => {})
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }, [])

  return { user, signOut }
}

async function finishAuth(path: string, body: unknown) {
  const r = await api<{ token: string; user: User }>(path, { method: 'POST', body: JSON.stringify(body) })
  localStorage.setItem(TOKEN_KEY, r.token)
  setUser(r.user)
  return r.user
}

export const signUp = (name: string, email: string, password: string) => finishAuth('/api/auth/signup', { name, email, password })
export const logIn = (email: string, password: string) => finishAuth('/api/auth/login', { email, password })
