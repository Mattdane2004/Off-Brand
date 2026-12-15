import { type FormEvent, useEffect, useRef, useState } from 'react'
import { logIn, renderGoogleButton, signUp, useAuth } from '../api'

type Mode = 'login' | 'signup'

/** Log in / Sign up buttons, or the signed-in player's name. */
export function Account({ why }: { why?: string }) {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState<Mode | null>(null)
  useEffect(() => {
    if (user) setOpen(null)
  }, [user])

  if (user) {
    return (
      <div className="account">
        {user.picture ? (
          <img src={user.picture} alt="" width={28} height={28} referrerPolicy="no-referrer" />
        ) : (
          <span className="avatar-sm" aria-hidden="true">
            {user.name.slice(0, 1)}
          </span>
        )}
        <strong>{user.name}</strong>
        <button className="link small-link" onClick={signOut}>
          Log out
        </button>
      </div>
    )
  }

  return (
    <div className={`account ${why ? 'account-prompt' : ''}`}>
      {why && <p className="muted small">{why}</p>}
      <div className="auth-buttons">
        <button className="btn ghost slim" onClick={() => setOpen('login')}>
          Log in
        </button>
        <button className="btn signal-btn slim" onClick={() => setOpen('signup')}>
          Sign up
        </button>
      </div>
      {open && <AuthDialog mode={open} setMode={setOpen} onClose={() => setOpen(null)} />}
    </div>
  )
}

function AuthDialog({ mode, setMode, onClose }: { mode: Mode; setMode: (m: Mode) => void; onClose: () => void }) {
  const { user, clientId } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const gsi = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (user) onClose()
  }, [user, onClose])
  useEffect(() => {
    if (clientId && gsi.current) renderGoogleButton(gsi.current, clientId, setError).catch(() => {})
  }, [clientId, mode])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'signup') await signUp(name, email, password)
      else await logIn(email, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="auth-dialog" onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}>
      <div className="auth-inner">
        <div className="auth-head">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>
              Sign up
            </button>
            <button role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>
              Log in
            </button>
          </div>
          <button className="link close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <h2>{mode === 'signup' ? 'Join the leaderboard' : 'Welcome back'}</h2>
        <form onSubmit={submit} className="auth-form">
          {mode === 'signup' && (
            <label>
              Display name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="nickname" required placeholder="Shown on the leaderboard" />
            </label>
          )}
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={mode === 'signup' ? 8 : undefined}
              required
              placeholder={mode === 'signup' ? 'At least 8 characters' : ''}
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="btn signal-btn" disabled={busy}>
            {busy ? 'One moment…' : mode === 'signup' ? 'Create account →' : 'Log in →'}
          </button>
        </form>
        {clientId && (
          <>
            <div className="or">
              <span>or</span>
            </div>
            <div ref={gsi} className="gsi" />
          </>
        )}
        <p className="muted small switch">
          {mode === 'signup' ? 'Already have an account? ' : 'New here? '}
          <button className="link inline-link" onClick={() => setMode(mode === 'signup' ? 'login' : 'signup')}>
            {mode === 'signup' ? 'Log in' : 'Sign up'}
          </button>
        </p>
      </div>
    </dialog>
  )
}
