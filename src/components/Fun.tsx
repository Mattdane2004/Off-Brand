import { useEffect, useMemo, useState } from 'react'
import { luminance } from '../game/colour'

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts a number up from 0, for scores. */
export function CountUp({ value, decimals = 2, ms = 700 }: { value: number; decimals?: number; ms?: number }) {
  const [n, setN] = useState(reduced() ? value : 0)
  useEffect(() => {
    if (reduced()) return setN(value)
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms)
      setN(value * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return <>{n.toFixed(decimals)}</>
}

/** A burst of confetti squares in the given colours. */
export function Confetti({ colors, count = 70 }: { colors: string[]; count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.25,
        dur: 1.1 + Math.random() * 0.9,
        drift: (Math.random() - 0.5) * 240,
        spin: (Math.random() - 0.5) * 900,
        size: 6 + Math.random() * 8,
        color: colors[i % colors.length],
        round: Math.random() < 0.3,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  if (reduced()) return null
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <span
          key={i}
          style={
            {
              left: `${b.left}%`,
              width: b.size,
              height: b.size * (b.round ? 1 : 0.6),
              background: b.color,
              borderRadius: b.round ? '50%' : 0,
              animationDelay: `${b.delay}s`,
              animationDuration: `${b.dur}s`,
              '--drift': `${b.drift}px`,
              '--spin': `${b.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}

export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* not supported */
  }
}

/** Dark backdrop for very light brand colours (like bright yellow), white otherwise. */
export const backdropFor = (hex: string) => (luminance(hex) > 0.55 ? '#111111' : '#FFFFFF')

export function verdict(score: number): string {
  if (score >= 9.8) return 'Pixel perfect.'
  if (score >= 9) return 'On brand.'
  if (score >= 7.5) return 'So close.'
  if (score >= 5) return 'Not bad.'
  if (score >= 2.5) return 'Bit off.'
  if (score > 0) return 'Way off brand.'
  return 'Off brand.'
}

export function rankTitle(total: number): string {
  if (total >= 46) return 'Brand Guardian'
  if (total >= 40) return 'Creative Director'
  if (total >= 32) return 'Art Director'
  if (total >= 24) return 'Senior Designer'
  if (total >= 15) return 'Junior Designer'
  return 'Design Intern'
}
