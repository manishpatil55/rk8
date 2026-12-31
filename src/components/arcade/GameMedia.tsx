import { liveryOf, inkOn, type MediaForm } from "@/config/liveries";

/**
 * A game as the thing it was: cartridge, card, disc case, floppy, arcade sign.
 * Drawn in a 200 × 200 box standing on the bottom edge. The label window holds
 * the cover, or the title in print when there is none.
 */

interface Shape {
  /** outline of the plastic */
  body: string;
  /** moulded lines, grips, contacts; drawn darker than the shell */
  detail?: string;
  /** parts in the machine's accent colour */
  accent?: string;
  /** label window: x, y, width, height, corner radius */
  label: [number, number, number, number, number];
}

const SHAPES: Record<MediaForm, Shape> = {
  tall: {
    body: "M24 14H176V200H24Z",
    detail: "M32 24H48V28H32ZM32 34H48V38H32ZM32 44H48V48H32ZM32 54H48V58H32ZM32 64H48V68H32ZM92 176H108L100 188Z",
    accent: "M56 158H166V166H56Z",
    label: [56, 22, 110, 134, 2],
  },
  wide: {
    body: "M8 72Q8 62 18 62H42V46H158V62H182Q192 62 192 72V200H8Z",
    detail: "M16 78H26V192H16ZM174 78H184V192H174Z",
    accent: "M38 172H162V180H38Z",
    label: [38, 58, 124, 110, 5],
  },
  arch: {
    body: "M10 78Q30 38 100 38T190 78V200H10Z",
    detail: "M10 176H190V180H10Z",
    accent: "M28 160H172V168H28Z",
    label: [28, 66, 144, 90, 8],
  },
  pocket: {
    body: "M34 30H152V44H166V200H34Z",
    detail: "M44 38H142V42H44ZM44 47H156V51H44ZM92 184H108L100 193Z",
    accent: "M48 62H152V70H48Z",
    label: [48, 74, 104, 102, 5],
  },
  low: {
    body: "M20 82Q20 74 28 74H172Q180 74 180 82V186H168V200H32V186H20Z",
    detail: "M32 82H168V86H32Z",
    accent: "M34 176H166V182H34Z",
    label: [34, 92, 132, 80, 5],
  },
  card: {
    body: "M42 30Q42 22 50 22H150Q158 22 158 30V200H42Z",
    detail: "M52 176H60V200H52ZM66 176H74V200H66ZM80 176H88V200H80ZM94 176H102V200H94ZM108 176H116V200H108ZM122 176H130V200H122ZM136 176H144V200H136Z",
    accent: "M42 150H158V166H42Z",
    label: [52, 32, 96, 110, 3],
  },
  case: {
    body: "M14 30H186V200H14Z",
    detail: "M22 30H25V200H22ZM30 30H33V200H30Z",
    accent: "M14 30H36V46H14Z",
    label: [40, 36, 140, 158, 1],
  },
  floppy: {
    body: "M20 40H168L184 56V200H20Z",
    detail: "M58 40H142V84H58Z",
    accent: "M112 46H130V78H112Z",
    label: [38, 98, 128, 94, 3],
  },
  marquee: {
    body: "M10 34H190V126L178 138V160L194 200H6L22 160V138L10 126Z",
    detail: "M22 138H178V160H22Z",
    accent: "M10 34H190V42H10ZM10 118H190V126H10Z",
    label: [18, 44, 164, 72, 1],
  },
  screen: {
    body: "M12 40Q12 32 20 32H180Q188 32 188 40V164Q188 172 180 172H120V188H148V200H52V188H80V172H20Q12 172 12 164Z",
    accent: "M22 162H42V166H22Z",
    label: [22, 42, 156, 114, 4],
  },
};

const pct = (n: number) => `${n / 2}%`;

export function GameMedia({
  systemId,
  title,
  children,
  className = "",
}: {
  systemId: string | null | undefined;
  title: string;
  /** the cover picture; without it the title is printed on the label */
  children?: React.ReactNode;
  className?: string;
}) {
  const { form, shell, accent } = liveryOf(systemId);
  const shape = SHAPES[form];
  const [x, y, w, h, r] = shape.label;
  const dark = inkOn(shell) === "#ffffff";
  return (
    <span className={`rk8-media ${className}`}>
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <path d={shape.body} fill={shell} stroke={dark ? "#ffffff" : "#000000"} strokeOpacity={dark ? 0.28 : 0.18} strokeWidth="2" strokeLinejoin="round" />
        <path d={shape.body} fill="url(#rk8-sheen)" />
        {shape.detail && <path d={shape.detail} fill="#000" fillOpacity={dark ? 0.45 : 0.2} />}
        {form === "marquee" && (
          <g>
            <path d="M52 156V146" stroke="#d9dbe8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="52" cy="142" r="7" fill={accent} />
            {[96, 114, 132].map((cx, i) => (
              <circle key={cx} cx={cx} cy={i === 1 ? 147 : 150} r="6" fill={i === 1 ? "#ffffff" : accent} />
            ))}
          </g>
        )}
        {shape.accent && <path d={shape.accent} fill={accent} />}
      </svg>
      <span
        className="absolute overflow-hidden"
        style={{
          left: pct(x), top: pct(y), width: pct(w), height: pct(h), borderRadius: r,
          background: accent, color: inkOn(accent),
        }}
      >
        {children ?? (
          <span className="flex h-full w-full items-center justify-center p-[7%] text-center">
            <span
              className="line-clamp-4 break-words font-extrabold leading-[1.05]"
              style={{ fontStretch: "75%", fontSize: "clamp(0.875rem, 1.25vw, 1.05rem)" }}
            >
              {title}
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
