import { useCallback, useEffect, useRef, useState } from 'react'
import { BrandIcon, QuadPiece, brandColor } from '../components/BrandIcon'
import { Confetti, CountUp, backdropFor, buzz, verdict } from '../components/Fun'
import { bySlug } from '../game/brands'
import { type HSB, hsbToHex } from '../game/colour'
import { type Answer, type Difficulty, type Round, ROUND_NAMES, SETTINGS, scoreRound } from '../game/rounds'

type Phase = 'intro' | 'memorise' | 'answer' | 'reveal'

interface Props {
  rounds: Round[]
  difficulty: Difficulty
  label: string
  onDone: (answers: Answer[], per: number[]) => void
  onQuit: () => void
}

const START_COLOUR: HSB = { h: 200, s: 50, b: 70 }
const GREY = '#C9C9C9'

const initialDraft = (round: Round): Answer => (round.type === 'colour' ? { type: 'colour', value: { ...START_COLOUR } } : null)

export function Game({ rounds, difficulty, label, onDone, onQuit }: Props) {
  const settings = SETTINGS[difficulty]
  const [index, setIndex] = useState(0)
  const round = rounds[index]
  const [phase, setPhase] = useState<Phase>('intro')
  const [draft, setDraft] = useState<Answer>(initialDraft(round))
  const [answers, setAnswers] = useState<Answer[]>([])
  const [scores, setScores] = useState<number[]>([])
  const [timeLeft, setTimeLeft] = useState(settings.colourTime)
  const [memLeft, setMemLeft] = useState(settings.memoriseMs)
  const [streak, setStreak] = useState(0)
  const draftRef = useRef(draft)
  draftRef.current = draft

  const showsMemory = round.type === 'colour' && settings.memoriseMs > 0
  const timeLimit = round.type === 'colour' ? settings.colourTime : settings.choiceTime

  // Round title card
  useEffect(() => {
    if (phase !== 'intro') return
    const id = setTimeout(() => setPhase(showsMemory ? 'memorise' : 'answer'), 1100)
    return () => clearTimeout(id)
  }, [phase, showsMemory])

  // Easy mode: show the real colour first
  useEffect(() => {
    if (phase !== 'memorise') return
    const start = Date.now()
    const id = setInterval(() => {
      const left = settings.memoriseMs - (Date.now() - start)
      setMemLeft(Math.max(0, left))
      if (left <= 0) {
        clearInterval(id)
        setPhase('answer')
      }
    }, 40)
    return () => clearInterval(id)
  }, [phase, settings.memoriseMs])

  const lock = useCallback(
    (answer: Answer) => {
      const s = scoreRound(round, answer, difficulty)
      setAnswers((a) => [...a, answer])
      setScores((sc) => [...sc, s])
      setStreak((st) => (s >= 7 ? st + 1 : 0))
      buzz(s >= 7 ? 15 : [40, 60, 40])
      setPhase('reveal')
    },
    [round, difficulty],
  )

  // Answer timer
  useEffect(() => {
    if (phase !== 'answer') return
    setTimeLeft(timeLimit)
    const start = Date.now()
    const id = setInterval(() => {
      const left = timeLimit - (Date.now() - start) / 1000
      setTimeLeft(Math.max(0, left))
      if (left <= 0) {
        clearInterval(id)
        lock(draftRef.current)
      }
    }, 100)
    return () => clearInterval(id)
  }, [phase, index, timeLimit, lock])

  const next = useCallback(() => {
    if (index + 1 >= rounds.length) {
      onDone(answers, scores)
      return
    }
    setIndex(index + 1)
    setDraft(initialDraft(rounds[index + 1]))
    setMemLeft(settings.memoriseMs)
    setPhase('intro')
  }, [index, rounds, answers, scores, onDone, settings.memoriseMs])

  // Keyboard: 1-4 to pick, Enter to lock in / continue
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.key !== 'Enter') return
      const choices = round.type === 'fake' ? round.options : round.type === 'colour' ? 0 : round.options.length
      const n = Number(e.key)
      if (phase === 'answer' && n >= 1 && n <= choices) setDraft({ type: 'choice', index: n - 1 })
      if (e.key === 'Enter') {
        if (phase === 'answer' && draftRef.current) lock(draftRef.current)
        else if (phase === 'reveal') next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, round, lock, next])

  const score = scores[index]
  const brand = bySlug(round.brand)
  const total = scores.reduce((a, b) => a + b, 0)

  return (
    <main className="screen game">
      <header className="bar">
        <button className="link" onClick={onQuit} aria-label="Quit to home">
          ← {label}
        </button>
        <span className="bar-right">
          {streak >= 2 && <span className="streak">Streak ×{streak}</span>}
          <span className="mono">
            {total.toFixed(2)} <span className="muted">pts</span>
          </span>
        </span>
      </header>
      <div className="progress" aria-label={`Round ${index + 1} of ${rounds.length}`}>
        {rounds.map((_, i) => (
          <div key={i} className={i < index || (i === index && phase === 'reveal') ? 'on' : i === index ? 'now' : ''} />
        ))}
      </div>

      {phase === 'intro' ? (
        <div className="round-intro" key={`intro-${index}`}>
          <span className="kicker muted">
            Round {index + 1} of {rounds.length}
          </span>
          <h2>{ROUND_NAMES[round.type]}</h2>
          <p className="lede">{introLine(round, settings.memoriseMs > 0)}</p>
        </div>
      ) : (
        <div className="game-grid" key={`round-${index}`}>
          <section
            className={`stage ${phase === 'reveal' ? (score >= 7 ? 'good' : 'bad') : ''}`}
            aria-live="polite"
            style={{ background: stageBg(round, phase) }}
          >
            <Stage round={round} phase={phase} draft={draft} setDraft={setDraft} difficulty={difficulty} />
            {phase === 'reveal' && score >= 9 && <Confetti colors={[brandColor(round.brand), '#111111', '#E4202B']} />}
          </section>

          <section className="panel">
            <div className="kicker signal">
              {ROUND_NAMES[round.type]} · {index + 1}/{rounds.length}
            </div>

            {phase === 'memorise' && (
              <>
                <p className="prompt">
                  This is <strong>{brand.title}</strong>. Remember its colour.
                </p>
                <div className="timebar">
                  <div style={{ width: `${(memLeft / settings.memoriseMs) * 100}%` }} />
                </div>
              </>
            )}

            {phase === 'answer' && (
              <>
                <p className="prompt">{answerPrompt(round)}</p>
                <Controls round={round} draft={draft} setDraft={setDraft} />
                <div className="spacer" />
                <div className={`timebar ${timeLeft <= 5 ? 'urgent' : ''}`} aria-label={`${Math.ceil(timeLeft)} seconds left`}>
                  <div style={{ width: `${(timeLeft / timeLimit) * 100}%` }} />
                </div>
                <button className="btn signal-btn" disabled={!draft} onClick={() => draft && lock(draft)}>
                  Lock in <span className="kbd">↵</span>
                </button>
              </>
            )}

            {phase === 'reveal' && (
              <>
                <div className={`round-score ${score >= 7 ? 'pop' : 'shake'}`}>
                  <span className="big">
                    <CountUp value={score} />
                  </span>
                  <span className="muted">/ 10</span>
                </div>
                <p className="verdict">{verdict(score)}</p>
                <Reveal round={round} answer={answers[index]} />
                <div className="spacer" />
                <button className="btn" onClick={next} autoFocus>
                  {index + 1 >= rounds.length ? 'See results →' : 'Next round →'}
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  )
}

function stageBg(round: Round, phase: Phase) {
  if (round.type === 'colour' && phase !== 'reveal' && phase !== 'memorise') return undefined
  if (round.type === 'fake') return undefined
  return backdropFor(brandColor(round.brand)) === '#111111' ? '#111111' : undefined
}

function introLine(round: Round, easy: boolean) {
  switch (round.type) {
    case 'colour':
      return easy ? 'See the logo, then rebuild its colour.' : 'Rebuild a famous brand colour from memory.'
    case 'missing':
      return 'A corner of the logo is missing. Find it.'
    case 'fake':
      return "One of these isn't quite right. Find the fake."
    case 'name':
      return 'Name the brand from its mark alone.'
  }
}

function answerPrompt(round: Round) {
  const b = bySlug(round.brand)
  switch (round.type) {
    case 'colour':
      return (
        <>
          What colour is the <strong>{b.title}</strong> logo?
        </>
      )
    case 'missing':
      return 'Which piece completes the logo?'
    case 'fake':
      return 'Tap the fake.'
    case 'name':
      return 'Whose logo is this?'
  }
}

interface StageProps {
  round: Round
  phase: Phase
  draft: Answer
  setDraft: (a: Answer) => void
  difficulty: Difficulty
}

function Stage({ round, phase, draft, setDraft, difficulty }: StageProps) {
  switch (round.type) {
    case 'colour': {
      const fill =
        phase === 'memorise' || phase === 'reveal' ? undefined : draft?.type === 'colour' ? hsbToHex(draft.value) : GREY
      if (phase === 'reveal' && draft?.type === 'colour') {
        return (
          <div className="duo">
            <figure>
              <BrandIcon slug={round.brand} size={140} color={hsbToHex(draft.value)} className="pop-in" />
              <figcaption className="kicker">Yours</figcaption>
            </figure>
            <figure>
              <BrandIcon slug={round.brand} size={140} className="pop-in delay" label />
              <figcaption className="kicker">Real</figcaption>
            </figure>
          </div>
        )
      }
      return <BrandIcon slug={round.brand} size={200} color={fill} className="hero-icon pop-in" />
    }
    case 'name': {
      const color = SETTINGS[difficulty].nameInColour || phase === 'reveal' ? undefined : '#111111'
      return <BrandIcon slug={round.brand} size={200} color={color} className="hero-icon pop-in" />
    }
    case 'missing':
      return <BrandIcon slug={round.brand} size={200} hideQuad={phase === 'reveal' ? undefined : round.quad} className="hero-icon pop-in" />
    case 'fake': {
      const chosen = draft?.type === 'choice' ? draft.index : -1
      return (
        <div className={`fake-grid n${round.options}`}>
          {Array.from({ length: round.options }, (_, i) => {
            const cls = [
              'choice',
              'pop-in',
              phase !== 'reveal' && chosen === i ? 'picked' : '',
              phase === 'reveal' && i === round.correct ? 'right' : '',
              phase === 'reveal' && chosen === i && i !== round.correct ? 'wrong' : '',
            ].join(' ')
            return (
              <button
                key={i}
                className={cls}
                style={{ animationDelay: `${i * 70}ms` }}
                disabled={phase !== 'answer'}
                onClick={() => setDraft({ type: 'choice', index: i })}
                aria-label={`Logo ${i + 1}`}
                aria-pressed={chosen === i}
              >
                <BrandIcon slug={round.brand} size={96} tamper={i === round.correct ? round.fake : undefined} />
                {phase === 'reveal' && i === round.correct && <span className="tag">Fake</span>}
              </button>
            )
          })}
        </div>
      )
    }
  }
}

function Controls({ round, draft, setDraft }: { round: Round; draft: Answer; setDraft: (a: Answer) => void }) {
  if (round.type === 'colour' && draft?.type === 'colour') {
    const v = draft.value
    const set = (k: keyof HSB, n: number) => setDraft({ type: 'colour', value: { ...v, [k]: n } })
    const hueBg = 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)'
    const satBg = `linear-gradient(to right, ${hsbToHex({ ...v, s: 0 })}, ${hsbToHex({ ...v, s: 100 })})`
    const briBg = `linear-gradient(to right, #000, ${hsbToHex({ ...v, b: 100 })})`
    return (
      <div className="controls">
        <div className="swatch-row">
          <div className="swatch" style={{ background: hsbToHex(v) }} />
          <span className="muted mono">{hsbToHex(v)}</span>
        </div>
        <Slider label="Hue" min={0} max={360} value={v.h} bg={hueBg} onChange={(n) => set('h', n)} />
        <Slider label="Saturation" min={0} max={100} value={v.s} bg={satBg} onChange={(n) => set('s', n)} />
        <Slider label="Brightness" min={0} max={100} value={v.b} bg={briBg} onChange={(n) => set('b', n)} />
      </div>
    )
  }
  const chosen = draft?.type === 'choice' ? draft.index : -1
  if (round.type === 'missing') {
    const color = brandColor(round.brand)
    const bg = backdropFor(color)
    return (
      <div className="piece-grid">
        {round.options.map((o, i) => (
          <button
            key={i}
            className={`choice pop-in ${chosen === i ? 'picked' : ''}`}
            style={{ animationDelay: `${i * 60}ms`, background: bg }}
            onClick={() => setDraft({ type: 'choice', index: i })}
            aria-label={`Piece ${i + 1}`}
            aria-pressed={chosen === i}
          >
            <QuadPiece slug={o.slug} quad={o.quad} flip={o.flip} color={color} />
            <span className="num">{i + 1}</span>
          </button>
        ))}
      </div>
    )
  }
  if (round.type === 'name') {
    return (
      <div className="name-grid">
        {round.options.map((name, i) => (
          <button
            key={i}
            className={`name-choice pop-in ${chosen === i ? 'picked' : ''}`}
            style={{ animationDelay: `${i * 60}ms` }}
            onClick={() => setDraft({ type: 'choice', index: i })}
            aria-pressed={chosen === i}
          >
            <span className="num">{i + 1}</span>
            {name}
          </button>
        ))}
      </div>
    )
  }
  return <p className="muted small">Tip: press 1 to {round.type === 'fake' ? round.options : 4} to choose.</p>
}

function Slider(props: { label: string; min: number; max: number; value: number; bg: string; onChange: (n: number) => void }) {
  return (
    <label className="slider">
      <span className="slider-label">
        {props.label}
        <span className="muted mono">{props.value}</span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        value={props.value}
        style={{ background: props.bg }}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  )
}

function Reveal({ round, answer }: { round: Round; answer: Answer }) {
  const b = bySlug(round.brand)
  if (round.type === 'colour') {
    const yours = answer?.type === 'colour' ? hsbToHex(answer.value) : null
    return (
      <div className="compare">
        <div>
          <div className="swatch lg" style={{ background: yours ?? '#fff' }} />
          <span className="kicker">Yours</span>
          <span className="mono">{yours ?? 'No answer'}</span>
        </div>
        <div>
          <div className="swatch lg" style={{ background: '#' + b.hex }} />
          <span className="kicker">{b.title}</span>
          <span className="mono">#{b.hex}</span>
        </div>
      </div>
    )
  }
  const right = answer?.type === 'choice' && answer.index === round.correct
  if (round.type === 'missing') {
    const color = '#' + b.hex
    const opt = round.options[round.correct]
    return (
      <div className="reveal-text">
        <p>
          {right ? 'Right piece.' : answer ? 'Not that one. It was:' : 'Out of time. It was:'} <strong>{b.title}</strong>
        </p>
        {!right && (
          <div className="mini-piece" style={{ background: backdropFor(color) }}>
            <QuadPiece slug={opt.slug} quad={opt.quad} color={color} size={56} />
          </div>
        )}
      </div>
    )
  }
  if (round.type === 'fake') {
    return (
      <div className="reveal-text">
        <p>{right ? `You spotted the fake ${b.title} logo.` : answer ? 'That one was genuine.' : 'Out of time.'}</p>
        <p className="muted">{round.tell}</p>
      </div>
    )
  }
  return (
    <div className="reveal-text">
      <p>
        {right ? 'Correct, it’s ' : answer ? 'Nope, it’s ' : 'Out of time. It’s '}
        <strong>{b.title}</strong>.
      </p>
    </div>
  )
}
