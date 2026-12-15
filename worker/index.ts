// Cloudflare Worker: serves the site and the small API behind
// Google sign-in and the daily leaderboard.
import { dailyRounds, DAILY_DIFFICULTY, isDayKey, todayKey } from '../src/game/daily'
import { type Answer, scoreGame } from '../src/game/rounds'

interface D1Result<T> { results: T[] }
interface D1Stmt {
  bind(...v: unknown[]): D1Stmt
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  run(): Promise<unknown>
}
interface D1 { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<unknown> }

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> }
  DB: D1
  GOOGLE_CLIENT_ID?: string
}

const SESSION_DAYS = 60

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

async function currentUser(req: Request, env: Env) {
  const auth = req.headers.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return null
  return env.DB.prepare(
    'SELECT u.id, u.name, u.picture FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?',
  )
    .bind(token, Date.now())
    .first<{ id: string; name: string; picture: string | null }>()
}

async function createSession(env: Env, userId: string) {
  const now = Date.now()
  const token = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '')
  await env.DB.batch([
    env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').bind(token, userId, now + SESSION_DAYS * 86400000),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
  ])
  return token
}

// ---- Email and password accounts ----------------------------------------

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex: string) => new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)))

async function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256)
  return { hash: toHex(bits), salt: toHex(salt.buffer as ArrayBuffer) }
}

function sameString(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function signUp(req: Request, env: Env) {
  const body = (await req.json().catch(() => null)) as { name?: string; email?: string; password?: string } | null
  const name = (body?.name || '').trim().slice(0, 30)
  const email = (body?.email || '').trim().toLowerCase()
  const password = body?.password || ''
  if (!name) return json({ error: 'Pick a display name for the leaderboard.' }, 400)
  if (!EMAIL_RE.test(email) || email.length > 200) return json({ error: 'That email address doesn’t look right.' }, 400)
  if (password.length < 8) return json({ error: 'Use at least 8 characters for your password.' }, 400)
  const taken = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()
  if (taken) return json({ error: 'There’s already an account with that email. Try logging in.' }, 409)
  const { hash, salt } = await hashPassword(password)
  const id = 'email:' + crypto.randomUUID()
  await env.DB.prepare('INSERT INTO users (id, name, picture, created_at, email, password_hash, password_salt) VALUES (?, ?, NULL, ?, ?, ?, ?)')
    .bind(id, name, Date.now(), email, hash, salt)
    .run()
  return json({ token: await createSession(env, id), user: { id, name, picture: null } })
}

async function logIn(req: Request, env: Env) {
  const body = (await req.json().catch(() => null)) as { email?: string; password?: string } | null
  const email = (body?.email || '').trim().toLowerCase()
  const user = await env.DB.prepare('SELECT id, name, picture, password_hash, password_salt FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; name: string; picture: string | null; password_hash: string | null; password_salt: string | null }>()
  const wrong = json({ error: 'Wrong email or password.' }, 401)
  if (!user?.password_hash || !user.password_salt) {
    await hashPassword(body?.password || '') // same work either way, so timing doesn't reveal which emails exist
    return wrong
  }
  const { hash } = await hashPassword(body?.password || '', user.password_salt)
  if (!sameString(hash, user.password_hash)) return wrong
  return json({ token: await createSession(env, user.id), user: { id: user.id, name: user.name, picture: user.picture } })
}

async function googleSignIn(req: Request, env: Env) {
  if (!env.GOOGLE_CLIENT_ID) return json({ error: 'Google sign-in is not set up yet' }, 503)
  const body = (await req.json().catch(() => null)) as { credential?: string } | null
  if (!body?.credential) return json({ error: 'Missing credential' }, 400)
  // Google checks the token's signature for us and returns its contents.
  const res = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(body.credential))
  if (!res.ok) return json({ error: 'Invalid Google sign-in' }, 401)
  const info = (await res.json()) as Record<string, string>
  const issuerOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com'
  if (info.aud !== env.GOOGLE_CLIENT_ID || !issuerOk || Number(info.exp) * 1000 < Date.now()) {
    return json({ error: 'Invalid Google sign-in' }, 401)
  }
  const name = (info.given_name || info.name || 'Player').slice(0, 40)
  await env.DB.prepare(
    'INSERT INTO users (id, name, picture, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, picture = excluded.picture',
  )
    .bind(info.sub, name, info.picture || null, Date.now())
    .run()
  const token = await createSession(env, info.sub)
  return json({ token, user: { id: info.sub, name, picture: info.picture || null } })
}

async function submitDaily(req: Request, env: Env) {
  const user = await currentUser(req, env)
  if (!user) return json({ error: 'Sign in to post a score' }, 401)
  const body = (await req.json().catch(() => null)) as { day?: string; answers?: Answer[] } | null
  if (!body || !isDayKey(body.day) || !Array.isArray(body.answers)) return json({ error: 'Bad request' }, 400)
  // Only today's puzzle (or yesterday's, for players finishing around midnight) can be posted.
  const today = todayKey()
  const yesterday = todayKey(new Date(Date.now() - 86400000))
  if (body.day !== today && body.day !== yesterday) return json({ error: 'That puzzle is closed' }, 400)
  // The server works the score out itself from the answers, so it can't be faked.
  const { per, total } = scoreGame(dailyRounds(body.day), body.answers.slice(0, 5), DAILY_DIFFICULTY)
  await env.DB.prepare(
    'INSERT INTO daily_scores (day, user_id, score, rounds, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day, user_id) DO NOTHING',
  )
    .bind(body.day, user.id, total, JSON.stringify(per), Date.now())
    .run()
  return leaderboard(body.day, env, user.id)
}

async function leaderboard(day: string, env: Env, userId?: string) {
  const top = await env.DB.prepare(
    'SELECT u.name, u.picture, d.score, d.user_id FROM daily_scores d JOIN users u ON u.id = d.user_id WHERE d.day = ? ORDER BY d.score DESC, d.created_at ASC LIMIT 50',
  )
    .bind(day)
    .all<{ name: string; picture: string | null; score: number; user_id: string }>()
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM daily_scores WHERE day = ?').bind(day).first<{ n: number }>()
  let me: { score: number; rank: number; beat: number } | null = null
  if (userId) {
    const mine = await env.DB.prepare('SELECT score, created_at FROM daily_scores WHERE day = ? AND user_id = ?')
      .bind(day, userId)
      .first<{ score: number; created_at: number }>()
    if (mine) {
      const above = await env.DB.prepare(
        'SELECT COUNT(*) AS n FROM daily_scores WHERE day = ? AND (score > ? OR (score = ? AND created_at < ?))',
      )
        .bind(day, mine.score, mine.score, mine.created_at)
        .first<{ n: number }>()
      const below = await env.DB.prepare('SELECT COUNT(*) AS n FROM daily_scores WHERE day = ? AND score < ?')
        .bind(day, mine.score)
        .first<{ n: number }>()
      const total = count?.n ?? 1
      me = { score: mine.score, rank: (above?.n ?? 0) + 1, beat: total > 1 ? Math.round(((below?.n ?? 0) / (total - 1)) * 100) : 100 }
    }
  }
  return json({
    day,
    players: count?.n ?? 0,
    entries: top.results.map((e, i) => ({ rank: i + 1, name: e.name, picture: e.picture, score: e.score, me: e.user_id === userId })),
    me,
  })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    try {
      if (url.pathname === '/api/config') return json({ googleClientId: env.GOOGLE_CLIENT_ID || null })
      if (url.pathname === '/api/auth/google' && req.method === 'POST') return googleSignIn(req, env)
      if (url.pathname === '/api/auth/signup' && req.method === 'POST') return signUp(req, env)
      if (url.pathname === '/api/auth/login' && req.method === 'POST') return logIn(req, env)
      if (url.pathname === '/api/me') return json({ user: await currentUser(req, env) })
      if (url.pathname === '/api/auth/signout' && req.method === 'POST') {
        const token = (req.headers.get('authorization') || '').replace('Bearer ', '')
        if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()
        return json({ ok: true })
      }
      if (url.pathname === '/api/daily/submit' && req.method === 'POST') return submitDaily(req, env)
      if (url.pathname === '/api/leaderboard') {
        const day = url.searchParams.get('day') || todayKey()
        if (!isDayKey(day)) return json({ error: 'Bad day' }, 400)
        const user = await currentUser(req, env)
        return leaderboard(day, env, user?.id)
      }
      return json({ error: 'Not found' }, 404)
    } catch (err) {
      console.error(err)
      return json({ error: 'Something went wrong' }, 500)
    }
  },
}
