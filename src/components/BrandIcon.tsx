import { FULL_COLOUR, bySlug } from "../game/brands";
import { hexToHsb, hsbToHex } from "../game/colour";
import type { Tamper } from "../game/rounds";

interface Props {
  slug: string;
  size?: number;
  color?: string; // defaults to the brand colour
  tamper?: Tamper;
  hide?: { grid: 2 | 3; cell: number }; // cover one cell with a dashed "missing" box
  outline?: boolean; // draw the shape's outline only
  view?: [number, number, number]; // centre x, centre y and width of the visible area, in the 24 x 24 icon box
  className?: string;
  style?: React.CSSProperties;
  label?: boolean; // give it an accessible name (off for quiz rounds, where the name is the answer)
}

export function brandColor(slug: string) {
  return "#" + bySlug(slug).hex;
}

export function BrandIcon({
  slug,
  size = 120,
  color,
  tamper,
  hide,
  outline,
  view,
  className,
  style,
  label,
}: Props) {
  const b = bySlug(slug);
  let fill = color ?? "#" + b.hex;
  if (tamper?.hue || tamper?.sat || tamper?.bri) {
    const c = hexToHsb(fill);
    const clamp = (v: number) => Math.max(0, Math.min(100, v));
    fill = hsbToHex({
      h: (c.h + (tamper.hue ?? 0) + 360) % 360,
      s: clamp(c.s + (tamper.sat ?? 0)),
      b: clamp(c.b + (tamper.bri ?? 0)),
    });
  }
  // Real multi-colour artwork, unless the round asks for one flat colour (e.g. a black silhouette).
  const full = color === undefined ? FULL_COLOUR[slug] : undefined;
  const hueFilter = tamper?.hue
    ? { filter: `hue-rotate(${tamper.hue}deg)` }
    : undefined;
  const t: string[] = ["translate(12 12)"];
  if (tamper?.rotate) t.push(`rotate(${tamper.rotate})`);
  if (tamper?.flip) t.push("scale(-1 1)");
  if (tamper?.squash) t.push(`scale(${tamper.squash} 1)`);
  if (tamper?.stretch) t.push(`scale(1 ${tamper.stretch})`);
  t.push("translate(-12 -12)");
  const viewBox = view
    ? `${view[0] - view[2] / 2} ${view[1] - view[2] / 2} ${view[2]} ${view[2]}`
    : "-1 -1 26 26";
  const strokeWidth = outline ? 0.35 : tamper?.stroke;
  const cellSize = hide ? 24 / hide.grid : 0;
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox={viewBox}
      {...(label
        ? { role: "img", "aria-label": `${b.title} logo` }
        : { "aria-hidden": true })}
    >
      {full && !outline ? (
        <g transform={t.join(" ")} style={hueFilter}>
          <svg
            x={0}
            y={0}
            width={24}
            height={24}
            viewBox={`0 0 ${full.w} ${full.h}`}
            dangerouslySetInnerHTML={{ __html: full.body }}
          />
        </g>
      ) : (
        <path
          d={b.path}
          fill={outline ? "none" : fill}
          transform={t.join(" ")}
          stroke={outline || tamper?.stroke ? fill : undefined}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          vectorEffect={outline ? "non-scaling-stroke" : undefined}
          style={outline ? { strokeWidth: 2.5 } : undefined}
        />
      )}
      {hide && (
        <rect
          className="missing-box"
          x={(hide.cell % hide.grid) * cellSize + 0.25}
          y={Math.floor(hide.cell / hide.grid) * cellSize + 0.25}
          width={cellSize - 0.5}
          height={cellSize - 0.5}
          fill="#FFFFFF"
          stroke="#E4202B"
          strokeWidth={0.45}
          strokeDasharray="1.1 0.8"
        />
      )}
    </svg>
  );
}

/** One cell of a logo, zoomed in, for Missing piece. Can be flipped or turned as a decoy. */
export function CellPiece({
  slug,
  cell,
  grid,
  flip,
  rot,
  color,
  size = 72,
}: {
  slug: string;
  cell: number;
  grid: 2 | 3;
  flip?: boolean;
  rot?: number;
  color: string;
  size?: number;
}) {
  const b = bySlug(slug);
  const w = 24 / grid;
  const x = (cell % grid) * w;
  const y = Math.floor(cell / grid) * w;
  const cx = x + w / 2;
  const cy = y + w / 2;
  const t: string[] = [];
  if (rot) t.push(`rotate(${rot} ${cx} ${cy})`);
  if (flip) t.push(`translate(${2 * cx} 0) scale(-1 1)`);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${x} ${y} ${w} ${w}`}
      aria-hidden="true"
    >
      <g transform={t.join(" ") || undefined}>
        <path d={b.path} fill={color} />
      </g>
    </svg>
  );
}
