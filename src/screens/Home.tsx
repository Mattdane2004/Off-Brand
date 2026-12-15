import { useState } from 'react'
import { Account } from '../components/Account'
import { puzzleNumber } from '../game/daily'
import type { Difficulty } from '../game/rounds'
import { loadBest, loadDaily } from '../storage'

interface Props {
  day: string
  onDaily: () => void
  onDailyResults: () => void
  onFree: (d: Difficulty) => void
  onLeaderboard: () => void
}

const DIFFS: { id: Difficulty; label: string; note: string }[] = [
  { id: 'easy', label: 'Easy', note: '5s to memorise, 30s to answer' },
  { id: 'medium', label: 'Medium', note: '3s to memorise, 20s to answer' },
  { id: 'hard', label: 'Hard', note: '2s to memorise, 15s, subtler fakes' },
]

export function Home({ day, onDaily, onDailyResults, onFree, onLeaderboard }: Props) {
  const done = loadDaily(day)
  const [diff, setDiff] = useState<Difficulty>(() => (localStorage.getItem('ob:diff') as Difficulty) || 'medium')
  const best = loadBest(diff)
  const no = String(puzzleNumber(day)).padStart(3, '0')
  const date = new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })

  const choose = (d: Difficulty) => {
    setDiff(d)
    localStorage.setItem('ob:diff', d)
  }

  return (
    <main className="screen home">
      <header className="bar">
        <span>Off Brand</span>
        <span className="muted">
          No. {no} · {date}
        </span>
      </header>

      <div className="home-grid">
        <div className="home-intro">
          <h1 className="hero">
            Train
            <br />
            your
            <br />
            eye.
          </h1>
          <p className="lede">
            A logo design game. Rebuild colours from memory, find missing pieces, spot the fakes and fix the spacing.
            Every brand is made up.
          </p>
          <Account why="Sign in to put your daily score on the leaderboard." />
        </div>

        <div className="modes">
          <section className="mode daily">
            <div className="mode-head">
              <span className="kicker">Daily</span>
              <span className="kicker muted">Same five for everyone</span>
            </div>
            <h2>Today's five</h2>
            {done ? (
              <>
                <p className="mode-score">
                  <strong>{done.total.toFixed(2)}</strong> <span className="muted">/ 50</span>
                </p>
                <p className="muted small">You've played today. A new puzzle drops at midnight UTC.</p>
                <button className="btn" onClick={onDailyResults}>
                  See results →
                </button>
              </>
            ) : (
              <>
                <p className="muted small">One go a day. Medium difficulty. Your score goes on the leaderboard.</p>
                <button className="btn signal-btn" onClick={onDaily}>
                  Play today's five →
                </button>
              </>
            )}
            <button className="btn ghost" onClick={onLeaderboard}>
              Leaderboard
            </button>
          </section>

          <section className="mode free">
            <div className="mode-head">
              <span className="kicker">Free play</span>
              <span className="kicker muted">{best !== null ? `Best ${best.toFixed(2)}` : 'Unlimited'}</span>
            </div>
            <h2>Practice</h2>
            <div className="segmented" role="radiogroup" aria-label="Difficulty">
              {DIFFS.map((d) => (
                <button key={d.id} role="radio" aria-checked={diff === d.id} className={diff === d.id ? 'on' : ''} onClick={() => choose(d.id)}>
                  {d.label}
                </button>
              ))}
            </div>
            <p className="muted small">{DIFFS.find((d) => d.id === diff)?.note}</p>
            <button className="btn" onClick={() => onFree(diff)}>
              Play five rounds →
            </button>
          </section>
        </div>
      </div>
    </main>
  )
}
