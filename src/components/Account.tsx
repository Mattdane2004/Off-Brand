import { useEffect, useRef, useState } from 'react'
import { renderGoogleButton, useAuth } from '../api'

/** "Sign in with Google" button, or the signed-in player's name. */
export function Account({ compact = false, why }: { compact?: boolean; why?: string }) {
  const { user, clientId, signOut } = useAuth()
  const ref = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (user || !clientId || !ref.current) return
    renderGoogleButton(ref.current, clientId, setError).catch((e) => setError((e as Error).message))
  }, [user, clientId])

  if (user) {
    return (
      <div className={`account ${compact ? 'compact' : ''}`}>
        {user.picture && <img src={user.picture} alt="" width={28} height={28} referrerPolicy="no-referrer" />}
        <span>
          Signed in as <strong>{user.name}</strong>
        </span>
        <button className="link" onClick={signOut}>
          Sign out
        </button>
      </div>
    )
  }

  if (clientId === undefined) return null
  if (compact && !clientId) return <span className="muted small">Sign-in coming soon</span>

  return (
    <div className={`account signin ${compact ? 'compact' : ''}`}>
      {why && <p className="muted small">{why}</p>}
      {clientId ? (
        <div ref={ref} className="gsi" />
      ) : (
        <p className="muted small">Google sign-in is switching on soon.</p>
      )}
      {error && <p className="signal small">{error}</p>}
    </div>
  )
}
