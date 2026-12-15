import { useCallback, useEffect, useMemo, useState } from 'react'
import { Splash } from './components/Splash'
import { dailyRounds, DAILY_DIFFICULTY, todayKey } from './game/daily'
import { type Answer, type Difficulty, type Round, type RoundType, ROUND_NAMES, makeGame } from './game/rounds'
import { Game } from './screens/Game'
import { Home } from './screens/Home'
import { LeaderboardView } from './screens/LeaderboardView'
import { Results } from './screens/Results'
import { loadDaily, saveBest, saveDaily } from './storage'

type Screen =
  | { name: 'home' }
  | { name: 'leaderboard' }
  | { name: 'play'; mode: 'daily' | 'free'; difficulty: Difficulty; rounds: Round[]; key: string; only?: RoundType }
  | {
      name: 'results'
      mode: 'daily' | 'free'
      difficulty: Difficulty
      rounds: Round[]
      answers: Answer[]
      per: number[]
      newBest?: boolean
      only?: RoundType
    }

export default function App() {
  const day = useMemo(() => todayKey(), [])
  const [screen, setScreen] = useState<Screen>(() => initialScreen(day))
  const [splash, setSplash] = useState(() => !sessionStorage.getItem('ob:splash'))
  const endSplash = useCallback(() => {
    sessionStorage.setItem('ob:splash', '1')
    setSplash(false)
  }, [])

  // Keep the address bar in step, so the browser back button returns home.
  useEffect(() => {
    const hash = screen.name === 'home' ? '' : `#/${screen.name === 'play' ? screen.mode : screen.name}`
    if (location.hash !== hash) history.pushState(null, '', hash || location.pathname)
    window.scrollTo(0, 0)
  }, [screen])

  useEffect(() => {
    const onPop = () => {
      if (!location.hash) setScreen({ name: 'home' })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const home = () => setScreen({ name: 'home' })

  const startFree = (d: Difficulty, only?: RoundType) => {
    const seed = Math.random().toString(36).slice(2)
    setScreen({ name: 'play', mode: 'free', difficulty: d, rounds: makeGame(seed, d, only), key: seed, only })
  }

  const dailyResults = () => {
    const rec = loadDaily(day)
    if (!rec) return
    setScreen({ name: 'results', mode: 'daily', difficulty: DAILY_DIFFICULTY, rounds: dailyRounds(day), answers: rec.answers, per: rec.per })
  }

  if (splash && screen.name === 'home') return <Splash onDone={endSplash} />

  switch (screen.name) {
    case 'home':
      return (
        <Home
          day={day}
          onDaily={() =>
            setScreen({ name: 'play', mode: 'daily', difficulty: DAILY_DIFFICULTY, rounds: dailyRounds(day), key: day })
          }
          onDailyResults={dailyResults}
          onFree={startFree}
        />
      )
    case 'leaderboard':
      return (
        <main className="screen narrow">
          <header className="bar">
            <button className="link" onClick={home}>
              ← Off Brand
            </button>
            <span className="signal">Leaderboard</span>
          </header>
          <LeaderboardView day={day} title="Today's top 50" />
        </main>
      )
    case 'play':
      return (
        <Game
          key={screen.key}
          rounds={screen.rounds}
          difficulty={screen.difficulty}
          label={screen.mode === 'daily' ? 'Daily' : `${screen.only ? ROUND_NAMES[screen.only] : 'Free play'} · ${screen.difficulty}`}
          onQuit={home}
          onDone={(answers, per) => {
            const total = Math.round(per.reduce((a, b) => a + b, 0) * 100) / 100
            let newBest = false
            if (screen.mode === 'daily') saveDaily(day, { answers, per, total })
            else if (!screen.only) newBest = saveBest(screen.difficulty, total)
            setScreen({ name: 'results', mode: screen.mode, difficulty: screen.difficulty, rounds: screen.rounds, answers, per, newBest, only: screen.only })
          }}
        />
      )
    case 'results':
      return (
        <Results
          mode={screen.mode}
          day={day}
          difficulty={screen.difficulty}
          rounds={screen.rounds}
          answers={screen.answers}
          per={screen.per}
          newBest={screen.newBest}
          onHome={home}
          onAgain={screen.mode === 'free' ? () => startFree(screen.difficulty, screen.only) : undefined}
        />
      )
  }
}

function initialScreen(day: string): Screen {
  if (location.hash === '#/leaderboard') return { name: 'leaderboard' }
  if (location.hash === '#/daily' && !loadDaily(day)) {
    return { name: 'play', mode: 'daily', difficulty: DAILY_DIFFICULTY, rounds: dailyRounds(day), key: day }
  }
  return { name: 'home' }
}
