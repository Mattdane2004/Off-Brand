import { useEffect, useState } from 'react'
import { type Leaderboard, fetchLeaderboard, useAuth } from '../api'

/** The daily top 50. Pass `data` to show a board you already have. */
export function LeaderboardView({
  day,
  data,
  title = 'Leaderboard',
  compact = false,
}: {
  day: string
  data?: Leaderboard | null
  title?: string
  compact?: boolean
}) {
  const { user } = useAuth()
  const [board, setBoard] = useState<Leaderboard | null>(data ?? null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (data) {
      setBoard(data)
      return
    }
    fetchLeaderboard(day)
      .then(setBoard)
      .catch((e) => setError((e as Error).message))
  }, [day, data, user])

  return (
    <section className="leaderboard">
      <div className="mode-head">
        <span className="kicker">{title}</span>
        <span className="kicker muted">{board ? `${board.players} ${board.players === 1 ? 'player' : 'players'}` : ''}</span>
      </div>
      {error && <p className="muted small">Leaderboard unavailable right now.</p>}
      {!error && !board && <p className="muted small">Loading…</p>}
      {board && board.entries.length === 0 && <p className="muted small empty-board">No scores yet today. Play the daily and be the first name up here.</p>}
      {board && board.entries.length > 0 && (
        <ol className="board">
          {board.entries.slice(0, compact ? 8 : 50).map((e) => (
            <li key={e.rank} className={e.me ? 'me' : ''}>
              <span className="rank">{e.rank}</span>
              {e.picture ? (
                <img src={e.picture} alt="" width={24} height={24} referrerPolicy="no-referrer" />
              ) : (
                <span className="avatar" aria-hidden="true">
                  {e.name.slice(0, 1)}
                </span>
              )}
              <span className="name">{e.name}</span>
              <span className="score">{e.score.toFixed(2)}</span>
            </li>
          ))}
        </ol>
      )}
      {board?.me && board.me.rank > 50 && (
        <p className="small">
          You're <strong>#{board.me.rank}</strong> with {board.me.score.toFixed(2)}.
        </p>
      )}
    </section>
  )
}
