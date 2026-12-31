import type { Metadata, Viewport } from "next";
import { Archivo, Dela_Gothic_One, DotGothic16 } from "next/font/google";
import localFont from "next/font/local";
import { Chrome } from "@/components/chrome/Chrome";
import { IntakeProvider } from "@/components/shelf/IntakeProvider";
import { SYSTEM_COUNT } from "@/config/systems.config";
import { THEME_SCRIPT } from "@/lib/client/theme";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const dela = Dela_Gothic_One({ subsets: ["latin"], weight: "400", variable: "--font-dela", display: "swap" });
const dot = DotGothic16({ subsets: ["latin"], weight: "400", variable: "--font-dot", display: "swap" });

/* Archivo has no slashed zero, so this is its 0 with a slash drawn in, and nothing else */
const zero = localFont({
  src: [
    { path: "./fonts/zero-400.woff2", weight: "400" },
    { path: "./fonts/zero-500.woff2", weight: "500" },
    { path: "./fonts/zero-600.woff2", weight: "600" },
    { path: "./fonts/zero-700.woff2", weight: "700" },
  ],
  variable: "--font-zero",
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+30" }],
});

const description = `Play the old games you have, in your browser. ${SYSTEM_COUNT} machines from NES to PlayStation and arcade. Your files never leave your device.`;

export const metadata: Metadata = {
  // only the site itself: the folder it may live in is part of each address already
  metadataBase: new URL(new URL(process.env.APP_URL ?? "http://localhost:3000").origin),
  title: { default: "RK8, the universal arcade", template: "%s, RK8" },
  description,
  openGraph: { title: "RK8, the universal arcade", description, siteName: "RK8", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#161f8c",
  // the touch controls reach into the corners of phones with rounded screens
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${archivo.variable} ${dela.variable} ${dot.variable} ${zero.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <Sheen />
        <IntakeProvider>
          <Chrome>{children}</Chrome>
        </IntakeProvider>
      </body>
    </html>
  );
}

/** soft light on moulded plastic, shared by every cartridge on the page */
const Sheen = () => (
  <svg width="0" height="0" className="absolute" aria-hidden>
    <linearGradient id="rk8-sheen" x1="0.35" y1="0" x2="0.65" y2="1">
      <stop offset="0" stopColor="#fff" stopOpacity="0.26" />
      <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
      <stop offset="1" stopColor="#000" stopOpacity="0.2" />
    </linearGradient>
  </svg>
);
