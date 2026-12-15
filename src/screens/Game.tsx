import { useEffect, useRef, useState } from 'react'
import { LogoView, PieceTile } from '../components/LogoView'
import { type HSB, hsbToHex } from '../game/colour'
import {
  type Answer,
  type Difficulty,
  type Round,
  ROUND_NAMES,
  SETTINGS,
  SPACING_MAX,
  SPACING_MIN,
  scoreRound,
} from '../game/rounds'

type Phase = 'memorise' | 'answer' | 'reveal'

interface Props {
  rounds: Round[]
  difficulty: Difficulty
  label: string
  onDone: (answers: Answer[], per: number[]) => void
  onQuit: () => void
}

const START_COLOUR: HSB = { h: 180, s: 50, b: 60 }

function initialDraft(round: Round): Answer {
  if (round.type === 'colour') return { type: 'colour', value: { ...START_COLOUR } }
  if (round.type === 'spacing') return { type: 'spacing', value: 0.06 }
  return null
}

export function Game({ rounds, difficulty, label, onDone, onQuit }: Props) {
  const settings = SETTINGS[difficulty]
  const [index, setIndex] = useState(0)
  const round = rounds[index]
  const needsMemory = round.type === 'colour' || round.type === 'spacing'
  const [phase, setPhase] = useState<Phase>(needsMemory ? 'memorise' : 'answer')
  const [draft, setDraft] = useState<Answer>(initialDraft(round))
  const [answers, setAnswers] = useState<Answer[]>([])
  const [scores, setScores] = useState<number[]>([])
  const [timeLeft, setTimeLeft] = useState(settings.timeLimit)
  const draftRef = useRef(draft)
  draftRef.current = draft

  // Memorise countdown
  const [memLeft, setMemLeft] = useState(settings.memoriseMs)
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
    }, 50)
    return () => clearInterval(id)
  }, [phase, index, settings.memoriseMs])

  // Answer timer
  useEffect(() => {
    if (phase !== 'answer') return
    setTimeLeft(settings.timeLimit)
    const start = Date.now()
    const id = setInterval(() => {
      const left = settings.timeLimit - Math.floor((Date.now() - start) / 1000)
      setTimeLeft(Math.max(0, left))
      if (left <= 0) {
        clearInterval(id)
        lock(draftRef.current)
      }
    }, 250)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index])

  function lock(answer: Answer) {
    const s = scoreRound(round, answer, difficulty)
    setAnswers((a) => [...a, answer])
    setScores((sc) => [...sc, s])
    setPhase('reveal')
  }

  function next() {
    if (index + 1 >= rounds.length) {
      onDone(answers, scores)
      return
    }
    const nr = rounds[index + 1]
    setIndex(index + 1)
    setDraft(initialDraft(nr))
    setMemLeft(settings.memoriseMs)
    setPhase(nr.type === 'colour' || nr.type === 'spacing' ? 'memorise' : 'answer')
  }

  const canLock = draft !== null
  const score = scores[index]

  return (
    <main className="screen game">
      <header className="bar">
        <button className="link" onClick={onQuit} aria-label="Quit to home">
          ← {label}
        </button>
        <span className="signal">{ROUND_NAMES[round.type]}</span>
      </header>
      <div className="progress" aria-label={`Round ${index + 1} of ${rounds.length}`}>
        {rounds.map((_, i) => (
          <div key={i} className={i < index || (i === index && phase === 'reveal') ? 'on' : i === index ? 'now' : ''} />
        ))}
      </div>

      <div className="game-grid">
        <section className="stage" aria-live="polite">
          <Stage round={round} phase={phase} draft={draft} setDraft={setDraft} />
        </section>

        <section className="panel">
          <div className="kicker">
            Round {index + 1} / {rounds.length}
          </div>
          {phase === 'memorise' && (
            <>
              <p className="prompt">{memorisePrompt(round)}</p>
              <div className="memobar">
                <div style={{ width: `${(memLeft / settings.memoriseMs) * 100}%` }} />
              </div>
            </>
          )}

          {phase === 'answer' && (
            <>
              <p className="prompt">{answerPrompt(round)}</p>
              <Controls round={round} draft={draft} setDraft={setDraft} />
              <div className="spacer" />
              <div className="timer">
                <span>Time left</span>
                <strong className={timeLeft <= 5 ? 'signal' : ''}>0:{String(timeLeft).padStart(2, '0')}</strong>
              </div>
              <button className="btn signal-btn" disabled={!canLock} onClick={() => lock(draft)}>
                Lock in
              </button>
            </>
          )}

          {phase === 'reveal' && (
            <>
              <div className="round-score">
                <span className="big">{score.toFixed(2)}</span>
                <span className="muted">/ 10</span>
              </div>
              <Reveal round={round} answer={answers[index]} />
              <div className="spacer" />
              <button className="btn" onClick={next} autoFocus>
                {index + 1 >= rounds.length ? 'See results →' : 'Next round →'}
              </button>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

function shapeName(round: Round) {
  if (round.type !== 'colour') return ''
  return round.logo.base === 'circle' ? 'circle' : 'square'
}

function memorisePrompt(round: Round) {
  if (round.type === 'colour') return `Remember the colour of the ${shapeName(round)}.`
  if (round.type === 'spacing') return 'Remember the letter spacing of the wordmark.'
  return ''
}

function answerPrompt(round: Round) {
  switch (round.type) {
    case 'colour':
      return `Rebuild the colour of the ${shapeName(round)} from memory.`
    case 'spacing':
      return 'Set the letter spacing back to how it was.'
    case 'missing':
      return 'Which shape completes the mark?'
    case 'fake':
      return 'One of these has been tampered with. Find the fake.'
  }
}

interface StageProps {
  round: Round
  phase: Phase
  draft: Answer
  setDraft: (a: Answer) => void
}

function Stage({ round, phase, draft, setDraft }: StageProps) {
  switch (round.type) {
    case 'colour': {
      const fill =
        phase === 'memorise' || phase === 'reveal'
          ? undefined
          : draft?.type === 'colour'
            ? hsbToHex(draft.value)
            : undefined
      return (
        <div className="stage-inner">
          <LogoView logo={round.logo} size={96} baseFill={fill} />
        </div>
      )
    }
    case 'spacing': {
      const tracking = phase === 'answer' && draft?.type === 'spacing' ? draft.value : undefined
      return (
        <div className="stage-inner">
          <LogoView logo={round.logo} size={96} tracking={tracking} />
        </div>
      )
    }
    case 'missing':
      return (
        <div className="stage-inner">
          <LogoView logo={round.logo} size={96} missing={phase === 'reveal' ? undefined : round.missing} />
        </div>
      )
    case 'fake': {
      const chosen = draft?.type === 'choice' ? draft.index : -1
      return (
        <div className={`fake-grid n${round.options.length}`}>
          {round.options.map((logo, i) => {
            const cls = [
              'choice',
              phase !== 'reveal' && chosen === i ? 'picked' : '',
              phase === 'reveal' && i === round.correct ? 'right' : '',
              phase === 'reveal' && chosen === i && i !== round.correct ? 'wrong' : '',
            ].join(' ')
            return (
              <button
                key={i}
                className={cls}
                disabled={phase !== 'answer'}
                onClick={() => setDraft({ type: 'choice', index: i })}
                aria-label={`Option ${i + 1}`}
                aria-pressed={chosen === i}
              >
                <LogoView logo={logo} size={52} />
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
  if (round.type === 'spacing' && draft?.type === 'spacing') {
    return (
      <div className="controls">
        <Slider
          label="Letter spacing"
          min={SPACING_MIN * 100}
          max={SPACING_MAX * 100}
          value={Math.round(draft.value * 100)}
          bg="linear-gradient(to right, #ddd, #111)"
          onChange={(n) => setDraft({ type: 'spacing', value: n / 100 })}
          display={`${draft.value.toFixed(2)} em`}
        />
      </div>
    )
  }
  if (round.type === 'missing') {
    const chosen = draft?.type === 'choice' ? draft.index : -1
    const bg = hsbToHex(round.logo.baseColor)
    return (
      <div className="piece-grid">
        {round.options.map((p, i) => (
          <button
            key={i}
            className={`choice ${chosen === i ? 'picked' : ''}`}
            onClick={() => setDraft({ type: 'choice', index: i })}
            aria-label={`Shape ${i + 1}`}
            aria-pressed={chosen === i}
          >
            <PieceTile piece={p} bg={bg} />
          </button>
        ))}
      </div>
    )
  }
  return null
}

function Slider(props: {
  label: string
  min: number
  max: number
  value: number
  bg: string
  onChange: (n: number) => void
  display?: string
}) {
  return (
    <label className="slider">
      <span className="slider-label">
        {props.label}
        {props.display && <span className="muted">{props.display}</span>}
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
  if (round.type === 'colour') {
    const yours = answer?.type === 'colour' ? hsbToHex(answer.value) : null
    const real = hsbToHex(round.target)
    return (
      <div className="compare">
        <div>
          <div className="swatch lg" style={{ background: yours ?? '#fff' }} />
          <span className="kicker">Yours</span>
          <span className="mono">{yours ?? '—'}</span>
        </div>
        <div>
          <div className="swatch lg" style={{ background: real }} />
          <span className="kicker">Real</span>
          <span className="mono">{real}</span>
        </div>
      </div>
    )
  }
  if (round.type === 'spacing') {
    const yours = answer?.type === 'spacing' ? answer.value : null
    return (
      <div className="compare-stack">
        <div>
          <span className="kicker">Yours · {yours === null ? '—' : `${yours.toFixed(2)} em`}</span>
          <LogoView logo={round.logo} size={44} tracking={yours ?? undefined} />
        </div>
        <div>
          <span className="kicker">Real · {round.target.toFixed(2)} em</span>
          <LogoView logo={round.logo} size={44} />
        </div>
      </div>
    )
  }
  if (round.type === 'missing') {
    const right = answer?.type === 'choice' && answer.index === round.correct
    const bg = hsbToHex(round.logo.baseColor)
    return (
      <div className="reveal-text">
        <p>{right ? 'Spot on.' : answer ? 'Not quite. This was the missing piece:' : 'Out of time. This was the missing piece:'}</p>
        {!right && <PieceTile piece={round.options[round.correct]} bg={bg} />}
      </div>
    )
  }
  const right = answer?.type === 'choice' && answer.index === round.correct
  return (
    <div className="reveal-text">
      <p>{right ? 'You found it.' : answer ? 'That one was genuine.' : 'Out of time.'}</p>
      <p className="muted">{round.tell}</p>
    </div>
  )
}
