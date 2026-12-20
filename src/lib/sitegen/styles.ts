/** CSS of the generated sites: shared base + one block per layout. Inlined into every page. */
import { resolveTheme, type FontFace, type Layout, type Palette } from "./themes";
import type { SiteContent } from "./schema";

const RANGES = {
  latin:
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext":
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  cyrillic: "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116",
} as const;
export type Subset = keyof typeof RANGES;

export function subsetsFor(lang: string): Subset[] {
  return lang === "sr-Cyrl" || lang === "mk" ? ["latin", "latin-ext", "cyrillic"] : ["latin", "latin-ext"];
}

export const fontFileName = (f: FontFace, subset: Subset) => `${f.prefix}-${subset}-${f.suffix}.woff2`;

function fontFaces(fonts: FontFace[], subsets: Subset[], base: string): string {
  return fonts
    .flatMap((f) =>
      subsets.map(
        (s) =>
          `@font-face{font-family:"${f.family}";font-style:normal;font-weight:${f.weight};font-display:swap;src:url("${base}/fonts/${fontFileName(f, s)}") format("woff2");unicode-range:${RANGES[s]}}`,
      ),
    )
    .join("\n");
}

const vars = (p: Palette) =>
  `--bg:${p.bg};--surface:${p.surface};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--brand:${p.brand};--on-brand:${p.onBrand};--accent:${p.accent};--on-accent:${p.onAccent}`;

const BASE = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-padding-top:1rem}
body{margin:0;background:var(--bg);color:var(--ink);font:400 1.0625rem/1.6 var(--body),system-ui,sans-serif;overflow-wrap:break-word}
h1,h2,h3,p,ul,dl,dd,figure,blockquote{margin:0;padding:0}
ul{list-style:none}
h1,h2{font-family:var(--heading),Georgia,serif;text-wrap:balance}
h2{font-size:clamp(1.9rem,1.5rem + 1.6vw,2.75rem);line-height:1.1}
a{color:var(--brand);text-underline-offset:.2em}
a:focus-visible{outline:3px solid currentColor;outline-offset:3px;border-radius:2px}
.wrap{width:100%;max-width:70rem;margin-inline:auto;padding-inline:clamp(1.25rem,4vw,2.5rem)}
.skip{position:absolute;left:-999px;top:0;background:var(--ink);color:var(--bg);padding:.75rem 1rem;z-index:10}
.skip:focus{left:0}
.demo{background:var(--ink);color:var(--bg);font-size:.875rem;line-height:1.4;padding:.5rem 0;text-align:center}
.top{background:var(--brand);color:var(--on-brand)}
.top .wrap{display:flex;justify-content:space-between;align-items:center;gap:1rem;min-height:4rem}
.top a{color:inherit;text-decoration:none}
.name{font:600 1.125rem/1.25 var(--body),system-ui,sans-serif}
.top nav{display:none;gap:1.75rem;font-size:1rem}
.top nav a:hover{text-decoration:underline}
.hero{background:var(--brand);color:var(--on-brand);position:relative;overflow:hidden}
.hero .wrap{position:relative;z-index:1}
.eyebrow{font-size:1.0625rem}
.sub{font-size:clamp(1.125rem,1rem + .5vw,1.3125rem);line-height:1.5;max-width:34rem;text-wrap:pretty}
.actions{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:3.25rem;padding:.5rem 1.5rem;border-radius:var(--radius);font-weight:600;text-decoration:none;background:var(--accent);color:var(--on-accent)}
.btn:hover{filter:brightness(.94)}
.btn.alt{background:transparent;color:inherit;box-shadow:inset 0 0 0 2px currentColor}
.rating{font-size:1rem}
.star{color:var(--accent);margin-right:.35rem}
section.band{padding-block:clamp(3.5rem,8vw,6rem)}
.tint{background:var(--surface)}
.services{margin-top:2rem}
.services h3{font:inherit;font-weight:600}
.services p{color:var(--muted)}
.prose p{max-width:38rem}
.prose p+p{margin-top:1rem}
.prose h2{margin-bottom:1.25rem}
.quotes{display:grid;gap:2rem;margin-top:2rem}
.quotes blockquote{font-size:1.1875rem;line-height:1.5;text-wrap:pretty}
.quotes figcaption{margin-top:.6rem;color:var(--muted);font-size:1rem}
.stars{white-space:nowrap}
.lead{display:grid;gap:1.75rem;margin-top:2rem}
.lead blockquote{font:400 clamp(1.5rem,1.15rem + 1.7vw,2.25rem)/1.35 var(--heading),Georgia,serif;text-wrap:pretty}
.lead figcaption{margin-top:1rem;color:var(--muted)}
.score strong{display:block;font:400 clamp(4.5rem,3rem + 6vw,7.5rem)/.9 var(--heading),Georgia,serif;color:var(--brand);font-variant-numeric:lining-nums}
.score span{display:block;margin-top:.75rem;color:var(--muted)}
.lead+.quotes{margin-top:2.5rem;padding-top:2.5rem;border-top:1px solid var(--line)}
.logo{display:block;height:2.75rem;width:auto;max-width:12rem;object-fit:contain}
.shot img{display:block;width:100%;height:100%;object-fit:cover}
.hero .shot{aspect-ratio:3/2}
.shots{display:grid;grid-template-columns:repeat(2,1fr);gap:.75rem;margin-top:2rem}
.shots img{display:block;width:100%;height:100%;aspect-ratio:4/3;object-fit:cover;border-radius:min(var(--radius),12px)}
.shots img:first-child:nth-last-child(odd){grid-column:1/-1;aspect-ratio:16/9}
.band-note{padding-block:1rem}
.band-note .note{margin:0}
.split2{display:grid;gap:2rem}
.split2 h2+.note{margin-top:1rem}
.book{display:grid;gap:1.75rem}
.book fieldset{border:0;margin:0;padding:0;min-width:0}
.book legend{padding:0;font-weight:600;margin-bottom:.6rem}
.chips{display:flex;flex-wrap:wrap;gap:.5rem}
.chips label{position:relative;display:block;cursor:pointer}
.chips input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.chips span{display:block;padding:.6rem 1.1rem;border:1px solid var(--muted);border-radius:var(--radius);background:var(--bg)}
.chips label:hover span{border-color:var(--brand)}
.chips input:checked+span{background:var(--brand);border-color:var(--brand);color:var(--on-brand)}
.chips input:focus-visible+span{outline:3px solid var(--brand);outline-offset:3px}
.book summary{list-style:none;cursor:pointer;background:var(--brand);color:var(--on-brand)}
.book summary::-webkit-details-marker{display:none}
.book summary:focus-visible{outline:3px solid var(--brand);outline-offset:3px}
.done{margin-top:1.25rem;max-width:34rem}
.done .what{font-weight:600;font-size:1.1875rem}
.pick>span{display:none}
.pick+.pick::before{content:", "}
.note{margin-top:2rem;color:var(--muted);font-size:.9375rem;max-width:38rem}
.visit{display:grid;gap:3rem}
.hours{width:100%;border-collapse:collapse;margin-top:1.5rem}
.hours th,.hours td{padding:.6rem 0;border-bottom:1px solid var(--line);text-align:left;font-weight:400;vertical-align:top}
.hours td{text-align:right}
.hours .off{color:var(--muted)}
section.band.after{padding-top:0}
.prices{max-width:44rem}
.prices td{font-weight:600;padding-left:1rem}
.split .prices{margin-top:0;max-width:none}
.facts{display:grid;gap:1.25rem;margin-top:1.5rem}
.facts dt{color:var(--muted);font-size:1rem}
.facts dd{font-size:1.125rem;font-weight:600}
.facts dd a{display:inline-block;padding-block:.15rem}
.reach{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1.75rem}
.reach .btn{background:var(--brand);color:var(--on-brand)}
.reach .btn.alt{background:transparent;color:var(--brand)}
footer{background:var(--ink);color:var(--bg);padding-block:2rem}
footer .wrap{display:flex;flex-wrap:wrap;gap:.75rem 2rem;justify-content:space-between}
footer ul{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem}
footer a{color:inherit;display:inline-block;padding-block:.25rem}
.bar{position:fixed;inset:auto 0 0 0;display:flex;gap:.5rem;padding:.5rem .75rem calc(.5rem + env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid var(--line);z-index:5}
.bar .btn{flex:1;min-height:3rem;padding-inline:.75rem;background:var(--brand);color:var(--on-brand)}
.bar .btn.alt{background:transparent;color:var(--brand)}
body.has-bar{padding-bottom:calc(4.1rem + env(safe-area-inset-bottom))}
.page{padding-block:3rem 5rem}
.page h1{font-size:clamp(2rem,1.6rem + 2vw,3rem);line-height:1.1;margin-bottom:2rem}
.page h2{font-size:1.375rem;margin:2rem 0 .5rem}
.page p{max-width:42rem}
@media (min-width:48rem){
.top nav{display:flex}
.quotes{grid-template-columns:repeat(2,1fr);gap:2.5rem 3rem}
.quotes.n1{grid-template-columns:1fr}
.quotes.n1 figure{max-width:44rem}
.lead.scored{grid-template-columns:1fr 2fr;gap:3rem}
.split2{grid-template-columns:1fr 2fr;gap:3rem}
.shots{grid-template-columns:repeat(4,1fr);gap:1rem}
.shots img{grid-column:span 2}
.shots img:first-child:nth-last-child(odd){grid-column:1/-1}
.hero.photo .shot{position:absolute;inset:0 0 0 auto;width:44%;aspect-ratio:auto}
.visit{grid-template-columns:1fr 1fr;gap:5rem}
.bar{display:none}
body.has-bar{padding-bottom:0}
}`;

const LAYOUT_CSS: Record<Layout, string> = {
  // Loose strands of hair run down the side of the hero; services read like a salon's printed list.
  beauty: `
:root{--radius:999px}
.hero .wrap{padding-block:clamp(3rem,9vw,7rem) clamp(3.5rem,10vw,8rem)}
.hero h1{font-weight:400;font-size:clamp(2.75rem,1.6rem + 5vw,5.25rem);line-height:1.02;max-width:11ch;margin:.75rem 0 1.5rem}
.hero .actions{margin-top:2.25rem}
.hero .rating{margin-top:1.75rem}
.strands{position:absolute;inset:0 0 0 auto;height:100%;width:60%;opacity:.35;-webkit-mask-image:linear-gradient(90deg,transparent,#000 70%);mask-image:linear-gradient(90deg,transparent,#000 70%)}
h2{font-weight:400}
.services li{padding:1rem 0;border-bottom:1px solid var(--line)}
.services h3{font:400 clamp(1.5rem,1.2rem + 1.2vw,2rem)/1.2 var(--heading),serif}
.services p{margin-top:.25rem;max-width:34rem}
@media (min-width:48rem){.strands{width:48%;opacity:1;-webkit-mask-image:none;mask-image:none}.split{display:grid;grid-template-columns:1fr 2fr;gap:3rem}.services{margin-top:0}}`,
  // Like the side of a work van: one flat colour, condensed capitals, and the number you can read from afar.
  trades: `
:root{--radius:4px}
.hero .wrap{padding-block:clamp(2rem,6vw,4.5rem) clamp(2.5rem,7vw,5rem)}
.hero h1{font-weight:800;text-transform:uppercase;font-size:clamp(2.75rem,1.4rem + 6vw,5.75rem);line-height:.95;max-width:17ch;margin:.6rem 0 1.25rem}
h2{font-weight:800;text-transform:uppercase}
.sign{display:block;width:fit-content;max-width:100%;margin-top:2rem;padding:.8rem 1.5rem 1rem;border-radius:var(--radius);background:var(--accent);color:var(--on-accent);text-decoration:none}
.sign:hover{filter:brightness(.94)}
.sign span{display:block;font-weight:600}
.sign strong{display:block;font:800 clamp(2.5rem,1.2rem + 6.2vw,5rem)/1 var(--heading),sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.hero .actions{margin-top:1.25rem}
.hero .rating{margin-top:1.5rem}
.services{display:grid;gap:0 3rem}
.services li{padding:1rem 0;border-top:3px solid var(--brand)}
.services h3{font-size:1.25rem;line-height:1.3}
@media (min-width:40rem){.services{grid-template-columns:1fr 1fr}}
@media (min-width:60rem){.services{grid-template-columns:repeat(3,1fr)}}`,
  // Checked tablecloth along the hero edge; what's on offer is set like a menu card.
  food: `
:root{--radius:6px}
.cloth{height:clamp(2.5rem,7vw,4.5rem);background-color:#fff;background-image:linear-gradient(90deg,color-mix(in srgb,var(--brand) 55%,transparent) 50%,transparent 50%),linear-gradient(color-mix(in srgb,var(--brand) 55%,transparent) 50%,transparent 50%);background-size:clamp(1.25rem,3.5vw,2.25rem) clamp(1.25rem,3.5vw,2.25rem)}
.hero .wrap{padding-block:clamp(2.75rem,7vw,5rem);text-align:center;display:flex;flex-direction:column;align-items:center}
.hero h1{font-weight:700;font-size:clamp(2.75rem,1.8rem + 4.4vw,5rem);line-height:1.02;max-width:15ch;margin:.6rem 0 1.25rem}
.hero .actions{margin-top:2rem;justify-content:center}
.hero .rating{margin-top:1.5rem}
h2{font-weight:700}
#cenik h2{text-align:center}
.prices{max-width:40rem;margin-inline:auto}
.menu{max-width:40rem;margin-inline:auto;text-align:center}
.services li{padding:.7rem 0}
.services li+li{border-top:1px solid var(--line)}
.services h3{font:500 clamp(1.5rem,1.3rem + .8vw,1.875rem)/1.25 var(--heading),serif}`,
  // Ridges (or waves) at the foot of the hero: the view is what guests come for.
  lodging: `
:root{--radius:12px}
.hero .wrap{padding-block:clamp(3rem,8vw,6rem) clamp(9rem,22vw,16rem)}
.hero h1{font-weight:500;letter-spacing:-.02em;font-size:clamp(2.4rem,1.5rem + 4vw,4.5rem);line-height:1.06;max-width:15ch;margin:.75rem 0 1.25rem}
.hero .actions{margin-top:2rem}
.hero .rating{margin-top:1.5rem}
.ridges{position:absolute;inset:auto 0 -1px 0;width:100%;height:clamp(7rem,18vw,13rem)}
h2{font-weight:500;letter-spacing:-.01em}
.services{display:grid;gap:1rem}
.services li{padding:1.25rem 1.4rem;background:var(--surface);border-radius:var(--radius)}
@media (min-width:40rem){.services{grid-template-columns:1fr 1fr}}`,
};

const PHOTO_CSS = `
.hero.photo .wrap{padding-bottom:clamp(2.5rem,7vw,5rem)}
@media (min-width:48rem){
.hero.photo .wrap{padding-right:calc(44% + 2.5rem);min-height:34rem;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;text-align:left;max-width:none;padding-left:max(clamp(1.25rem,4vw,2.5rem),calc((100vw - 70rem)/2 + 2.5rem))}
.hero.photo h1{font-size:clamp(2.5rem,1rem + 3.4vw,4.25rem);max-width:none}
.hero.photo .actions{justify-content:flex-start}
.hero.photo .sign strong{font-size:clamp(2rem,.8rem + 3vw,3.5rem)}
}`;

export function siteCss(content: SiteContent, base: string): string {
  const { layout, palette, fonts } = resolveTheme(content);
  const unique = fonts.heading === fonts.body ? [fonts.body] : [fonts.heading, fonts.body];
  return [
    fontFaces(unique, subsetsFor(content.lang), base),
    `:root{${vars(palette)};--heading:"${fonts.heading.family}";--body:"${fonts.body.family}"}`,
    BASE,
    LAYOUT_CSS[layout],
    // Last: the text keeps to its half when a photo fills the other one.
    content.gallery.length > 0 ? PHOTO_CSS : "",
  ].join("\n");
}
