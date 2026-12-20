import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderSite } from "@/lib/sitegen";
import { addSiteMedia, createPreviewSite, hideSiteReview, refreshSiteReviews, setBookingDemo, undoPreviewSite } from "@/lib/sitegen/create";
import { processImage } from "@/lib/sitegen/media";
import { bookingSlots } from "@/lib/sitegen/render";
import { fileSiteStore } from "@/lib/sitegen/store";
import { loadGoldenSet } from "../golden/golden";

const g01 = loadGoldenSet()[0]!;
const input = { prospect: g01.prospect, tradeId: g01.trade };
let dir: string;
const photo = () => sharp({ create: { width: 2400, height: 1800, channels: 3, background: "#a08060" } }).withExif({ IFD0: { Copyright: "secret" } }).jpeg().toBuffer();
const deps = () => ({ store: fileSiteStore(dir), ogImage: async () => Buffer.from("png") });
const home = (s: Awaited<ReturnType<typeof createPreviewSite>>, mode: "preview" | "production" = "preview") =>
  String(renderSite(s.content, { mode, basePath: mode === "preview" ? "/p" : "" }).get("index.html")!.body);
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), "spletko-"))));
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("photos and logo", () => {
  it("are resized and lose their metadata; other files are refused", async () => {
    const out = await processImage(await photo(), "photo");
    expect([out.width, out.height]).toEqual([1600, 1200]);
    expect((await sharp(out.data).metadata()).exif).toBeUndefined();
    await expect(processImage(Buffer.from("<html>"), "photo")).rejects.toThrow(/isn't an image/);
  });

  it("show on the site, survive generating again, and real photos replace example ones", async () => {
    const { slug } = await createPreviewSite(input, deps());
    const stock = await addSiteMedia(slug, { photos: [await photo(), await photo()], source: "stock", logo: await photo() }, deps());
    expect(home(stock)).toContain("Fotografije so za primer");
    expect(home(stock)).toContain('class="logo"');
    const real = await addSiteMedia(slug, { photos: [await photo()], source: "client" }, deps());
    expect(real.content.gallery).toHaveLength(1);
    expect(home(real)).not.toContain("Fotografije so za primer");
    const again = await createPreviewSite(input, deps());
    expect(again.content.gallery).toEqual(real.content.gallery);
    expect(await deps().store.getMedia(slug, real.content.gallery[0]!.src)).toBeDefined();
    expect(await deps().store.getMedia(slug, "../../x")).toBeUndefined();
  });
});

describe("booking example", () => {
  it("appears in previews only, and can be removed and undone", async () => {
    const site = await createPreviewSite(input, deps());
    expect(home(site)).toContain('id="termin"');
    expect(home(site)).toContain("Ta obrazec ne rezervira termina");
    expect(home(site, "production")).not.toContain('id="termin"');
    const off = await setBookingDemo(site.slug, false, deps());
    expect(home(off)).not.toContain('id="termin"');
    expect(home(await undoPreviewSite(site.slug, deps()))).toContain('id="termin"');
  });

  it("offers only open days and times that fit them all", () => {
    const day = (d: "mon" | "tue" | "sat", opens: string, closes: string) => ({ day: d, opens, closes });
    expect(bookingSlots([day("mon", "08:00", "12:00"), day("tue", "09:30", "14:00"), day("sat", "15:00", "16:00")])).toEqual({
      days: ["mon"],
      times: ["08:00", "09:00", "10:00", "11:00"],
    });
    expect(bookingSlots([day("mon", "08:00", "16:00"), day("tue", "10:00", "18:00")]).days).toEqual(["mon", "tue"]);
    expect(bookingSlots([]).days).toHaveLength(5);
  });
});

describe("Google reviews", () => {
  it("go right after the hero and are never shown for demo businesses", async () => {
    const site = await createPreviewSite(input, deps());
    const page = home(site);
    expect(page.indexOf('id="mnenja"')).toBeLessThan(page.indexOf('id="storitve"'));
    await expect(refreshSiteReviews(site.slug, deps())).rejects.toThrow(/Demo/);

    await deps().store.save({ ...site, mode: "live", reviewedAt: new Date().toISOString() });
    const fetchReviews = async () => ({ reviews: [{ author: "Ana T.", rating: 5, text: "Great cut & colour", lang: "en" }], costUsdMicros: 4500 });
    const next = await refreshSiteReviews(site.slug, { ...deps(), fetchReviews });
    expect(home(next)).toContain('<blockquote lang="en">Great cut &amp; colour</blockquote>');
    expect(next.costUsdMicros).toBe(site.costUsdMicros + 4500);
    expect(next.reviewedAt).toBeUndefined();
    expect((await hideSiteReview(site.slug, 0, deps())).content.reviews).toEqual([]);
    await expect(hideSiteReview(site.slug, 5, deps())).rejects.toThrow(/not found/);
  });
});
