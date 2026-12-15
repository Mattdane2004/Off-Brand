import { hsbToHex } from '../game/colour'
import { type Logo, type Piece, cellBox, piecePath } from '../game/logo'

interface Props {
  logo: Logo
  size?: number // mark size in px; the wordmark scales with it
  baseFill?: string // override the main colour (e.g. grey while you rebuild it)
  missing?: number // index of a piece to cut out and outline
  tracking?: number // override letter spacing
  hideWordmark?: boolean
}

export function LogoView({ logo, size = 72, baseFill, missing, tracking, hideWordmark }: Props) {
  const fill = baseFill ?? hsbToHex(logo.baseColor)
  const scale = logo.markScale
  return (
    <div className="logo" style={{ gap: size * 0.18 }}>
      <svg width={size} height={size} viewBox="0 0 80 80" role="img" aria-label={`${logo.name} logo mark`}>
        <g transform={`translate(40 40) scale(${scale}) translate(-40 -40)`}>
          <Base kind={logo.base} fill={fill} />
          {logo.pieces.map((p, i) =>
            i === missing ? <MissingOutline key={i} cell={p.cell} /> : <PieceShape key={i} piece={p} />,
          )}
        </g>
      </svg>
      {!hideWordmark && (
        <span
          className="wordmark"
          style={{
            fontSize: size * 0.46,
            fontWeight: logo.weight,
            letterSpacing: `${tracking ?? logo.tracking}em`,
            color: logo.textColor,
          }}
        >
          {logo.name}
        </span>
      )}
    </div>
  )
}

function Base({ kind, fill }: { kind: Logo['base']; fill: string }) {
  return <path d={piecePath(kind, 4, 4, 72)} fill={fill} />
}

export function PieceShape({ piece, box }: { piece: Piece; box?: { x: number; y: number; s: number } }) {
  const b = box ?? cellBox(piece.cell)
  const c = b.s / 2
  return (
    <path
      d={piecePath(piece.kind, b.x, b.y, b.s)}
      fill={piece.color}
      fillRule="evenodd"
      transform={`rotate(${piece.rot} ${b.x + c} ${b.y + c})`}
    />
  )
}

function MissingOutline({ cell }: { cell: number }) {
  const b = cellBox(cell)
  return (
    <rect
      x={b.x + 1}
      y={b.y + 1}
      width={b.s - 2}
      height={b.s - 2}
      fill="#FFFFFF"
      stroke="#E4202B"
      strokeWidth={2}
      strokeDasharray="4 3"
    />
  )
}

/** One piece on its own, for the Missing piece answer buttons. Shown on the logo's main colour. */
export function PieceTile({ piece, bg }: { piece: Piece; bg: string }) {
  return (
    <svg width="64" height="64" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="0" y="0" width="40" height="40" fill={bg} />
      <PieceShape piece={piece} box={{ x: 2, y: 2, s: 36 }} />
    </svg>
  )
}
