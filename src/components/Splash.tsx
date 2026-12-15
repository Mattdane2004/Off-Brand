import { useEffect, useMemo } from 'react'
import { BRANDS } from '../game/brands'
import { BrandIcon } from './BrandIcon'

const SPLASH_MS = 2600

/** Logos pop in one after another, then the name lands. Tap to skip. */
export function Splash({ onDone }: { onDone: () => void }) {
  const logos = useMemo(() => {
    const famous = BRANDS.filter((b) => b.tier === 1)
    return [...famous].sort(() => Math.random() - 0.5).slice(0, 24)
  }, [])

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onDone()
    const id = setTimeout(onDone, SPLASH_MS)
    return () => clearTimeout(id)
  }, [onDone])

  return (
    <button className="splash" onClick={onDone} aria-label="Skip intro">
      <div className="splash-grid" aria-hidden="true">
        {logos.map((b, i) => (
          <div key={b.slug} className="splash-cell" style={{ animationDelay: `${i * 55}ms` }}>
            <BrandIcon slug={b.slug} size={56} />
          </div>
        ))}
      </div>
      <div className="splash-title">
        <span>Off</span>
        <span>Brand</span>
      </div>
    </button>
  )
}
