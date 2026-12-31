const PATHS = {
  cartridge: "M4 3h16v18H4zM8 7h8v7H8zM9 17h2v4M13 17h2v4",
  gift: "M4 11h16v10H4zM2.5 7h19v4h-19zM12 7v14M12 7S10.500 2.500 8 3.500 8.500 7 12 7zM12 7s1.500-4.500 4-3.500S15.500 7 12 7z",
  pad: "M7 7h10a5 5 0 0 1 5 5.500c0 3-1 5.500-3 5.500-1.700 0-2.300-2.500-4-2.500H9c-1.700 0-2.300 2.500-4 2.500-2 0-3-2.500-3-5.500A5 5 0 0 1 7 7zM7 10v4M5 12h4M16 11h.01M18 13h.01",
  chip: "M6 6h12v12H6zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4",
  search: "M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500 21 21",
  plus: "M12 5v14M5 12h14",
  user: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-4 3.500-6 8-6s8 2 8 6",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M5 5l14 14M19 5 5 19",
  back: "M15 5l-7 7 7 7",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  save: "M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-7h8v7",
  load: "M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500",
  fast: "M4 5l8 7-8 7zM12 5l8 7-8 7z",
  rewind: "M20 5l-8 7 8 7zM12 5l-8 7 8 7z",
  sound: "M4 9h4l5-4v14l-5-4H4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11",
  mute: "M4 9h4l5-4v14l-5-4H4zM16.500 9.500l5 5M21.500 9.500l-5 5",
  moon: "M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z",
  sun: "M12 7.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM12 2v1.500M12 20.500V22M2 12h1.500M20.500 12H22M4.900 4.900l1.100 1.100M18 18l1.100 1.100M4.900 19.100 6 18M18 6l1.100-1.100",
  play: "M7 4.500v15l12-7.500z",
  sliders: "M4 7h9M18 7h2M4 17h2M11 17h9M15.500 4.500v5M8.500 14.500v5",
  screen: "M3 4h18v13H3zM9 21h6",
  folder: "M3 6h6l2 2.500h10V19H3z",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  camera: "M3 7h4l2-3h6l2 3h4v13H3zM12 9.500a3.800 3.800 0 1 1 0 7.600 3.800 3.800 0 0 1 0-7.600z",
  keyboard: "M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, solid, className }: { name: IconName; size?: number; solid?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} aria-hidden className={className}
      fill={solid ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth={name === "dots" ? 3.6 : name === "pad" || name === "keyboard" ? 2.4 : 2}
      strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
