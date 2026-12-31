/**
 * What each machine's games look like in your hand: the kind of object, the
 * colour of its plastic, and one accent. Shapes are generic, no logos.
 */

export type MediaForm =
  | "tall" // front-loading cartridge
  | "wide" // top-loading cartridge
  | "arch" // rounded top
  | "pocket" // handheld cartridge
  | "low" // flat handheld cartridge
  | "card" // thin card
  | "case" // disc in its case
  | "floppy"
  | "marquee" // arcade cabinet, from the lit sign down to the buttons
  | "screen"; // no object at all: it lived on a computer

export interface Livery {
  form: MediaForm;
  /** the plastic */
  shell: string;
  /** stripe, switch, sign */
  accent: string;
}

const L = (form: MediaForm, shell: string, accent: string): Livery => ({ form, shell, accent });

const LIVERIES: Record<string, Livery> = {
  nes: L("tall", "#9b9da6", "#e0393e"),
  fds: L("floppy", "#f0c419", "#b3262b"),
  snes: L("wide", "#c4c3d0", "#6a5cc0"),
  gb: L("pocket", "#b9bac2", "#a32a60"),
  gbc: L("pocket", "#8d5bd1", "#ffd426"),
  gba: L("low", "#5b62c9", "#c9ccf2"),
  vb: L("low", "#2a2a31", "#f0333b"),
  n64: L("arch", "#7f838d", "#35a853"),
  nds: L("card", "#dfe2ec", "#4a82dc"),
  sg1000: L("wide", "#34363f", "#ef6a4c"),
  sms: L("wide", "#2f3038", "#e0393e"),
  gamegear: L("pocket", "#33363f", "#45a3e6"),
  genesis: L("arch", "#25262d", "#e0393e"),
  sega32x: L("arch", "#25262d", "#f0a22e"),
  segacd: L("case", "#24356f", "#8fb5ff"),
  saturn: L("case", "#434756", "#f08a2e"),
  pce: L("card", "#f1efe9", "#f07b26"),
  pcecd: L("case", "#e4e1d8", "#f07b26"),
  pcfx: L("case", "#d3cfc4", "#5c50b8"),
  atari2600: L("tall", "#2d2a2a", "#e58b2a"),
  atari5200: L("tall", "#3b3d45", "#59b0e8"),
  atari7800: L("tall", "#4a4b52", "#d94c4c"),
  lynx: L("card", "#4b4f58", "#f2a02c"),
  jaguar: L("arch", "#2b2b30", "#e0393e"),
  psx: L("case", "#a9acb6", "#4b67c9"),
  psp: L("case", "#33353d", "#b9c0d4"),
  "arcade-fbneo": L("marquee", "#b8322f", "#ffd426"),
  "arcade-mame": L("marquee", "#2b7d8f", "#ffd426"),
  neogeo: L("marquee", "#c02a2a", "#f3e3b2"),
  cps1: L("marquee", "#2f56c4", "#ffb52e"),
  cps2: L("marquee", "#1f8a66", "#ffd426"),
  ngp: L("pocket", "#5b7f9c", "#ffce3a"),
  wonderswan: L("pocket", "#7fc4c0", "#f2654a"),
  colecovision: L("tall", "#33343b", "#e8b92c"),
  c64: L("floppy", "#8b7d66", "#7ab8e6"),
  c128: L("floppy", "#cfc7b4", "#d05a3a"),
  vic20: L("floppy", "#efe7d2", "#d05a3a"),
  plus4: L("floppy", "#4b4d55", "#7ab8e6"),
  pet: L("floppy", "#e3dcc6", "#3fa36b"),
  amiga: L("floppy", "#e9e6dd", "#e0393e"),
  "3do": L("case", "#54565f", "#e6b93a"),
  doom: L("floppy", "#7c2b20", "#e8a23a"),
  dos: L("floppy", "#d8d2bf", "#3a6fd0"),
  flash: L("screen", "#e8622c", "#ffd426"),
};

const UNKNOWN: Livery = L("screen", "#5a66d8", "#c3caff");

export const liveryOf = (systemId: string | null | undefined): Livery =>
  (systemId && LIVERIES[systemId]) || UNKNOWN;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Lettering that can be read on this plastic, at 4.5 to 1 or better. On the
 *  colours in the middle neither white nor the usual ink gets there, black does. */
export function inkOn(hex: string): string {
  const l = luminance(hex);
  return l > 0.22 ? "#10143f" : l > 0.18 ? "#000000" : "#ffffff";
}

/** the machine's colours as CSS variables, for anything drawn in them */
export function liveryVars(systemId: string | null | undefined): React.CSSProperties {
  const { shell, accent } = liveryOf(systemId);
  return {
    "--shell": shell, "--shell-ink": inkOn(shell), "--accent": accent, "--accent-ink": inkOn(accent),
  } as React.CSSProperties;
}
