import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPreviewSite } from "@/lib/sitegen/create";
import { fileSiteStore, isExpired, newSlug } from "@/lib/sitegen/store";
import { loadGoldenSet } from "../golden/golden";

const g01 = loadGoldenSet()[0]!;
const input = { prospect: g01.prospect, tradeId: g01.trade };
let dir: string;
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), "spletko-"))));
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("createPreviewSite", () => {
  it("stores the site, keeps its link when generated again, and expires after 30 days", async () => {
    const store = fileSiteStore(dir);
    const ogImage = async () => Buffer.from("png");
    const now = new Date("2026-12-20T10:00:00Z");
    const first = await createPreviewSite(input, { store, ogImage, now });
    const again = await createPreviewSite(input, { store, ogImage, now });

    expect(again.slug).toBe(first.slug);
    expect(await store.list()).toHaveLength(1);
    expect(await store.get(first.slug)).toEqual(again);
    expect((await store.getOgImage(first.slug))?.toString()).toBe("png");
    expect(isExpired(first, new Date("2027-01-19T09:59:00Z"))).toBe(false);
    expect(isExpired(first, new Date("2027-01-19T10:00:00Z"))).toBe(true);
  });

  it("keeps the site when the image can't be made", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    const store = fileSiteStore(dir);
    const site = await createPreviewSite(input, { store, ogImage: () => Promise.reject(new Error("no browser")) });
    expect(site.hasOgImage).toBe(false);
    expect(await store.get(site.slug)).toBeDefined();
  });
});

describe("slugs", () => {
  it("are readable, unguessable and can't leave the folder", async () => {
    expect(newSlug("Frizerski salon Žana & Đuro")).toMatch(/^frizerski-salon-zana-duro-[0-9a-f]{8}$/);
    expect(await fileSiteStore(dir).get("../../package")).toBeUndefined();
    expect(await fileSiteStore(dir).getOgImage("../x")).toBeUndefined();
  });
});
