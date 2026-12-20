import { beforeAll, describe, expect, it } from "vitest";
import { checkSite, generateSite, renderSite } from "@/lib/sitegen";
import type { SiteContent } from "@/lib/sitegen/schema";
import { SITE_LANGUAGES, siteStrings } from "@/lib/sitegen/strings";
import { PALETTE_DESCRIPTIONS, PALETTES, pickTheme } from "@/lib/sitegen/themes";
import { loadGoldenSet } from "../golden/golden";

const g01 = loadGoldenSet()[0]!;
let content: SiteContent;
const page = (c: SiteContent, o: Partial<Parameters<typeof renderSite>[1]> = {}) =>
  renderSite(c, { mode: "production", ...o }).get("index.html")!.body as string;

beforeAll(async () => {
  ({ content } = await generateSite({ prospect: g01.prospect, tradeId: g01.trade, legal: g01.legal }));
});

describe("renderSite", () => {
  it("marks previews as demos and keeps them out of search engines", () => {
    expect(page(content, { mode: "preview" })).toContain('name="robots" content="noindex');
    expect(page(content, { mode: "preview" })).toContain("To ni uradna stran podjetja");
    expect(page(content)).not.toContain("noindex");
    expect(page(content)).not.toContain('class="demo"');
  });

  it("loads nothing from other servers and runs no scripts", () => {
    const html = page(content);
    expect(html).not.toMatch(/<(img|iframe|script)[^>]*\ssrc=/);
    expect(html).not.toMatch(/url\("?https?:/);
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).toContain('<script type="application/ld+json">');
  });

  it("escapes listing text everywhere, including JSON-LD", () => {
    const evil = `</script><img src=x onerror=alert(1)>"'`;
    const html = page({
      ...content,
      business: { ...content.business, name: evil },
      legal: { ...content.legal, companyName: evil },
      reviews: [{ author: evil, rating: 5, text: evil, source: "google" }],
    });
    expect(html).not.toContain("<img");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it("uses the right Slovenian plural for the number of reviews", () => {
    const line = (count: number) => page({ ...content, business: { ...content.business, rating: { value: 5, count } } });
    expect(line(1)).toContain("5,0 na Googlu, 1 mnenje<");
    expect(line(2)).toContain("2 mnenji<");
    expect(line(3)).toContain("3 mnenja<");
    expect(line(52)).toContain("52 mnenj<");
  });

  it("adds Open Graph tags only when the image exists", () => {
    const siteUrl = "https://preview.example/salon";
    expect(page(content, { siteUrl, hasOgImage: true })).toContain('property="og:image" content="https://preview.example/salon/og.png"');
    expect(page(content, { siteUrl })).not.toContain("og:image");
  });

  it("renders valid JSON-LD with facts only", () => {
    const json = page(content).match(/ld\+json">(.*?)<\/script>/)![1]!;
    expect(JSON.parse(json)).toMatchObject({ "@type": "HairSalon", telephone: "+38641000001" });
    expect(json).not.toContain("aggregateRating");
  });
});

describe("checkSite", () => {
  const codes = (c: SiteContent, o = {}) => checkSite(c, renderSite(c, { mode: "production", ...o })).map((i) => i.code);
  const withSubline = (subline: string): SiteContent => ({ ...content, copy: { ...content.copy, hero: { ...content.copy.hero, subline } } });

  it("finds placeholders, contact data and invented numbers in the copy", () => {
    expect(codes(content)).toEqual([]);
    expect(codes(withSubline("Lorem ipsum dolor sit"))).toContain("placeholder_text");
    expect(codes(withSubline("Pokličite 041 123 456 in se naročite"))).toContain("contact_in_copy");
    expect(codes(withSubline("Z vami že od leta 1995"))).toContain("number_in_copy");
  });

  it("finds missing pages and broken links", () => {
    const bundle = renderSite(content, { mode: "production" });
    bundle.delete("zasebnost.html");
    expect(checkSite(content, bundle).map((i) => i.code)).toEqual(expect.arrayContaining(["missing_page", "broken_link"]));
  });
});

describe("themes and strings", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

  it("meets WCAG AA contrast in every palette", () => {
    for (const [name, p] of Object.entries(PALETTES)) {
      const pairs = [
        [p.ink, p.bg], [p.ink, p.surface], [p.muted, p.bg], [p.muted, p.surface], [p.brand, p.bg],
        [p.brand, p.surface], [p.onBrand, p.brand], [p.onAccent, p.accent], [p.accent, p.brand],
      ] as const;
      for (const [a, b] of pairs) expect(contrast(a, b), `${name}: ${a} on ${b}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(Object.keys(PALETTE_DESCRIPTIONS).sort()).toEqual(Object.keys(PALETTES).sort());
  });

  it("picks the same theme for the same business", () => {
    expect(pickTheme("food", "abc")).toEqual(pickTheme("food", "abc"));
  });

  it("has the same placeholders in every language", () => {
    const placeholders = (lang: string) => JSON.stringify(siteStrings(lang)).match(/\{\w+\}/g)!.sort();
    for (const lang of SITE_LANGUAGES) expect(placeholders(lang)).toEqual(placeholders("sl"));
  });
});
