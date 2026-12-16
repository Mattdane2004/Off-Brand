import { useCallback, useEffect, useRef, useState } from 'react'
import { BrandIcon, CellPiece, brandColor } from '../components/BrandIcon'
import { Confetti, CountUp, backdropFor, buzz, verdict } from '../components/Fun'
import { FULL_COLOUR, bySlug } from '../game/brands'
import { type HSB, hsbToHex } from '../game/colour'
import { type Answer, type Difficulty, type Round, ROUND_NAMES, SETTINGS, choiceCount, scoreRound, timeFor } from '../game/rounds'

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
  const timeLimit = timeFor(round, difficulty)
  const startedAt = useRef(0)
  const [misses, setMisses] = useState<number[]>([])
  const missesRef = useRef(misses)
  missesRef.current = misses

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
    (raw: Answer) => {
      const fast = round.type === 'zoom' || round.type === 'blur'
      const answer: Answer =
        fast && raw?.type === 'choice'
          ? { ...raw, t: Math.round((Date.now() - startedAt.current) / 100) / 10, misses: missesRef.current }
          : raw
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
    startedAt.current = start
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
    setMisses([])
    setDraft(initialDraft(rounds[index + 1]))
    setMemLeft(settings.memoriseMs)
    setPhase('intro')
  }, [index, rounds, answers, scores, onDone, settings.memoriseMs])

  /** Tap or key press on option i. Swap builds a pair; zoom and blur lock straight away (speed counts). */
  const choose = useCallback(
    (i: number) => {
      if (round.type === 'swap') {
        const cur = draftRef.current
        const sel = cur?.type === 'pair' ? [cur.a, cur.b] : cur?.type === 'choice' ? [cur.index] : []
        const nextSel = sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i].slice(-2)
        setDraft(
          nextSel.length === 2
            ? { type: 'pair', a: nextSel[0], b: nextSel[1] }
            : nextSel.length === 1
              ? { type: 'choice', index: nextSel[0] }
              : null,
        )
        return
      }
      if (round.type === 'zoom' || round.type === 'blur') {
        // A wrong guess doesn't end the round: it is crossed out and costs points.
        if (i === round.correct) lock({ type: 'choice', index: i })
        else if (!missesRef.current.includes(i)) {
          setMisses((m) => [...m, i])
          buzz([30, 40, 30])
        }
        return
      }
      setDraft({ type: 'choice', index: i })
    },
    [round, lock],
  )

  // Keyboard: 1-4 to pick, Enter to lock in / continue
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.key !== 'Enter') return
      const n = Number(e.key)
      if (phase === 'answer' && n >= 1 && n <= choiceCount(round)) choose(n - 1)
      if (e.key === 'Enter') {
        // Stop the same key press also clicking the "Next round" button that takes focus on reveal.
        e.preventDefault()
        if (phase === 'answer' && lockable(round, draftRef.current)) lock(draftRef.current)
        else if (phase === 'reveal') next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, round, lock, next, choose])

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
            style={{ background: stageBg(round, phase, difficulty) }}
          >
            <Stage round={round} phase={phase} draft={draft} choose={choose} difficulty={difficulty} timeLimit={timeLimit} timeLeft={timeLeft} />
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
                <Controls round={round} draft={draft} setDraft={setDraft} choose={choose} misses={misses} />
                <div className="spacer" />
                <div className={`timebar ${timeLeft <= 5 ? 'urgent' : ''}`} aria-label={`${Math.ceil(timeLeft)} seconds left`}>
                  <div style={{ width: `${(timeLeft / timeLimit) * 100}%` }} />
                </div>
                {round.type !== 'zoom' && round.type !== 'blur' && (
                  <button className="btn signal-btn" disabled={!lockable(round, draft)} onClick={() => draft && lock(draft)}>
                    Lock in <span className="kbd">↵</span>
                  </button>
                )}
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

function lockable(round: Round, draft: Answer) {
  if (!draft) return false
  return round.type === 'swap' ? draft.type === 'pair' : true
}

/** A dark stage only when the logo is actually drawn in a light colour, so nothing ends up black on black. */
function stageBg(round: Round, phase: Phase, difficulty: Difficulty) {
  if (['real', 'fake', 'swap', 'odd'].includes(round.type)) return undefined
  if (round.type === 'colour' && phase !== 'reveal' && phase !== 'memorise') return undefined
  if (round.type === 'name' && !SETTINGS[difficulty].nameInColour && phase !== 'reveal') return undefined
  if (FULL_COLOUR[round.brand]) return undefined
  return backdropFor(brandColor(round.brand)) === '#111111' ? '#111111' : undefined
}

function introLine(round: Round, easy: boolean) {
  switch (round.type) {
    case 'colour':
      return easy ? 'See the logo, then rebuild its colour.' : 'Rebuild a famous brand colour from memory.'
    case 'real':
      return 'Only one of these is genuine. The others are each off in a different way.'
    case 'missing':
      return 'A piece of the logo is missing. Find it. Careful: some pieces are turned or flipped.'
    case 'fake':
      return "One of these isn't quite right. Find the fake."
    case 'name':
      return 'Name the brand from a cropped piece of its logo.'
    case 'zoom':
      return 'A close-up slowly zooms out. Name it fast: wrong guesses cost points.'
    case 'blur':
      return 'A blurred logo slowly sharpens. Name it fast: wrong guesses cost points.'
    case 'swap':
      return 'Two of these brands have swapped colours. Find both.'
    case 'odd':
      return 'Three of these brands have something in common. Find the one that doesn’t.'
    case 'meaning':
      return 'Famous marks hide stories. Do you know this one?'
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
    case 'real':
      return 'Tap the real one.'
    case 'missing':
      return 'Which piece completes the logo?'
    case 'fake':
      return 'Tap the fake.'
    case 'name':
    case 'zoom':
    case 'blur':
      return 'Whose logo is this?'
    case 'swap':
      return 'Tap the two logos wearing each other’s colours.'
    case 'odd':
      return 'Which one is the odd one out?'
    case 'meaning':
      return (
        <>
          What does the <strong>{b.title}</strong> logo stand for?
        </>
      )
  }
}

interface StageProps {
  round: Round
  phase: Phase
  draft: Answer
  choose: (i: number) => void
  difficulty: Difficulty
  timeLimit: number
  timeLeft: number
}

const selected = (draft: Answer): number[] =>
  draft?.type === 'pair' ? [draft.a, draft.b] : draft?.type === 'choice' ? [draft.index] : []

/** A grid of tappable logos, used by Spot the real, Silhouette, Colour swap and Odd one out. */
function Tiles({
  n,
  phase,
  draft,
  choose,
  isRight,
  tag,
  render,
}: {
  n: number
  phase: Phase
  draft: Answer
  choose: (i: number) => void
  isRight: (i: number) => boolean
  tag?: (i: number) => string | null
  render: (i: number) => React.ReactNode
}) {
  const sel = selected(draft)
  return (
    <div className={`fake-grid n${n}`}>
      {Array.from({ length: n }, (_, i) => {
        const cls = [
          'choice',
          'pop-in',
          phase !== 'reveal' && sel.includes(i) ? 'picked' : '',
          phase === 'reveal' && isRight(i) ? 'right' : '',
          phase === 'reveal' && sel.includes(i) && !isRight(i) ? 'wrong' : '',
        ].join(' ')
        const t = phase === 'reveal' ? tag?.(i) : null
        return (
          <button
            key={i}
            className={cls}
            style={{ animationDelay: `${i * 70}ms` }}
            disabled={phase !== 'answer'}
            onClick={() => choose(i)}
            aria-label={`Logo ${i + 1}`}
            aria-pressed={sel.includes(i)}
          >
            {render(i)}
            <span className="num">{i + 1}</span>
            {t && <span className={`tag ${isRight(i) ? 'ok' : ''}`}>{t}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Stage({ round, phase, draft, choose, difficulty, timeLimit, timeLeft }: StageProps) {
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
      return (
        <BrandIcon
          slug={round.brand}
          size={200}
          color={color}
          view={phase === 'reveal' ? undefined : round.view}
          className={`hero-icon pop-in ${round.view && phase !== 'reveal' ? 'cropped' : ''}`}
        />
      )
    }
    case 'meaning':
      return <BrandIcon slug={round.brand} size={200} className="hero-icon pop-in" label />
    case 'zoom': {
      // Zoom out from an 8-unit close-up to the whole logo over the first 80% of the time.
      const p = phase === 'reveal' ? 1 : Math.min(1, (timeLimit - timeLeft) / (timeLimit * 0.8))
      const e = p * p
      const w = 8 + (26 - 8) * e
      const cx = round.focus[0] + (12 - round.focus[0]) * e
      const cy = round.focus[1] + (12 - round.focus[1]) * e
      return (
        <div className="zoom-frame">
          <BrandIcon slug={round.brand} size={200} view={[cx, cy, w]} className="hero-icon" />
        </div>
      )
    }
    case 'blur': {
      const p = phase === 'reveal' ? 1 : Math.min(1, (timeLimit - timeLeft) / (timeLimit * 0.8))
      const px = 26 * Math.pow(1 - p, 1.6)
      return <BrandIcon slug={round.brand} size={200} className="hero-icon" style={{ filter: `blur(${px.toFixed(1)}px)` }} />
    }
    case 'missing':
      return (
        <BrandIcon
          slug={round.brand}
          size={200}
          hide={phase === 'reveal' ? undefined : { grid: round.grid, cell: round.cell }}
          className="hero-icon pop-in"
        />
      )
    case 'real':
      return (
        <Tiles
          n={round.tiles.length}
          phase={phase}
          draft={draft}
          choose={choose}
          isRight={(i) => i === round.correct}
          tag={(i) => (i === round.correct ? 'Real' : round.tells[i])}
          render={(i) => <BrandIcon slug={round.brand} size={96} tamper={round.tiles[i] ?? undefined} />}
        />
      )
    case 'fake':
      return (
        <Tiles
          n={round.options}
          phase={phase}
          draft={draft}
          choose={choose}
          isRight={(i) => i === round.correct}
          tag={(i) => (i === round.correct ? 'Fake' : null)}
          render={(i) => <BrandIcon slug={round.brand} size={96} tamper={i === round.correct ? round.fake : undefined} />}
        />
      )
    case 'swap': {
      const [a, b] = round.swapped
      const colourOf = (i: number) => {
        if (phase === 'reveal') return undefined
        const j = i === a ? b : i === b ? a : i
        return brandColor(round.logos[j])
      }
      return (
        <Tiles
          n={round.logos.length}
          phase={phase}
          draft={draft}
          choose={choose}
          isRight={(i) => round.swapped.includes(i)}
          tag={(i) => (round.swapped.includes(i) ? 'Swapped' : null)}
          render={(i) => <BrandIcon slug={round.logos[i]} size={96} color={colourOf(i)} />}
        />
      )
    }
    case 'odd':
      return (
        <Tiles
          n={round.logos.length}
          phase={phase}
          draft={draft}
          choose={choose}
          isRight={(i) => i === round.correct}
          tag={(i) => bySlug(round.logos[i]).title}
          render={(i) => <BrandIcon slug={round.logos[i]} size={96} />}
        />
      )
  }
}

function Controls({
  round,
  draft,
  setDraft,
  choose,
  misses,
}: {
  round: Round
  draft: Answer
  setDraft: (a: Answer) => void
  choose: (i: number) => void
  misses: number[]
}) {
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
            onClick={() => choose(i)}
            aria-label={`Piece ${i + 1}`}
            aria-pressed={chosen === i}
          >
            <CellPiece slug={o.slug} cell={o.cell} grid={round.grid} flip={o.flip} rot={o.rot} color={color} />
            <span className="num">{i + 1}</span>
          </button>
        ))}
      </div>
    )
  }
  if (round.type === 'name' || round.type === 'zoom' || round.type === 'blur' || round.type === 'meaning') {
    return (
      <div className={`name-grid ${round.type === 'meaning' ? 'long' : ''}`}>
        {round.options.map((name, i) => (
          <button
            key={i}
            className={`name-choice pop-in ${chosen === i ? 'picked' : ''} ${misses.includes(i) ? 'missed' : ''}`}
            style={{ animationDelay: `${i * 60}ms` }}
            onClick={() => choose(i)}
            disabled={misses.includes(i)}
            aria-pressed={chosen === i}
          >
            <span className="num">{i + 1}</span>
            {name}
          </button>
        ))}
      </div>
    )
  }
  if (round.type === 'swap') {
    const n = selected(draft).length
    return <p className="muted small">{n === 2 ? 'Two picked. Lock in when ready.' : `Pick ${2 - n} more.`}</p>
  }
  return <p className="muted small">Tip: press 1 to {choiceCount(round)} to choose.</p>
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
  if (round.type === 'swap') {
    const [x, y] = round.swapped.map((i) => bySlug(round.logos[i]).title)
    return (
      <div className="reveal-text">
        <p>
          {!answer ? 'Out of time. ' : ''}
          <strong>{x}</strong> and <strong>{y}</strong> had swapped colours.
        </p>
      </div>
    )
  }
  const right = answer?.type === 'choice' && answer.index === round.correct
  const lead = right ? 'Correct.' : answer ? 'Not that one.' : 'Out of time.'
  switch (round.type) {
    case 'missing': {
      const color = '#' + b.hex
      const opt = round.options[round.correct]
      const picked = answer?.type === 'choice' ? round.options[answer.index] : null
      const why = picked && picked.slug === b.slug ? (picked.flip ? ' That piece was flipped.' : picked.rot ? ' That piece was turned.' : '') : ''
      return (
        <div className="reveal-text">
          <p>
            {right ? 'Right piece.' : `${lead}${why} It was:`} <strong>{b.title}</strong>
          </p>
          {!right && (
            <div className="mini-piece" style={{ background: backdropFor(color) }}>
              <CellPiece slug={opt.slug} cell={opt.cell} grid={round.grid} color={color} size={56} />
            </div>
          )}
        </div>
      )
    }
    case 'real':
      return (
        <div className="reveal-text">
          <p>{right ? `You found the real ${b.title} logo.` : `${lead} The real one is marked.`}</p>
          <p className="muted">Each fake is labelled with what was changed.</p>
        </div>
      )
    case 'fake':
      return (
        <div className="reveal-text">
          <p>{right ? `You spotted the fake ${b.title} logo.` : answer ? 'That one was genuine.' : 'Out of time.'}</p>
          <p className="muted">{round.tell}</p>
        </div>
      )
    case 'odd':
      return (
        <div className="reveal-text">
          <p>
            {right ? 'Correct. ' : `${lead} `}
            The others are {round.group}. <strong>{b.title}</strong> is one of the {round.other}.
          </p>
        </div>
      )
    case 'meaning':
      return (
        <div className="reveal-text">
          <p>
            {right ? 'Correct. ' : `${lead} `}
            <strong>{round.options[round.correct]}.</strong>
          </p>
          <p className="muted">{round.fact}</p>
        </div>
      )
    case 'zoom':
    case 'blur': {
      const t = answer?.type === 'choice' ? answer.t : undefined
      return (
        <div className="reveal-text">
          <p>
            {right ? 'Correct, it’s ' : answer ? 'Nope, it’s ' : 'Out of time. It’s '}
            <strong>{b.title}</strong>.
          </p>
          {right && t !== undefined && (
            <p className="muted">
              Answered in {t.toFixed(1)}s
              {answer?.type === 'choice' && answer.misses?.length
                ? ` after ${answer.misses.length} wrong guess${answer.misses.length > 1 ? 'es' : ''} (−3 each)`
                : ''}
              . Faster scores more.
            </p>
          )}
        </div>
      )
    }
    case 'name':
      return (
        <div className="reveal-text">
          <p>
            {right ? 'Correct, it’s ' : answer ? 'Nope, it’s ' : 'Out of time. It’s '}
            <strong>{b.title}</strong>.
          </p>
        </div>
      )
  }
}
