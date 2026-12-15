import { bySlug } from '../game/brands'
import { hexToHsb, hsbToHex } from '../game/colour'
import type { Tamper } from '../game/rounds'

interface Props {
  slug: string
  size?: number
  color?: string // defaults to the brand colour
  tamper?: Tamper
  hideQuad?: number // cover one quarter with a dashed "missing" box
  className?: string
  label?: boolean // give it an accessible name (off for quiz rounds, where the name is the answer)
}

export function brandColor(slug: string) {
  return '#' + bySlug(slug).hex
}

export function BrandIcon({ slug, size = 120, color, tamper, hideQuad, className, label }: Props) {
  const b = bySlug(slug)
  let fill = color ?? '#' + b.hex
  if (tamper?.hue) {
    const c = hexToHsb(fill)
    fill = hsbToHex({ ...c, h: (c.h + tamper.hue + 360) % 360 })
  }
  const t: string[] = ['translate(12 12)']
  if (tamper?.rotate) t.push(`rotate(${tamper.rotate})`)
  if (tamper?.flip) t.push('scale(-1 1)')
  if (tamper?.squash) t.push(`scale(${tamper.squash} 1)`)
  t.push('translate(-12 -12)')
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="-1 -1 26 26"
      {...(label ? { role: 'img', 'aria-label': `${b.title} logo` } : { 'aria-hidden': true })}
    >
      <path
        d={b.path}
        fill={fill}
        transform={t.join(' ')}
        stroke={tamper?.stroke ? fill : undefined}
        strokeWidth={tamper?.stroke}
        strokeLinejoin="round"
      />
      {hideQuad !== undefined && (
        <rect
          className="missing-box"
          x={(hideQuad % 2) * 12 + 0.25}
          y={Math.floor(hideQuad / 2) * 12 + 0.25}
          width={11.5}
          height={11.5}
          fill="#FFFFFF"
          stroke="#E4202B"
          strokeWidth={0.45}
          strokeDasharray="1.1 0.8"
        />
      )}
    </svg>
  )
}

/** One quarter of a logo, zoomed in, for Missing piece. */
export function QuadPiece({ slug, quad, flip, color, size = 72 }: { slug: string; quad: number; flip?: boolean; color: string; size?: number }) {
  const b = bySlug(slug)
  const x = (quad % 2) * 12
  const y = Math.floor(quad / 2) * 12
  const cx = x + 6
  return (
    <svg width={size} height={size} viewBox={`${x} ${y} 12 12`} aria-hidden="true">
      <g transform={flip ? `translate(${2 * cx} 0) scale(-1 1)` : undefined}>
        <path d={b.path} fill={color} />
      </g>
    </svg>
  )
}
