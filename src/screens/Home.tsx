import { useMemo, useState } from 'react'
import { Account } from '../components/Account'
import { BrandIcon } from '../components/BrandIcon'
import { BRANDS } from '../game/brands'
import { puzzleNumber } from '../game/daily'
import type { Difficulty } from '../game/rounds'
import { loadBest, loadDaily } from '../storage'
import { LeaderboardView } from './LeaderboardView'

interface Props {
  day: string
  onDaily: () => void
  onDailyResults: () => void
  onFree: (d: Difficulty) => void
}

const DIFFS: { id: Difficulty; label: string; note: string }[] = [
  { id: 'easy', label: 'Easy', note: 'Famous logos. 3 seconds to study each colour, 15 seconds per pick.' },
  { id: 'medium', label: 'Medium', note: 'More brands, logos in black, subtler fakes, 10 seconds per pick.' },
  { id: 'hard', label: 'Hard', note: 'Every brand, barely-there fakes, 7 seconds per pick.' },
]

/** Layout follows the client's wireframe: intro + Daily on top, Leaderboard + Practice below. */
export function Home({ day, onDaily, onDailyResults, onFree }: Props) {
  const done = loadDaily(day)
  const [diff, setDiff] = useState<Difficulty>(() => (localStorage.getItem('ob:diff') as Difficulty) || 'medium')
  const best = loadBest(diff)
  const no = String(puzzleNumber(day)).padStart(3, '0')
  const date = new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const ticker = useMemo(() => BRANDS.filter((b) => b.tier <= 2).sort(() => Math.random() - 0.5).slice(0, 18), [])

  const choose = (d: Difficulty) => {
    setDiff(d)
    localStorage.setItem('ob:diff', d)
  }

  return (
    <main className="screen home">
      <header className="topbar">
        <span className="wordmark-sm">Off Brand</span>
        <Account compact />
      </header>

      <div className="home-grid">
        <section className="intro">
          <h1 className="hero">
            Train
            <br />
            your
            <br />
            eye<span className="signal">.</span>
          </h1>
          <p className="lede">
            How well do you really know the world's logos? Rebuild brand colours from memory, find the missing piece, spot
            the fakes and name the mark.
          </p>
          <div className="ticker" aria-hidden="true">
            <div className="ticker-track">
              {[...ticker, ...ticker].map((b, i) => (
                <BrandIcon key={i} slug={b.slug} size={28} />
              ))}
            </div>
          </div>
        </section>

        <section className="card daily-card">
          <div className="card-head">
            <span className="kicker">Daily · No. {no}</span>
            <span className="kicker muted">{date}</span>
          </div>
          <h2>Today's five</h2>
          {done ? (
            <>
              <p className="card-score">
                <strong>{done.total.toFixed(2)}</strong> <span className="muted">/ 50</span>
              </p>
              <p className="muted small">Done for today. New logos at midnight.</p>
              <button className="btn" onClick={onDailyResults}>
                See your results →
              </button>
            </>
          ) : (
            <>
              <p className="muted small">Same five logos for everyone. One go. Get on the leaderboard.</p>
              <button className="btn signal-btn big-btn" onClick={onDaily}>
                Play today's five →
              </button>
            </>
          )}
        </section>

        <section className="card board-card">
          <LeaderboardView day={day} title="Today's leaderboard" compact />
        </section>

        <section className="card practice-card">
          <div className="card-head">
            <span className="kicker">Practice</span>
            <span className="kicker muted">{best !== null ? `Your best: ${best.toFixed(2)}` : 'Unlimited games'}</span>
          </div>
          <h2>Free play</h2>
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

      <footer className="foot muted small">
        Logos from <a href="https://simpleicons.org">Simple Icons</a>. All trademarks belong to their owners.
      </footer>
    </main>
  )
}
