/**
 * Look of the generated sites: one layout per template group, each with two palettes
 * (PRODUCT §5.5). tests/sitegen/render.test.ts checks every text/background pair for WCAG AA.
 * Fonts are self-hosted (Fontsource, OFL): no request to Google, so no consent needed.
 */
import type { TradeConfig } from "@/lib/trades";
import type { SiteContent } from "./schema";

export type TemplateGroup = TradeConfig["templateGroup"];
export type Layout = "beauty" | "trades" | "food" | "lodging";

export interface Palette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  /** Big colour areas and links. */
  brand: string;
  onBrand: string;
  /** Main button. Sits on `brand`. */
  accent: string;
  onAccent: string;
}

export interface FontFace {
  family: string;
  /** Path inside node_modules, without the subset part: "<dir>/<prefix>-{subset}-<suffix>.woff2". */
  dir: string;
  prefix: string;
  suffix: string;
  weight: string;
}

const variable = (family: string, id: string, weight: string): FontFace => ({
  family,
  dir: `@fontsource-variable/${id}/files`,
  prefix: id,
  suffix: "wght-normal",
  weight,
});

const ONEST = variable("Onest", "onest", "100 900");
const SOFIA = variable("Sofia Sans", "sofia-sans", "1 1000");
const SOFIA_CONDENSED = variable("Sofia Sans Condensed", "sofia-sans-condensed", "1 1000");
const ALEGREYA = variable("Alegreya", "alegreya", "400 900");
const GEOLOGICA = variable("Geologica", "geologica", "100 900");
const FORUM: FontFace = { family: "Forum", dir: "@fontsource/forum/files", prefix: "forum", suffix: "400-normal", weight: "400" };

export const FONT_PAIRS: Record<string, { heading: FontFace; body: FontFace }> = {
  "forum-onest": { heading: FORUM, body: ONEST },
  "sofia-condensed": { heading: SOFIA_CONDENSED, body: SOFIA },
  "alegreya-sofia": { heading: ALEGREYA, body: SOFIA },
  geologica: { heading: GEOLOGICA, body: GEOLOGICA },
};

export const LAYOUTS: Record<Layout, { fontPair: string; palettes: Record<string, Palette> }> = {
  beauty: {
    fontPair: "forum-onest",
    palettes: {
      sliva: {
        bg: "#ffffff", surface: "#f7f0f5", ink: "#2a1726", muted: "#6b5567", line: "#e2d3dd",
        brand: "#4a1e3f", onBrand: "#fdf1f8", accent: "#f4b8c8", onAccent: "#35132c",
      },
      zajbelj: {
        bg: "#ffffff", surface: "#eef5f0", ink: "#17251f", muted: "#51655c", line: "#d0dfd6",
        brand: "#24453e", onBrand: "#f0f8f4", accent: "#d3e6b6", onAccent: "#17312b",
      },
    },
  },
  trades: {
    fontPair: "sofia-condensed",
    palettes: {
      kombi: {
        bg: "#ffffff", surface: "#edf2f9", ink: "#14213a", muted: "#4d5a73", line: "#cdd7e6",
        brand: "#0b3c8c", onBrand: "#ffffff", accent: "#ffc400", onAccent: "#14213a",
      },
      delavnica: {
        bg: "#ffffff", surface: "#f3f1f0", ink: "#1f1b1a", muted: "#5d5552", line: "#d9d3d0",
        brand: "#b3261a", onBrand: "#ffffff", accent: "#ffffff", onAccent: "#7a130b",
      },
    },
  },
  food: {
    fontPair: "alegreya-sofia",
    palettes: {
      karo: {
        bg: "#ffffff", surface: "#f8f0ee", ink: "#2b1513", muted: "#6a504d", line: "#e6d4d1",
        brand: "#8e1f1b", onBrand: "#fff6f3", accent: "#f9d77e", onAccent: "#3c100d",
      },
      vrt: {
        bg: "#ffffff", surface: "#eff4ec", ink: "#16241a", muted: "#4f6153", line: "#d2dfcf",
        brand: "#1f4a2c", onBrand: "#f5fbf3", accent: "#f4d470", onAccent: "#17301d",
      },
    },
  },
  lodging: {
    fontPair: "geologica",
    palettes: {
      morje: {
        bg: "#ffffff", surface: "#ebf4f7", ink: "#0f2731", muted: "#4a636e", line: "#c9dde4",
        brand: "#0c4a63", onBrand: "#f1fafd", accent: "#ffd79a", onAccent: "#3a2606",
      },
      gozd: {
        bg: "#ffffff", surface: "#eff3ee", ink: "#18241d", muted: "#52625a", line: "#d1dcd3",
        brand: "#2c4a3b", onBrand: "#f3faf5", accent: "#f6cb90", onAccent: "#35230a",
      },
    },
  },
};

/** Not picked automatically, only on request ("make it black"). */
const EXTRA_PALETTES: Record<string, Palette> = {
  grafit: {
    bg: "#ffffff", surface: "#f1f2f3", ink: "#17191c", muted: "#555b63", line: "#d5d8dc",
    brand: "#24282d", onBrand: "#f7f8f9", accent: "#f2f2ee", onAccent: "#17191c",
  },
  opeka: {
    bg: "#ffffff", surface: "#f9f0ea", ink: "#2c1a10", muted: "#6b5345", line: "#e6d5c9",
    brand: "#9a3f0a", onBrand: "#fff7f1", accent: "#ffe0a8", onAccent: "#3d1c05",
  },
};

/** Every layout can use every palette. */
export const PALETTES: Record<string, Palette> = Object.assign({}, ...Object.values(LAYOUTS).map((l) => l.palettes), EXTRA_PALETTES);

/** How the AI (and the mock) matches "make it blue" to a palette. */
export const PALETTE_DESCRIPTIONS = {
  sliva: "plum purple with pink",
  zajbelj: "muted dark sage green with pale green",
  kombi: "strong blue with yellow",
  delavnica: "strong red with white",
  karo: "dark wine red with warm yellow",
  vrt: "dark garden green with yellow",
  morje: "deep sea blue with soft orange",
  gozd: "grey forest green with soft orange",
  grafit: "near-black graphite with off-white",
  opeka: "burnt orange / brick brown with pale yellow",
} as const;

export function layoutFor(group: string): Layout {
  if (group === "health") return "beauty";
  if (group in LAYOUTS) return group as Layout;
  throw new Error(`Unknown template group "${group}"`);
}

/** Same business → same palette on every run; different businesses get some variety. */
export function pickTheme(group: TemplateGroup, seed: string): SiteContent["theme"] {
  const layout = LAYOUTS[layoutFor(group)];
  const names = Object.keys(layout.palettes);
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return { palette: names[hash % names.length]!, fontPair: layout.fontPair };
}

export function resolveTheme(content: SiteContent): {
  layout: Layout;
  palette: Palette;
  fonts: { heading: FontFace; body: FontFace };
} {
  const layout = layoutFor(content.template);
  const palette = PALETTES[content.theme.palette];
  const fonts = FONT_PAIRS[content.theme.fontPair];
  if (!palette) throw new Error(`Unknown palette "${content.theme.palette}"`);
  if (!fonts) throw new Error(`Unknown font pair "${content.theme.fontPair}"`);
  return { layout, palette, fonts };
}
