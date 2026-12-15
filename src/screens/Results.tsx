import { useEffect, useState } from 'react'
import { type Leaderboard, submitDaily, useAuth } from '../api'
import { Account } from '../components/Account'
import { BrandIcon } from '../components/BrandIcon'
import { Confetti, CountUp, rankTitle } from '../components/Fun'
import { bySlug } from '../game/brands'
import { puzzleNumber } from '../game/daily'
import { type Answer, type Difficulty, type Round, ROUND_LESSONS, ROUND_NAMES } from '../game/rounds'
import { loadDaily, saveDaily } from '../storage'
import { LeaderboardView } from './LeaderboardView'

interface Props {
  mode: 'daily' | 'free'
  day: string
  difficulty: Difficulty
  rounds: Round[]
  answers: Answer[]
  per: number[]
  newBest?: boolean
  onHome: () => void
  onAgain?: () => void
}

const blocks = (s: number) => (s >= 9 ? '🟥' : s >= 7 ? '🟧' : s >= 4 ? '🟨' : '⬜')

export function Results({ mode, day, difficulty, rounds, answers, per, newBest, onHome, onAgain }: Props) {
  const total = Math.round(per.reduce((a, b) => a + b, 0) * 100) / 100
  const { user } = useAuth()
  const [board, setBoard] = useState<Leaderboard | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [showWhy, setShowWhy] = useState(false)
  const no = String(puzzleNumber(day)).padStart(3, '0')

  // Post the daily score once the player is signed in.
  useEffect(() => {
    if (mode !== 'daily' || !user) return
    submitDaily(day, answers)
      .then((b) => {
        setBoard(b)
        const rec = loadDaily(day)
        if (rec) saveDaily(day, { ...rec, submitted: true })
      })
      .catch((e) => setSubmitError((e as Error).message))
  }, [mode, user, day, answers])

  async function share() {
    const head = mode === 'daily' ? `Off Brand No. ${no}` : `Off Brand free play (${difficulty})`
    const text = `${head}\n${total.toFixed(2)} / 50 · ${rankTitle(total)}\n${per.map(blocks).join('')}\n${location.origin}`
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {
      /* cancelled */
    }
  }

  return (
    <main className="screen results">
      {total >= 38 && <Confetti colors={rounds.map((r) => '#' + bySlug(r.brand).hex).concat('#111111')} count={110} />}
      <header className="bar">
        <button className="link" onClick={onHome}>
          ← Off Brand
        </button>
        <span className="signal">{mode === 'daily' ? `Today, No. ${no}` : `Free play · ${difficulty}`}</span>
      </header>

      <div className="results-grid">
        <div>
          <span className="kicker muted">Your score</span>
          <div className="total">
            <span className="huge">
              <CountUp value={total} ms={1200} />
            </span>
            <span className="muted">/ 50</span>
          </div>
          <p className="rank-title pop-in delay">{rankTitle(total)}</p>
          {mode === 'daily' && board?.me && (
            <p className="lede">
              You're <strong>#{board.me.rank}</strong> of {board.players} today
              {board.me.beat > 0 ? `, better than ${board.me.beat}% of players.` : '.'}
            </p>
          )}
          {mode === 'free' && newBest && <p className="lede signal">New personal best on {difficulty}.</p>}

          <ul className="breakdown">
            {rounds.map((r, i) => (
              <li key={i} className="pop-in" style={{ animationDelay: `${300 + i * 90}ms` }}>
                <BrandIcon slug={r.brand} size={28} label />
                <span className="bd-name">
                  {ROUND_NAMES[r.type]}
                  <span className="muted"> · {bySlug(r.brand).title}</span>
                </span>
                <span className="bd-bar">
                  <span style={{ width: `${per[i] * 10}%`, animationDelay: `${400 + i * 90}ms` }} />
                </span>
                <strong>{per[i].toFixed(2)}</strong>
              </li>
            ))}
          </ul>

          {showWhy && (
            <div className="why">
              {[...new Set(rounds.map((r) => r.type))].map((t) => (
                <p key={t}>
                  <strong>{ROUND_NAMES[t]}.</strong> {ROUND_LESSONS[t]}
                </p>
              ))}
            </div>
          )}

          <div className="actions">
            <button className="btn signal-btn" onClick={share}>
              {copied ? 'Copied to clipboard' : 'Share result'}
            </button>
            {onAgain && (
              <button className="btn" onClick={onAgain}>
                Play again →
              </button>
            )}
            <button className="btn ghost" onClick={() => setShowWhy((v) => !v)}>
              {showWhy ? 'Hide' : 'See why it matters'}
            </button>
          </div>
        </div>

        {mode === 'daily' && (
          <div>
            {!user && <Account why="Sign in with Google to post this score to today's leaderboard." />}
            {submitError && <p className="signal small">{submitError}</p>}
            <LeaderboardView day={day} data={board} title="Today's leaderboard" />
          </div>
        )}
      </div>
    </main>
  )
}
