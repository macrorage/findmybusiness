/**
 * Opens a generated site in Playwright without a web server: requests to a made-up host are
 * answered from the bundle, everything else is blocked. Used for OG images and browser tests.
 */
import type { Page } from "playwright";
import { renderSite, type SiteBundle } from "./render";
import type { SiteContent } from "./schema";

const ORIGIN = "http://site.invalid";

export async function openBundle(page: Page, bundle: SiteBundle, path = "/"): Promise<{ blocked: string[] }> {
  const blocked: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const key = url.pathname.slice(1) || "index.html";
    const file = url.origin === ORIGIN ? (bundle.get(key) ?? bundle.get(`${key}.html`)) : undefined;
    if (!file) {
      blocked.push(url.href);
      return route.abort();
    }
    return route.fulfill({ contentType: file.contentType, body: file.body });
  });
  await page.goto(`${ORIGIN}${path}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return { blocked };
}

/** Chats show the image about 300 px wide, so keep only name, headline, main button and rating, set large. */
const OG_CSS = `
.top nav,.hero .sub,.hero .btn.alt{display:none!important}
.hero{height:calc(100vh - 4rem);display:grid;align-items:center}
.hero .wrap{padding-block:0 1.5rem!important;min-height:0!important}
.hero.photo .wrap{width:100%}
.hero h1{font-size:3.4rem!important;margin:.4rem 0 1.1rem!important}
.hero .actions,.sign{margin-top:0!important}
.sign strong{font-size:3rem!important}
.hero .rating{margin-top:.9rem!important}
.name{font-size:1.5rem!important}
.ridges{height:5rem!important}`;

/** Link preview image (PRODUCT §5.5): the prospect's own hero at 1200×630. */
export async function renderOgImage(content: SiteContent, media?: ReadonlyMap<string, Buffer>): Promise<Buffer> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 420 }, deviceScaleFactor: 1.5 });
    await openBundle(page, renderSite(content, { mode: "production", media }));
    await page.addStyleTag({ content: OG_CSS });
    // Long headlines: shrink until everything fits, so the button is never cut off.
    const fits = await page.evaluate(() => {
      const hero = document.querySelector<HTMLElement>(".hero")!;
      const wrap = hero.querySelector<HTMLElement>(".wrap")!;
      const h1 = hero.querySelector("h1")!;
      const ok = () => wrap.offsetHeight <= hero.clientHeight;
      if (!ok()) h1.style.maxWidth = "none";
      for (let rem = 3.4; !ok() && rem > 1.6; rem -= 0.2) h1.style.setProperty("font-size", `${rem}rem`, "important");
      return ok();
    });
    if (!fits) throw new Error("The headline is too long for the link preview image");
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}
