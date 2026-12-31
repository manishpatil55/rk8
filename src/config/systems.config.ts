/**
 * RK8 SYSTEM MATRIX — single source of truth.
 *
 * This file drives: mega-menu nav, library filters, upload validation,
 * system badges, file-type detection, BIOS manager, and engine routing.
 * Adding a future system = one entry here. Nothing else knows core names.
 *
 * Engines:  ejs    = EmulatorJS (libretro WASM) — the workhorse
 *           ruffle = Ruffle (WASM Flash Player)
 *           jsdos  = js-dos (DOSBox WASM)
 */

export type EngineId = "ejs" | "ruffle" | "jsdos";

export type ManufacturerId =
  | "nintendo"
  | "sega"
  | "nec"
  | "atari"
  | "playstation"
  | "arcade"
  | "handheld"
  | "computers"
  | "dos"
  | "flash";

export interface ManufacturerDef {
  id: ManufacturerId;
  /** heading in lists and filters */
  label: string;
  /** css color token suffix for the (tiny, desaturated) chip */
  chip: string;
  order: number;
}

export interface BiosFileDef {
  /** filename the core expects, e.g. "scph5501.bin" */
  fileName: string;
  label: string;
  /** known-good SHA-1 hashes (lowercase hex, from libretro's System.dat); a
   *  dropped file that matches is filed here whatever it was called.
   *  Empty = no reference hash exists, so anything is accepted. */
  sha1: string[];
}

/** does the machine boot without a user-supplied BIOS?
 *  all = every file listed, any = one of them is enough, none = optional */
export type BiosNeed = "all" | "any" | "none";

export interface SystemDef {
  /** stable id + url segment: /play/[system]/[slug] */
  id: string;
  name: string;
  /** HUD badge text: SYS // SNES */
  shortName: string;
  manufacturer: ManufacturerId;
  engine: EngineId;
  /** libretro core (ejs only) */
  core?: string;
  /** tried automatically if the primary core fails to boot */
  fallbackCore?: string;
  /** accepted file extensions, lowercase, with dot. Taken from the list each
   *  core publishes, so everything here is something the core really opens. */
  extensions: string[];
  /** user-supplied via /bios manager, IndexedDB only — never server-side */
  bios?: { need: BiosNeed; files: BiosFileDef[]; note: string };
  /** games come on discs/disks: groups multi-file and multi-disc sets */
  media?: "disc" | "disk";
  /** honest per-system flags, surfaced in UI */
  experimental?: boolean;
  /** "heavy — desktop recommended" */
  heavy?: boolean;
  /** arcade zips are romset-version sensitive; changes detection + upload copy */
  romsetSensitive?: boolean;
  yearIntro: number;
  /** ordering inside the manufacturer dropdown */
  order: number;
}

/* ── manufacturers — mega-menu top level, in nav order ──────────────────── */

export const MANUFACTURERS: readonly ManufacturerDef[] = [
  { id: "nintendo", label: "Nintendo", chip: "mfr-nintendo", order: 1 },
  { id: "sega", label: "Sega", chip: "mfr-sega", order: 2 },
  { id: "nec", label: "NEC", chip: "mfr-nec", order: 3 },
  { id: "atari", label: "Atari", chip: "mfr-atari", order: 4 },
  { id: "playstation", label: "PlayStation", chip: "mfr-playstation", order: 5 },
  { id: "arcade", label: "Arcade", chip: "mfr-arcade", order: 6 },
  { id: "computers", label: "Computers", chip: "mfr-computers", order: 7 },
  { id: "handheld", label: "Handhelds and more", chip: "mfr-snk", order: 8 },
  { id: "dos", label: "DOS", chip: "mfr-dos", order: 9 },
  { id: "flash", label: "Flash", chip: "mfr-flash", order: 10 },
] as const;

/* ── the matrix ─────────────────────────────────────────────────────────── */

export const SYSTEMS: readonly SystemDef[] = [
  /* ── NINTENDO ── */
  {
    id: "nes",
    name: "NES / Famicom",
    shortName: "NES",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "fceumm",
    extensions: [".nes", ".unf", ".unif"],
    yearIntro: 1983,
    order: 1,
  },
  {
    id: "fds",
    name: "Famicom Disk System",
    shortName: "FDS",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "fceumm",
    extensions: [".fds"],
    media: "disk",
    bios: {
      need: "all",
      files: [
        {
          fileName: "disksys.rom",
          label: "Famicom Disk System BIOS",
          sha1: ["57fe1bdee955bb48d357e463ccbf129496930b62"],
        },
      ],
      note: "Disk games cannot start without the disk system BIOS.",
    },
    yearIntro: 1986,
    order: 2,
  },
  {
    id: "snes",
    name: "SNES / Super Famicom",
    shortName: "SNES",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "snes9x",
    extensions: [".sfc", ".smc", ".swc", ".fig", ".bs"],
    yearIntro: 1990,
    order: 3,
  },
  {
    id: "gb",
    name: "Game Boy",
    shortName: "GB",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "gambatte",
    extensions: [".gb", ".dmg"],
    yearIntro: 1989,
    order: 4,
  },
  {
    id: "gbc",
    name: "Game Boy Color",
    shortName: "GBC",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "gambatte",
    extensions: [".gbc"],
    yearIntro: 1998,
    order: 5,
  },
  {
    id: "gba",
    name: "Game Boy Advance",
    shortName: "GBA",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "mgba",
    extensions: [".gba"],
    bios: {
      need: "none",
      files: [
        {
          fileName: "gba_bios.bin",
          label: "Game Boy Advance BIOS",
          sha1: ["300c20df6731a33952ded8c436f7f186d25d3492"],
        },
      ],
      note: "Not needed. Adds the real start-up behaviour a few games rely on.",
    },
    yearIntro: 2001,
    order: 6,
  },
  {
    id: "vb",
    name: "Virtual Boy",
    shortName: "VB",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "beetle_vb",
    extensions: [".vb", ".vboy"],
    yearIntro: 1995,
    order: 7,
  },
  {
    id: "n64",
    name: "Nintendo 64",
    shortName: "N64",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "mupen64plus_next",
    fallbackCore: "parallel_n64",
    extensions: [".z64", ".n64", ".v64"],
    heavy: true,
    yearIntro: 1996,
    order: 8,
  },
  {
    id: "nds",
    name: "Nintendo DS",
    shortName: "NDS",
    manufacturer: "nintendo",
    engine: "ejs",
    core: "melonds",
    fallbackCore: "desmume2015",
    extensions: [".nds"],
    bios: {
      need: "none",
      files: [
        {
          fileName: "bios7.bin",
          label: "DS ARM7 BIOS",
          sha1: ["24f67bdea115a2c847c8813a262502ee1607b7df"],
        },
        {
          fileName: "bios9.bin",
          label: "DS ARM9 BIOS",
          sha1: ["bfaac75f101c135e32e2aaf541de6b1be4c8c62d"],
        },
        {
          fileName: "firmware.bin",
          label: "DS firmware",
          sha1: ["cfe072921ee3fb93f688743f8beef89043c3e9ad"],
        },
      ],
      note: "Most games run without these. Add all three for the best match with a real DS.",
    },
    heavy: true,
    yearIntro: 2004,
    order: 9,
  },

  /* ── SEGA ── */
  {
    id: "sg1000",
    name: "SG-1000",
    shortName: "SG-1000",
    manufacturer: "sega",
    engine: "ejs",
    core: "genesis_plus_gx",
    extensions: [".sg"],
    yearIntro: 1983,
    order: 1,
  },
  {
    id: "sms",
    name: "Master System",
    shortName: "SMS",
    manufacturer: "sega",
    engine: "ejs",
    core: "genesis_plus_gx",
    extensions: [".sms"],
    yearIntro: 1985,
    order: 2,
  },
  {
    id: "gamegear",
    name: "Game Gear",
    shortName: "GG",
    manufacturer: "sega",
    engine: "ejs",
    core: "genesis_plus_gx",
    extensions: [".gg"],
    yearIntro: 1990,
    order: 3,
  },
  {
    id: "genesis",
    name: "Genesis / Mega Drive",
    shortName: "GEN",
    manufacturer: "sega",
    engine: "ejs",
    core: "genesis_plus_gx",
    extensions: [".md", ".gen", ".smd", ".68k", ".sgd", ".bin"],
    yearIntro: 1988,
    order: 4,
  },
  {
    id: "sega32x",
    name: "Sega 32X",
    shortName: "32X",
    manufacturer: "sega",
    engine: "ejs",
    core: "picodrive",
    extensions: [".32x", ".bin"],
    yearIntro: 1994,
    order: 5,
  },
  {
    id: "segacd",
    name: "Sega CD / Mega CD",
    shortName: "SEGA-CD",
    manufacturer: "sega",
    engine: "ejs",
    core: "genesis_plus_gx",
    extensions: [".cue", ".iso", ".bin", ".chd", ".m3u"],
    media: "disc",
    bios: {
      need: "any",
      files: [
        {
          fileName: "bios_CD_U.bin",
          label: "Sega CD BIOS (US)",
          sha1: ["f4f315adcef9b8feb0364c21ab7f0eaf5457f3ed"],
        },
        {
          fileName: "bios_CD_E.bin",
          label: "Mega CD BIOS (Europe)",
          sha1: ["f891e0ea651e2232af0c5c4cb46a0cae2ee8f356"],
        },
        {
          fileName: "bios_CD_J.bin",
          label: "Mega CD BIOS (Japan)",
          sha1: ["4846f448160059a7da0215a5df12ca160f26dd69"],
        },
      ],
      note: "One is enough, but it has to match your game's region.",
    },
    yearIntro: 1991,
    order: 6,
  },
  {
    id: "saturn",
    name: "Saturn",
    shortName: "SATURN",
    manufacturer: "sega",
    engine: "ejs",
    core: "yabause",
    extensions: [".cue", ".iso", ".ccd", ".mds", ".bin", ".chd", ".m3u"],
    media: "disc",
    bios: {
      need: "none",
      files: [
        {
          fileName: "saturn_bios.bin",
          label: "Saturn BIOS",
          sha1: ["2b8cb4f87580683eb4d760e4ed210813d667f0a2", "df94c5b4d47eb3cc404d88b33a8fda237eaf4720", "faa8ea183a6d7bbe5d4e03bb1332519800d3fbc3", "8a22710e09ce75f39625894366cafe503ed1942d", "49d8493008fa715ca0c94d99817a5439d6f2c796", "4154e11959f3d5639b11d7902b3a393a99fb5776"],
        },
      ],
      note: "Not needed for many games. Real BIOS improves compatibility.",
    },
    experimental: true,
    heavy: true,
    yearIntro: 1994,
    order: 7,
  },

  /* ── NEC ── */
  {
    id: "pce",
    name: "TurboGrafx-16 / PC Engine",
    shortName: "PCE",
    manufacturer: "nec",
    engine: "ejs",
    core: "mednafen_pce",
    extensions: [".pce"],
    yearIntro: 1987,
    order: 1,
  },
  {
    id: "pcecd",
    name: "TurboGrafx-CD / PC Engine CD",
    shortName: "PCE-CD",
    manufacturer: "nec",
    engine: "ejs",
    core: "mednafen_pce",
    extensions: [".cue", ".ccd", ".iso", ".img", ".chd"],
    media: "disc",
    bios: {
      need: "all",
      files: [
        {
          fileName: "syscard3.pce",
          label: "Super System Card 3.0",
          sha1: ["79f5ff55dd10187c7fd7b8daab0b3ffbd1f56a2c", "d02611d99921986147c753df14c7349b31d71950"],
        },
      ],
      note: "CD games start from the System Card.",
    },
    yearIntro: 1988,
    order: 2,
  },
  {
    id: "pcfx",
    name: "PC-FX",
    shortName: "PC-FX",
    manufacturer: "nec",
    engine: "ejs",
    core: "mednafen_pcfx",
    extensions: [".cue", ".ccd", ".toc", ".chd"],
    media: "disc",
    bios: {
      need: "all",
      files: [
        {
          fileName: "pcfx.rom",
          label: "PC-FX BIOS",
          sha1: ["1a77fd83e337f906aecab27a1604db064cf10074", "8b662f7548078be52a871565e19511ccca28c5c8"],
        },
      ],
      note: "PC-FX games cannot start without the console BIOS.",
    },
    yearIntro: 1994,
    order: 3,
  },

  /* ── ATARI ── */
  {
    id: "atari2600",
    name: "Atari 2600",
    shortName: "2600",
    manufacturer: "atari",
    engine: "ejs",
    core: "stella2014",
    extensions: [".a26", ".bin"],
    yearIntro: 1977,
    order: 1,
  },
  {
    id: "atari5200",
    name: "Atari 5200",
    shortName: "5200",
    manufacturer: "atari",
    engine: "ejs",
    core: "a5200",
    extensions: [".a52", ".bin"],
    bios: {
      need: "none",
      files: [
        {
          fileName: "5200.rom",
          label: "Atari 5200 BIOS",
          sha1: ["6ad7a1e8c9fad486fbec9498cb48bf5bc3adc530"],
        },
      ],
      note: "Not needed: a free replacement is built in.",
    },
    yearIntro: 1982,
    order: 2,
  },
  {
    id: "atari7800",
    name: "Atari 7800",
    shortName: "7800",
    manufacturer: "atari",
    engine: "ejs",
    core: "prosystem",
    extensions: [".a78"],
    yearIntro: 1986,
    order: 3,
  },
  {
    id: "lynx",
    name: "Atari Lynx",
    shortName: "LYNX",
    manufacturer: "atari",
    engine: "ejs",
    core: "handy",
    extensions: [".lnx"],
    bios: {
      need: "none",
      files: [
        {
          fileName: "lynxboot.img",
          label: "Lynx boot ROM",
          sha1: ["e4ed47fae31693e016b081c6bda48da5b70d7ccb"],
        },
      ],
      note: "Not needed for most games.",
    },
    yearIntro: 1989,
    order: 4,
  },
  {
    id: "jaguar",
    name: "Atari Jaguar",
    shortName: "JAGUAR",
    manufacturer: "atari",
    engine: "ejs",
    core: "virtualjaguar",
    extensions: [".j64", ".jag", ".rom", ".abs", ".cof"],
    experimental: true,
    heavy: true,
    yearIntro: 1993,
    order: 5,
  },

  /* ── PLAYSTATION ── */
  {
    id: "psx",
    name: "PlayStation 1",
    shortName: "PS1",
    manufacturer: "playstation",
    engine: "ejs",
    core: "pcsx_rearmed",
    extensions: [".cue", ".bin", ".img", ".mdf", ".pbp", ".toc", ".cbn", ".ccd", ".m3u", ".chd"],
    media: "disc",
    bios: {
      need: "none",
      files: [
        {
          fileName: "scph5501.bin",
          label: "PlayStation BIOS (US)",
          sha1: ["0555c6fae8906f3f09baf5988f00e55f88e9f30b", "10155d8d6e6e832d6ea66db9bc098321fb5e8ebf", "14df4f6c1e367ce097c11deae21566b4fe5647a9", "dcffe16bd90a723499ad46c641424981338d8378"],
        },
        {
          fileName: "scph5500.bin",
          label: "PlayStation BIOS (Japan)",
          sha1: ["b05def971d8ec59f346f2d9ac21fb742e3eb6917", "343883a7b555646da8cee54aadd2795b6e7dd070", "b06f4a861f74270be819aa2a07db8d0563a7cc4e", "e38466a4ba8005fba7e9e3c7b9efeba7205bee3f", "e340db2696274dda5fdc25e434a914db71e8b02b", "339a48f4fcf63e10b5b867b8c93cfd40945faf6c"],
        },
        {
          fileName: "scph5502.bin",
          label: "PlayStation BIOS (Europe)",
          sha1: ["f6bc2d1f5eb6593de7d089c425ac681d6fffd3f0", "20b98f3d80f11cbf5a7bfd0779b0e63760ecc62c", "8d5de56a79954f29e9006929ba3fed9b6a418c1d", "beb0ac693c0dc26daf5665b3314db81480fa5c7c", "dbc7339e5d85827c095764fc077b41f78fd2ecae"],
        },
        {
          fileName: "PSXONPSP660.bin",
          label: "PlayStation BIOS (from PSP)",
          sha1: ["96880d1ca92a016ff054be5159bb06fe03cb4e14"],
        },
      ],
      note: "Not needed: a free replacement is built in. A real BIOS fixes games that misbehave.",
    },
    yearIntro: 1994,
    order: 1,
  },
  {
    id: "psp",
    name: "PSP",
    shortName: "PSP",
    manufacturer: "playstation",
    engine: "ejs",
    core: "ppsspp",
    extensions: [".iso", ".cso", ".pbp", ".prx", ".elf"],
    media: "disc",
    heavy: true,
    yearIntro: 2004,
    order: 2,
  },

  /* ── ARCADE ── */
  {
    id: "arcade-fbneo",
    name: "Arcade (FBNeo)",
    shortName: "FBNEO",
    manufacturer: "arcade",
    engine: "ejs",
    core: "fbneo",
    extensions: [".zip", ".7z"],
    romsetSensitive: true,
    yearIntro: 1978,
    order: 1,
  },
  {
    id: "arcade-mame",
    name: "Arcade (MAME 2003+)",
    shortName: "MAME",
    manufacturer: "arcade",
    engine: "ejs",
    core: "mame2003_plus",
    extensions: [".zip"],
    romsetSensitive: true,
    yearIntro: 1978,
    order: 2,
  },
  {
    id: "neogeo",
    name: "Neo Geo AES / MVS",
    shortName: "NEOGEO",
    manufacturer: "arcade",
    engine: "ejs",
    core: "fbneo",
    extensions: [".zip", ".7z"],
    romsetSensitive: true,
    bios: {
      need: "all",
      files: [
        {
          fileName: "neogeo.zip",
          label: "Neo Geo BIOS set (neogeo.zip)",
          sha1: [],
        },
      ],
      note: "Neo Geo sets always need neogeo.zip next to them.",
    },
    yearIntro: 1990,
    order: 3,
  },
  {
    id: "cps1",
    name: "CPS-1",
    shortName: "CPS-1",
    manufacturer: "arcade",
    engine: "ejs",
    core: "fbalpha2012_cps1",
    extensions: [".zip"],
    romsetSensitive: true,
    yearIntro: 1988,
    order: 4,
  },
  {
    id: "cps2",
    name: "CPS-2",
    shortName: "CPS-2",
    manufacturer: "arcade",
    engine: "ejs",
    core: "fbalpha2012_cps2",
    extensions: [".zip"],
    romsetSensitive: true,
    yearIntro: 1993,
    order: 5,
  },

  /* ── HANDHELD / OTHER ── */
  {
    id: "ngp",
    name: "Neo Geo Pocket / Color",
    shortName: "NGP",
    manufacturer: "handheld",
    engine: "ejs",
    core: "mednafen_ngp",
    extensions: [".ngp", ".ngc"],
    yearIntro: 1998,
    order: 1,
  },
  {
    id: "wonderswan",
    name: "WonderSwan / Color",
    shortName: "WS",
    manufacturer: "handheld",
    engine: "ejs",
    core: "mednafen_wswan",
    extensions: [".ws", ".wsc", ".pc2"],
    yearIntro: 1999,
    order: 2,
  },
  {
    id: "colecovision",
    name: "ColecoVision",
    shortName: "COLECO",
    manufacturer: "handheld",
    engine: "ejs",
    core: "gearcoleco",
    extensions: [".col", ".cv", ".rom", ".bin"],
    bios: {
      need: "all",
      files: [
        {
          fileName: "colecovision.rom",
          label: "ColecoVision BIOS",
          sha1: ["45bedc4cbdeac66c7df59e9e599195c778d86a92"],
        },
      ],
      note: "ColecoVision games cannot start without the console BIOS.",
    },
    yearIntro: 1982,
    order: 3,
  },

  /* ── COMPUTERS ── */
  {
    id: "c64",
    name: "Commodore 64",
    shortName: "C64",
    manufacturer: "computers",
    engine: "ejs",
    core: "vice_x64",
    extensions: [".d64", ".d71", ".d81", ".g64", ".nib", ".t64", ".tap", ".crt", ".prg", ".p00", ".m3u"],
    media: "disk",
    yearIntro: 1982,
    order: 1,
  },
  {
    id: "amiga",
    name: "Amiga",
    shortName: "AMIGA",
    manufacturer: "computers",
    engine: "ejs",
    core: "puae",
    extensions: [".adf", ".adz", ".dms", ".ipf", ".fdi", ".hdf", ".hdz", ".lha", ".uae", ".m3u"],
    media: "disk",
    bios: {
      need: "none",
      files: [
        {
          fileName: "kick34005.A500",
          label: "Kickstart 1.3 (A500)",
          sha1: ["891e9a547772fe0c6c19b610baf8bc4ea7fcb785"],
        },
        {
          fileName: "kick37175.A500",
          label: "Kickstart 2.04 (A500+)",
          sha1: ["c5839f5cb98a7a8947065c3ed2f14f5f42e334a1"],
        },
        {
          fileName: "kick40063.A600",
          label: "Kickstart 3.1 (A600)",
          sha1: ["3b7f1493b27e212830f989f26ca76c02049f09ca"],
        },
        {
          fileName: "kick40068.A1200",
          label: "Kickstart 3.1 (A1200)",
          sha1: ["e21545723fe8374e91342617604f1b3d703094f1"],
        },
      ],
      note: "Many games start with the free built-in replacement. Kickstart 1.3 is the one to add first.",
    },
    yearIntro: 1985,
    order: 2,
  },
  {
    id: "3do",
    name: "3DO",
    shortName: "3DO",
    manufacturer: "computers",
    engine: "ejs",
    core: "opera",
    extensions: [".iso", ".cue", ".bin", ".chd"],
    media: "disc",
    bios: {
      need: "any",
      files: [
        {
          fileName: "panafz1.bin",
          label: "3DO BIOS (Panasonic FZ-1)",
          sha1: ["34bf189111295f74d7b7dfc1f304d98b8d36325a"],
        },
        {
          fileName: "panafz10.bin",
          label: "3DO BIOS (Panasonic FZ-10)",
          sha1: ["3c912300775d1ad730dc35757e279c274c0acaad"],
        },
        {
          fileName: "goldstar.bin",
          label: "3DO BIOS (GoldStar)",
          sha1: ["c4a2e5336f77fb5f743de1eea2cda43675ee2de7"],
        },
        {
          fileName: "sanyotry.bin",
          label: "3DO BIOS (Sanyo TRY)",
          sha1: ["b01c53da256dde43ffec4ad3fc3adfa8d635e943"],
        },
      ],
      note: "3DO games cannot start without a console BIOS. Any one of these will do.",
    },
    heavy: true,
    yearIntro: 1993,
    order: 3,
  },
  {
    id: "doom",
    name: "DOOM Engine",
    shortName: "DOOM",
    manufacturer: "computers",
    engine: "ejs",
    core: "prboom",
    extensions: [".wad"],
    yearIntro: 1993,
    order: 4,
  },

  {
    id: "c128",
    name: "Commodore 128",
    shortName: "C128",
    manufacturer: "computers",
    engine: "ejs",
    core: "vice_x128",
    extensions: [".d64", ".d71", ".d81", ".g64", ".prg", ".crt", ".m3u"],
    media: "disk",
    yearIntro: 1985,
    order: 5,
  },
  {
    id: "vic20",
    name: "Commodore VIC-20",
    shortName: "VIC-20",
    manufacturer: "computers",
    engine: "ejs",
    core: "vice_xvic",
    extensions: [".prg", ".d64", ".tap", ".20", ".40", ".60", ".a0", ".b0"],
    yearIntro: 1980,
    order: 6,
  },
  {
    id: "plus4",
    name: "Commodore Plus/4 and C16",
    shortName: "PLUS/4",
    manufacturer: "computers",
    engine: "ejs",
    core: "vice_xplus4",
    extensions: [".prg", ".d64", ".tap"],
    yearIntro: 1984,
    order: 7,
  },
  {
    id: "pet",
    name: "Commodore PET",
    shortName: "PET",
    manufacturer: "computers",
    engine: "ejs",
    core: "vice_xpet",
    extensions: [".prg", ".d64", ".tap"],
    yearIntro: 1977,
    order: 8,
  },

  /* ── DOS — Engine C: js-dos ── */
  {
    id: "dos",
    name: "MS-DOS",
    shortName: "DOS",
    manufacturer: "dos",
    engine: "jsdos",
    extensions: [".jsdos", ".zip", ".exe", ".com"],
    yearIntro: 1981,
    order: 1,
  },

  /* ── FLASH — Engine B: Ruffle ── */
  {
    id: "flash",
    name: "Flash",
    shortName: "FLASH",
    manufacturer: "flash",
    engine: "ruffle",
    extensions: [".swf"],
    yearIntro: 1996,
    order: 1,
  },
] as const;

/* ── lookups — everything downstream goes through these ─────────────────── */

const byId = new Map(SYSTEMS.map((s) => [s.id, s]));

export function getSystem(id: string): SystemDef | undefined {
  return byId.get(id);
}

export function systemsFor(manufacturer: ManufacturerId): SystemDef[] {
  return SYSTEMS.filter((s) => s.manufacturer === manufacturer).sort(
    (a, b) => a.order - b.order,
  );
}

export function getManufacturer(id: ManufacturerId): ManufacturerDef {
  const m = MANUFACTURERS.find((m) => m.id === id);
  if (!m) throw new Error(`unknown manufacturer: ${id}`);
  return m;
}

/** all extensions → candidate systems, for upload/local-play detection */
export function systemsForExtension(ext: string): SystemDef[] {
  const e = ext.toLowerCase();
  return SYSTEMS.filter((s) => s.extensions.includes(e));
}

/** every system with BIOS files to manage, the ones that need them first */
export function systemsWithBios(): SystemDef[] {
  return SYSTEMS.filter((s) => s.bios !== undefined).sort(
    (a, b) => Number(a.bios!.need === "none") - Number(b.bios!.need === "none"),
  );
}

/** will not boot until the player adds a BIOS file */
export function requiresBios(s: SystemDef): boolean {
  return s.bios !== undefined && s.bios.need !== "none";
}

/** BIOS files still missing before `s` can boot, given what is in the vault */
export function missingBios(s: SystemDef, present: ReadonlySet<string>): string[] {
  if (!s.bios || s.bios.need === "none") return [];
  const names = s.bios.files.map((f) => f.fileName);
  const missing = names.filter((n) => !present.has(n));
  if (s.bios.need === "any") return missing.length === names.length ? names : [];
  return missing;
}

/** SHA-1 → where a known BIOS file belongs */
export const BIOS_BY_SHA1: ReadonlyMap<string, { system: SystemDef; file: BiosFileDef }> =
  new Map(
    SYSTEMS.flatMap((system) =>
      (system.bios?.files ?? []).flatMap((file) =>
        file.sha1.map((h) => [h, { system, file }] as const),
      ),
    ),
  );

export const SYSTEM_COUNT = SYSTEMS.length;
