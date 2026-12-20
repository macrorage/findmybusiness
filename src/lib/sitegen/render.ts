/**
 * SiteContent → a static site: a map of files that a preview route can serve and Cloudflare Pages
 * can host as is. No JavaScript, no third-party requests (PRODUCT §9).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { fmt } from "@/i18n";
import { getTrade } from "@/lib/trades";
import { html, raw, type SafeHtml } from "./html";
import type { CtaKind, GalleryImage, SiteContent } from "./schema";
import { siteStrings, type SiteStrings } from "./strings";
import { fontFileName, siteCss, subsetsFor } from "./styles";
import { resolveTheme, type Layout } from "./themes";

export interface SiteFile {
  contentType: string;
  body: string | Buffer;
}
/** Keys are paths without a leading slash: "index.html", "zasebnost.html", "fonts/…". */
export type SiteBundle = Map<string, SiteFile>;

export interface RenderOptions {
  /** "preview" adds noindex and the demo note. */
  mode: "preview" | "production";
  /** Path prefix without a trailing slash, e.g. "/preview/salon-x1y2z3". Empty for a site on its own domain. */
  basePath?: string;
  /** Absolute URL of the home page, for canonical and Open Graph tags. */
  siteUrl?: string;
  /** Name and contact of whoever made the proposal; shown in the demo note. */
  author?: string;
  /** Set when og.png exists next to the site. */
  hasOgImage?: boolean;
  /** Photo and logo files by name. Only needed when the bundle must be complete (OG image, deploy). */
  media?: ReadonlyMap<string, Buffer>;
}

const HTML = "text/html; charset=utf-8";

interface Ctx {
  c: SiteContent;
  t: SiteStrings;
  o: RenderOptions;
  base: string;
  layout: Layout;
}

export function renderSite(content: SiteContent, options: RenderOptions): SiteBundle {
  const base = options.basePath ?? "";
  const { layout, fonts } = resolveTheme(content);
  const ctx: Ctx = { c: content, t: siteStrings(content.lang), o: options, base, layout };

  const files: SiteBundle = new Map();
  files.set("index.html", { contentType: HTML, body: homePage(ctx) });
  files.set(`${ctx.t.legalSlug}.html`, { contentType: HTML, body: legalPage(ctx) });
  files.set(`${ctx.t.privacySlug}.html`, { contentType: HTML, body: privacyPage(ctx) });
  files.set("favicon.svg", { contentType: "image/svg+xml", body: favicon(ctx) });
  for (const [name, body] of options.media ?? []) files.set(`media/${name}`, { contentType: "image/webp", body });
  for (const font of new Set([fonts.heading, fonts.body])) {
    for (const subset of subsetsFor(content.lang)) {
      const name = fontFileName(font, subset);
      files.set(`fonts/${name}`, { contentType: "font/woff2", body: readFont(join(font.dir, name)) });
    }
  }
  return files;
}

const fontCache = new Map<string, Buffer>();
function readFont(path: string): Buffer {
  let buf = fontCache.get(path);
  if (!buf) {
    buf = readFileSync(join(/* turbopackIgnore: true */ process.cwd(), "node_modules", path));
    fontCache.set(path, buf);
  }
  return buf;
}

// --- Pages -----------------------------------------------------------------

function homePage(ctx: Ctx): string {
  const { c, t } = ctx;
  return page(ctx, {
    title: c.copy.seo.title,
    description: c.copy.seo.description,
    path: "",
    head: html`<script type="application/ld+json">${raw(jsonLd(ctx))}</script>`,
    bodyClass: "has-bar",
    main: html`${hero(ctx)}${reviews(ctx)}${services(ctx)}${prices(ctx)}${alternate([showsBooking(ctx) && booking(ctx), gallery(ctx), about(ctx), visit(ctx)])}`,
    after: html`<div class="bar">${actionLinks(ctx).slice(0, 2).map((a, i) => button(a, i > 0))}</div>`,
    nav: html`<nav aria-label="${c.business.name}">${c.reviews.length > 0 && html`<a href="#mnenja">${t.reviews}</a>`}<a href="#storitve">${servicesTitle(ctx)}</a>${!!c.priceList?.length && html`<a href="#cenik">${t.prices}</a>`}${showsBooking(ctx) && html`<a href="#termin">${t.booking.nav}</a>`}<a href="#kontakt">${t.contact}</a></nav>`,
  });
}

function legalPage(ctx: Ctx): string {
  const { c, t } = ctx;
  const f = t.legalFields;
  const rows: [string, string | undefined][] = [
    [f.companyName, c.legal.companyName],
    [f.legalForm, c.legal.legalForm],
    [f.address, c.legal.address],
    [f.regNumber, c.legal.regNumber],
    [f.vatId, c.legal.vatId],
    [f.phone, displayPhone(c.legal.phone ?? c.business.phone)],
    [f.email, c.legal.email ?? c.business.email],
  ];
  return subPage(ctx, t.legalTitle, t.legalSlug, html`<dl class="facts">${rows.filter(([, v]) => v).map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`);
}

function privacyPage(ctx: Ctx): string {
  const { c, t } = ctx;
  const vars = {
    company: c.legal.companyName,
    address: c.legal.address,
    contact: [displayPhone(c.legal.phone ?? c.business.phone), c.legal.email ?? c.business.email].filter(Boolean).join(", "),
    authority: t.authorities[c.business.address.country] ?? t.authorities.default,
  };
  return subPage(ctx, t.privacyTitle, t.privacySlug, html`${t.privacy.map((s) => html`<h2>${s.heading}</h2><p>${fmt(s.body, vars)}</p>`)}`);
}

function subPage(ctx: Ctx, title: string, slug: string, body: SafeHtml): string {
  return page(ctx, {
    title: `${title} · ${ctx.c.business.name}`,
    path: `/${slug}`,
    main: html`<div class="wrap page"><h1>${title}</h1>${body}<p style="margin-top:3rem"><a href="${homeHref(ctx)}">${ctx.t.back}</a></p></div>`,
  });
}

const homeHref = (ctx: Ctx) => ctx.base || "/";

interface PageParts {
  title: string;
  description?: string;
  path: string;
  head?: SafeHtml;
  nav?: SafeHtml;
  main: SafeHtml;
  after?: SafeHtml;
  bodyClass?: string;
}

function page(ctx: Ctx, p: PageParts): string {
  const { c, t, o, base } = ctx;
  const { fonts, palette } = resolveTheme(c);
  const url = o.siteUrl ? `${o.siteUrl}${p.path}` : undefined;
  const preload = [...new Set([fonts.heading, fonts.body])].map(
    (f) => html`<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}/fonts/${fontFileName(f, "latin")}">`,
  );
  return html`<!doctype html>
<html lang="${c.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title}</title>
${p.description && html`<meta name="description" content="${p.description}">`}
${o.mode === "preview" && html`<meta name="robots" content="noindex, nofollow">`}
${o.mode === "production" && url && html`<link rel="canonical" href="${url}">`}
<meta name="theme-color" content="${palette.brand}">
<link rel="icon" type="image/svg+xml" href="${base}/favicon.svg">
<meta property="og:type" content="website">
<meta property="og:locale" content="${t.ogLocale}">
<meta property="og:site_name" content="${c.business.name}">
<meta property="og:title" content="${c.business.name}">
${p.description && html`<meta property="og:description" content="${p.description}">`}
${url && html`<meta property="og:url" content="${url}">`}
${o.siteUrl && o.hasOgImage && html`<meta property="og:image" content="${o.siteUrl}/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`}
${preload}
<style>${raw(siteCss(c, base))}</style>
${p.head}
</head>
<body class="${p.bodyClass ?? ""}">
<a class="skip" href="#vsebina">${t.skipToContent}</a>
${o.mode === "preview" && html`<aside class="demo"><div class="wrap">${fmt(t.demoNote, { name: c.business.name })}${o.author && html` ${fmt(t.demoAuthor, { author: o.author })}`}</div></aside>`}
<header class="top"><div class="wrap"><a class="name" href="${homeHref(ctx)}">${c.logo ? html`<img class="logo" src="${base}/media/${c.logo.src}" width="${c.logo.width}" height="${c.logo.height}" alt="${c.business.name}">` : c.business.name}</a>${p.nav}</div></header>
<main id="vsebina">${p.main}</main>
<footer><div class="wrap"><p>${c.legal.companyName}</p><ul><li><a href="${base}/${t.legalSlug}">${t.legalTitle}</a></li><li><a href="${base}/${t.privacySlug}">${t.privacyTitle}</a></li></ul></div></footer>
${p.after}
</body>
</html>`.value;
}

// --- Sections --------------------------------------------------------------

function hero(ctx: Ctx): SafeHtml {
  const { c, t, layout } = ctx;
  const links = actionLinks(ctx);
  const primary = links[0]!;
  const rest = links.slice(1);
  const ratingValue = c.business.rating && number(t, c.business.rating.value);
  const rating =
    c.business.rating &&
    html`<p class="rating"><span class="star" aria-hidden="true">★</span>${fmt(t.ratingLine, { rating: ratingValue!, ...reviewCount(ctx) })}</p>`;
  const text = html`${c.copy.hero.eyebrow && html`<p class="eyebrow">${c.copy.hero.eyebrow}</p>`}<h1>${c.copy.hero.headline}</h1><p class="sub">${c.copy.hero.subline}</p>`;

  // Trades: the phone number itself is the button.
  const actions =
    layout === "trades" && primary.kind === "call"
      ? html`<a class="sign" href="${primary.href}"><span>${c.copy.hero.ctaLabel}</span><strong>${displayPhone(c.business.phone)}</strong></a>${rest.length > 0 && html`<div class="actions">${rest.map((a) => button(a, true))}</div>`}`
      : html`<div class="actions">${button({ ...primary, label: c.copy.hero.ctaLabel }, false)}${rest.map((a) => button(a, true))}</div>`;

  const photo = c.gallery[0];
  const art = photo ? html`<div class="shot">${image(ctx, photo, 0, true)}</div>` : html`${layout === "beauty" && strands()}${layout === "lodging" && ridges()}`;
  return html`<div class="hero${photo && " photo"}">${art}<div class="wrap">${text}${actions}${rating}</div></div>${layout === "food" && html`<div class="cloth" aria-hidden="true"></div>`}`;
}

function reviewCount({ c, t }: Ctx) {
  const count = c.business.rating!.count;
  return { count: count.toLocaleString(t.intl), reviewsWord: t.reviewsWord[new Intl.PluralRules(t.intl).select(count)] ?? t.reviewsWord.other };
}

/** Tint every other section, starting with a tinted one (services before them are plain). */
function alternate(sections: (((tint: string) => SafeHtml) | false | undefined)[]): SafeHtml {
  const shown = sections.filter((s) => !!s);
  return html`${shown.map((section, i) => section(i % 2 === 0 ? " tint" : ""))}`;
}

function image({ c, t, base }: Ctx, g: GalleryImage, i: number, eager = false): SafeHtml {
  return html`<img src="${base}/media/${g.src}" width="${g.width}" height="${g.height}" alt="${fmt(t.photoAlt, { name: c.business.name, n: i + 1 })}"${!eager && raw(' loading="lazy"')}>`;
}

function gallery(ctx: Ctx) {
  const { c, t } = ctx;
  const rest = c.gallery.slice(1);
  const stock = c.gallery.some((g) => g.source === "stock") && html`<p class="note">${t.stockNote}</p>`;
  if (rest.length === 0) return stock ? (tint: string) => html`<div class="band-note${tint}"><div class="wrap">${stock}</div></div>` : undefined;
  return (tint: string) =>
    html`<section class="band${tint}" id="fotografije"><div class="wrap"><h2>${t.photos}</h2><div class="shots">${rest.map((g, i) => image(ctx, g, i + 1))}</div>${stock}</div></section>`;
}

// --- Booking example -------------------------------------------------------

/** Never on a live site: a form that books nothing would mislead real customers. */
const showsBooking = ({ c, o }: Ctx) => o.mode === "preview" && c.bookingDemo === true;

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Open days and start times that fit all of them, so every combination on offer makes sense. */
export function bookingSlots(hours: SiteContent["business"]["hours"]): { days: (typeof DAYS)[number][]; times: string[] } {
  const startsOn = (day: string) =>
    Array.from({ length: 24 }, (_, h) => h * 60).filter((m) => hours.some((x) => x.day === day && minutes(x.opens) <= m && m + 60 <= minutes(x.closes)));
  let times: number[] = [];
  const days: (typeof DAYS)[number][] = [];
  for (const day of DAYS) {
    const starts = startsOn(day);
    const common = days.length === 0 ? starts : times.filter((m) => starts.includes(m));
    if (common.length < Math.min(3, starts.length) || common.length === 0) continue;
    times = common;
    days.push(day);
  }
  if (days.length === 0) return { days: ["mon", "tue", "wed", "thu", "fri"], times: ["09:00", "11:00", "13:00", "15:00"] };
  const step = Math.max(1, Math.ceil(times.length / 6));
  return { days, times: times.filter((_, i) => i % step === 0).map((m) => `${String(m / 60).padStart(2, "0")}:00`) };
}

/** Works without JavaScript: radio buttons, and CSS that repeats the choice in the confirmation. */
function booking({ c, t }: Ctx) {
  const b = t.booking;
  const { days, times } = bookingSlots(c.business.hours);
  const groups = [
    { key: "s", legend: b.service, options: c.copy.services.slice(0, 6).map((s) => s.name) },
    { key: "d", legend: b.day, options: days.map((d) => t.days[d]) },
    { key: "t", legend: b.time, options: times },
  ];
  const css = groups.flatMap((g) => g.options.map((_, i) => `.book:has(#${g.key}${i}:checked) .${g.key}${i}`)).join(",");
  const fields = groups.map(
    (g) =>
      html`<fieldset><legend>${g.legend}</legend><div class="chips">${g.options.map(
        (label, i) => html`<label><input type="radio" name="${g.key}" id="${g.key}${i}"${i === 0 && raw(" checked")}><span>${label}</span></label>`,
      )}</div></fieldset>`,
  );
  const chosen = groups.map((g) => html`<span class="pick">${g.options.map((label, i) => html`<span class="${g.key}${i}">${label}</span>`)}</span>`);
  return (tint: string) =>
    html`<section class="band${tint}" id="termin"><style>${raw(css)}{display:inline}</style><div class="wrap split2"><div><h2>${b.title}</h2><p class="note">${b.note}</p></div><div class="book">${fields}<details><summary class="btn">${b.submit}</summary><div class="done"><p class="what">${chosen}</p><p>${b.done}</p></div></details></div></div></section>`;
}

/** "Services" reads wrong for a restaurant or apartments. */
const servicesTitle = ({ t, layout }: Ctx) => (layout === "food" || layout === "lodging" ? t.offer : t.services);

function services(ctx: Ctx): SafeHtml {
  const { c, layout } = ctx;
  const inner = servicesInner(c, servicesTitle(ctx));
  return html`<section class="band" id="storitve"><div class="wrap${layout === "beauty" && " split"}">${layout === "food" ? html`<div class="menu">${inner}</div>` : inner}</div></section>`;
}

const servicesInner = (c: SiteContent, title: string) =>
  html`<h2>${title}</h2><ul class="services">${c.copy.services.map((s) => html`<li><h3>${s.name}</h3>${s.description && html`<p>${s.description}</p>`}</li>`)}</ul>`;

function prices({ c, t, layout }: Ctx): SafeHtml | undefined {
  if (!c.priceList?.length) return undefined;
  return html`<section class="band after" id="cenik"><div class="wrap${layout === "beauty" && " split"}"><h2 id="cenik-naslov">${t.prices}</h2><table class="hours prices" aria-labelledby="cenik-naslov"><tbody>${c.priceList.map(
    (p) => html`<tr><th scope="row">${p.name}</th><td>${p.price}</td></tr>`,
  )}</tbody></table></div></section>`;
}

function about({ c }: Ctx) {
  const paragraphs = c.copy.about.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (tint: string) => html`<section class="band${tint}"><div class="wrap prose"><h2>${c.copy.about.heading}</h2>${paragraphs.map((p) => html`<p>${p}</p>`)}</div></section>`;
}

/** Right after the hero: for a local service, what customers say is the strongest argument. */
function reviews(ctx: Ctx): SafeHtml | undefined {
  const { c, t } = ctx;
  if (c.reviews.length === 0) return undefined;
  const quote = (r: SiteContent["reviews"][number]) =>
    html`<figure><blockquote${r.lang && html` lang="${r.lang}"`}>${r.text}</blockquote><figcaption>${r.author}, Google${r.date && `, ${r.date.slice(0, 4)}`} <span class="stars" role="img" aria-label="${fmt(t.starsLabel, { rating: r.rating })}">${"★".repeat(r.rating)}</span></figcaption></figure>`;
  const [first, ...rest] = c.reviews;
  const score =
    c.business.rating &&
    html`<p class="score"><strong>${number(t, c.business.rating.value)}</strong><span>${fmt(t.ratingOn, reviewCount(ctx))}</span></p>`;
  return html`<section class="band tint" id="mnenja"><div class="wrap"><h2>${t.reviews}</h2><div class="lead${score && " scored"}">${score}${quote(first!)}</div>${rest.length > 0 && html`<div class="quotes n${rest.length}">${rest.map(quote)}</div>`}<p class="note">${t.reviewsNote}</p></div></section>`;
}

function visit(ctx: Ctx) {
  const { c, t } = ctx;
  const { address } = c.business;
  const lines = [address.street, [address.postalCode, address.city].filter(Boolean).join(" ")].filter(Boolean);
  const phone = displayPhone(c.business.phone);
  return (tint: string) => html`<section class="band${tint}" id="kontakt"><div class="wrap visit"><div><h2>${t.contact}</h2><dl class="facts"><div><dt>${t.address}</dt><dd>${lines.join(", ")}</dd></div>${
    phone && html`<div><dt>${t.phone}</dt><dd><a href="tel:${c.business.phone}">${phone}</a></dd></div>`
  }${c.business.email && html`<div><dt>${t.email}</dt><dd><a href="mailto:${c.business.email}">${c.business.email}</a></dd></div>`}</dl><div class="reach">${actionLinks(ctx).map((a, i) => button(a, i > 0))}${
    c.contact.showMap && html`<a class="btn alt" href="${directionsUrl(c)}" rel="noopener">${t.directions}</a>`
  }</div></div>${hoursTable(ctx)}</div></section>`;
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function hoursTable({ c, t }: Ctx): SafeHtml | undefined {
  if (c.business.hours.length === 0) return undefined;
  return html`<div><h2 id="ure">${t.hours}</h2><table class="hours" aria-labelledby="ure"><tbody>${DAYS.map((day) => {
    const slots = c.business.hours.filter((h) => h.day === day).sort((a, b) => a.opens.localeCompare(b.opens));
    return slots.length > 0
      ? html`<tr><th scope="row">${t.days[day]}</th><td>${slots.map((s) => `${s.opens}–${s.closes}`).join(", ")}</td></tr>`
      : html`<tr class="off"><th scope="row">${t.days[day]}</th><td>${t.closed}</td></tr>`;
  })}</tbody></table></div>`;
}

// --- Links and data --------------------------------------------------------

interface ActionLink {
  kind: CtaKind;
  href: string;
  label: string;
}

/** Contact buttons, the primary one first. Channels without data behind them are skipped. */
function actionLinks({ c, t }: Ctx): ActionLink[] {
  const { phone, email } = c.business;
  const href: Record<CtaKind, string | undefined> = {
    call: phone && `tel:${phone}`,
    viber: phone && `viber://chat?number=${encodeURIComponent(phone)}`,
    whatsapp: phone && `https://wa.me/${phone.slice(1)}`,
    email: email && `mailto:${email}`,
    form: undefined,
  };
  const order = [c.primaryCta, ...c.contact.channels.filter((k) => k !== c.primaryCta)];
  const links = order.flatMap((kind) => (href[kind] ? [{ kind, href: href[kind]!, label: t.channels[kind] }] : []));
  if (links.length === 0) throw new Error("The site has no usable contact channel");
  return links;
}

const button = (a: ActionLink, alt: boolean) => html`<a class="btn${alt && " alt"}" href="${a.href}">${a.label}</a>`;

const displayPhone = (e164: string | undefined) => e164 && (parsePhoneNumberFromString(e164)?.formatNational() ?? e164);

const number = (t: SiteStrings, n: number) => n.toLocaleString(t.intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** A link, not an embedded map: an embed would send every visitor's IP to Google without consent. */
export function directionsUrl(c: SiteContent): string {
  const a = c.business.address;
  const params = new URLSearchParams({
    api: "1",
    query: [c.business.name, a.street, [a.postalCode, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  });
  if (c.business.mapsPlaceId) params.set("query_place_id", c.business.mapsPlaceId);
  return `https://www.google.com/maps/search/?${params}`;
}

const SCHEMA_DAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" } as const;

/** No aggregateRating: Google doesn't allow businesses to mark up their own third-party ratings. */
function jsonLd({ c, o }: Ctx): string {
  const { business: b } = c;
  const data = {
    "@context": "https://schema.org",
    "@type": getTrade(c.trade).schemaOrgType,
    name: b.name,
    telephone: b.phone,
    email: b.email,
    url: o.mode === "production" ? o.siteUrl : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: b.address.street,
      postalCode: b.address.postalCode,
      addressLocality: b.address.city,
      addressCountry: b.address.country,
    },
    geo: b.geo && { "@type": "GeoCoordinates", latitude: b.geo.lat, longitude: b.geo.lng },
    openingHoursSpecification: b.hours.length
      ? b.hours.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: SCHEMA_DAYS[h.day], opens: h.opens, closes: h.closes }))
      : undefined,
  };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

// --- Decoration ------------------------------------------------------------

function strands(): SafeHtml {
  const paths = Array.from({ length: 22 }, (_, i) => {
    const x = 60 + i * 24;
    const sway = 90 + Math.sin(i * 0.9) * 26;
    return `<path d="M${x + 150} -20C${x + 150 + sway} 170 ${x - sway} 330 ${x + 40} 480S${x + sway} 690 ${x - 60} 840" stroke-width="${(1 + ((i * 7) % 5) * 0.7).toFixed(1)}" opacity="${(0.35 + ((i * 3) % 7) * 0.09).toFixed(2)}"/>`;
  }).join("");
  return raw(`<svg class="strands" viewBox="0 0 700 800" preserveAspectRatio="xMidYMid slice" fill="none" stroke="var(--accent)" stroke-linecap="round" aria-hidden="true">${paths}</svg>`);
}

function ridges(): SafeHtml {
  return raw(
    `<svg class="ridges" viewBox="0 0 1200 240" preserveAspectRatio="none" aria-hidden="true"><path fill="var(--accent)" opacity=".28" d="M0 120C150 40 260 60 400 110S700 20 860 70s230 60 340 10v160H0z"/><path fill="var(--accent)" opacity=".55" d="M0 170c180-70 320-40 470-5s330-70 480-30 170 40 250 15v90H0z"/><path fill="var(--bg)" d="M0 215c220-40 380-20 600-5s420-30 600-10v40H0z"/></svg>`,
  );
}

function favicon(ctx: Ctx): string {
  const { palette } = resolveTheme(ctx.c);
  const initial = [...ctx.c.business.name.trim()][0]?.toLocaleUpperCase(ctx.t.intl) ?? "";
  return html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${palette.brand}"/><text x="32" y="45" font-family="system-ui,sans-serif" font-size="38" font-weight="700" text-anchor="middle" fill="${palette.accent}">${initial}</text></svg>`.value;
}
