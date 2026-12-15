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

let configP: Promise<{ googleClientId: string | null }> | null = null
export const fetchConfig = () => (configP ??= api<{ googleClientId: string | null }>('/api/config').catch(() => ({ googleClientId: null })))
export const fetchLeaderboard = (day: string) => api<Leaderboard>(`/api/leaderboard?day=${day}`)
export const submitDaily = (day: string, answers: Answer[]) =>
  api<Leaderboard>('/api/daily/submit', { method: 'POST', body: JSON.stringify({ day, answers }) })

// ---- Google sign-in -------------------------------------------------------

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(opts: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean }): void
          renderButton(el: HTMLElement, opts: Record<string, unknown>): void
          disableAutoSelect(): void
        }
      }
    }
  }
}

let gsiPromise: Promise<void> | null = null
function loadGsi(): Promise<void> {
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => reject(new Error('Could not load Google sign-in'))
      document.head.appendChild(s)
    })
  }
  return gsiPromise
}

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
  const [clientId, setClientId] = useState<string | null | undefined>(undefined)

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
    fetchConfig()
      .then((c) => setClientId(c.googleClientId))
      .catch(() => setClientId(null))
    return () => {
      listeners.delete(setU)
    }
  }, [])

  const signOut = useCallback(async () => {
    await api('/api/auth/signout', { method: 'POST' }).catch(() => {})
    localStorage.removeItem(TOKEN_KEY)
    window.google?.accounts.id.disableAutoSelect()
    setUser(null)
  }, [])

  return { user, clientId, signOut }
}

async function finishAuth(path: string, body: unknown) {
  const r = await api<{ token: string; user: User }>(path, { method: 'POST', body: JSON.stringify(body) })
  localStorage.setItem(TOKEN_KEY, r.token)
  setUser(r.user)
  return r.user
}

export const signUp = (name: string, email: string, password: string) => finishAuth('/api/auth/signup', { name, email, password })
export const logIn = (email: string, password: string) => finishAuth('/api/auth/login', { email, password })

export async function renderGoogleButton(el: HTMLElement, clientId: string, onError: (msg: string) => void) {
  await loadGsi()
  const g = window.google
  if (!g) throw new Error('Google sign-in unavailable')
  g.accounts.id.initialize({
    client_id: clientId,
    callback: async ({ credential }) => {
      try {
        const r = await api<{ token: string; user: User }>('/api/auth/google', {
          method: 'POST',
          body: JSON.stringify({ credential }),
        })
        localStorage.setItem(TOKEN_KEY, r.token)
        setUser(r.user)
      } catch (e) {
        onError((e as Error).message)
      }
    },
  })
  el.innerHTML = ''
  g.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', width: Math.min(el.clientWidth || 300, 400) })
}
