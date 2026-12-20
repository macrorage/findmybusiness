/**
 * Real-browser checks on every golden site (PRODUCT §11): no serious accessibility problems, no
 * sideways scrolling, no outside requests. Opt-in: RUN_BROWSER_TESTS=1 pnpm test
 * Set SCREENSHOT_DIR to also save screenshots for a visual comparison.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateSite, renderSite } from "@/lib/sitegen";
import { openBundle, renderOgImage } from "@/lib/sitegen/browser";
import { processImage } from "@/lib/sitegen/media";
import { siteStrings } from "@/lib/sitegen/strings";
import type { SiteContent } from "@/lib/sitegen/schema";
import { loadGoldenSet } from "../golden/golden";

describe.runIf(process.env.RUN_BROWSER_TESTS === "1")("generated sites (real browser)", () => {
  let browser: Browser;
  beforeAll(async () => void (browser = await chromium.launch()));
  afterAll(() => browser?.close());

  /** Invented photos: a plain gradient is enough to check layout and contrast. */
  async function withMedia(content: SiteContent) {
    const gradient = (from: string, to: string) =>
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="1200" height="900" fill="url(#g)"/></svg>`);
    const photos = await Promise.all([["#c9b8a5", "#6d5b4b"], ["#9fb3b0", "#33504d"], ["#e0d6c8", "#8a5a44"], ["#b7bccb", "#3f4660"]].map(([a, b]) => processImage(gradient(a!, b!), "photo")));
    const logo = await processImage(await sharp({ create: { width: 400, height: 120, channels: 4, background: "#ffffffcc" } }).png().toBuffer(), "logo");
    content.gallery = photos.map(({ src, width, height }) => ({ src, width, height, source: "stock" }));
    content.logo = { src: logo.src, width: logo.width, height: logo.height };
    return new Map([...photos, logo].map((m) => [m.src, m.data]));
  }

  it.each(loadGoldenSet().map((g) => [g.id, g] as const))("%s", { timeout: 180_000 }, async (id, g) => {
    const { content } = await generateSite({ prospect: g.prospect, tradeId: g.trade, language: g.language, legal: g.legal });
    content.priceList = [{ name: "Prva storitev z daljšim imenom", price: "15 €" }, { name: "Druga", price: "od 40 €" }];
    content.bookingDemo = true;
    const plain = structuredClone(content);
    const media = await withMedia(content);
    const t = siteStrings(content.lang);
    for (const [name, bundle] of [["plain", renderSite(plain, { mode: "preview" })], ["photos", renderSite(content, { mode: "preview", media })]] as const)
    for (const width of [360, 800, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      for (const path of ["/", `/${t.legalSlug}`, `/${t.privacySlug}`]) {
        const page = await context.newPage();
        const { blocked } = await openBundle(page, bundle, path);
        expect(blocked).toEqual([]);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} at ${width}px`).toBe(0);
        const axe = await new AxeBuilder({ page }).analyze();
        const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), `${path} at ${width}px`).toEqual([]);
        if (path === "/" && process.env.SCREENSHOT_DIR) {
          await page.screenshot({ path: join(process.env.SCREENSHOT_DIR, `${id}-${name}-${width}.png`), fullPage: true });
        }
        await page.close();
      }
      await context.close();
    }
    const og = await renderOgImage(content, media);
    expect([og.readUInt32BE(16), og.readUInt32BE(20)]).toEqual([1200, 630]); // PNG header: width, height
    if (process.env.SCREENSHOT_DIR) await writeFile(join(process.env.SCREENSHOT_DIR, `${id}-og.png`), og);
  });

  it("fits the longest allowed headline into the link preview image", { timeout: 60_000 }, async () => {
    for (const g of loadGoldenSet().slice(0, 7)) {
      const { content } = await generateSite({ prospect: g.prospect, tradeId: g.trade, language: g.language, legal: g.legal });
      content.copy.hero.headline = "Zanesljiva popravila in vzdrževanje za vaš dom, pisarno ali počitniško hišo danes".slice(0, 80);
      await expect(renderOgImage(content)).resolves.toBeInstanceOf(Buffer);
    }
  });
});
