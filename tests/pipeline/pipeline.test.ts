import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findProspects } from "@/lib/finder";
import { isDue, nextStep, parseEuros, pipelineStatus, type Pipeline } from "@/lib/pipeline";
import { doNotContactList, fileDoNotContactList, matchesEntry } from "@/lib/pipeline/do-not-contact";
import { blockContact, blockSite, recordContact, undoLastContact, updatePipeline } from "@/lib/pipeline/service";
import { viewDevice } from "@/lib/pipeline/views";
import { createPreviewSite, editPreviewSite, setSiteReviewed, writeSiteOutreach } from "@/lib/sitegen/create";
import { fileSiteStore } from "@/lib/sitegen/store";
import { loadGoldenSet } from "../golden/golden";

const g01 = loadGoldenSet()[0]!;
const input = { prospect: g01.prospect, tradeId: g01.trade };
const day = (n: number, hour = 15) => new Date(2026, 11, n, hour);
let dir: string;
let deps: ReturnType<typeof makeDeps>;
const makeDeps = (d: string) => ({
  store: fileSiteStore(join(d, "sites")),
  doNotContact: fileDoNotContactList(join(d, "dnc.json")),
  ogImage: async () => Buffer.from("png"),
});
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "spletko-"));
  deps = makeDeps(dir);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function reviewedSite() {
  const { slug } = await createPreviewSite(input, { ...deps, now: day(1) });
  await writeSiteOutreach(slug, deps);
  await setSiteReviewed(slug, true, { ...deps, now: day(1) });
  return slug;
}

describe("contact steps", () => {
  it("go first → reminder after 3 whole days → call → stop", () => {
    const p: Pipeline = { contacts: [] };
    expect(nextStep(p)).toEqual({ kind: "first" });
    p.contacts.push({ kind: "first", channel: "viber", at: day(1).toISOString() });
    const reminder = nextStep(p)!;
    expect(reminder.kind).toBe("followup");
    expect(isDue(reminder, day(3, 23))).toBe(false);
    expect(isDue(reminder, day(4, 8))).toBe(true);
    p.contacts.push({ kind: "followup", channel: "viber", at: day(4).toISOString() });
    expect(nextStep(p)!.kind).toBe("call");
    p.contacts.push({ kind: "call", channel: "call", at: day(7).toISOString() });
    expect(nextStep(p)).toBeUndefined();
  });

  it("stop after any outcome, and an opt-out outranks everything", () => {
    expect(nextStep({ contacts: [], outcome: "replied" })).toBeUndefined();
    expect(pipelineStatus({ contacts: [], outcome: "won" }, { reviewed: true, doNotContact: true })).toBe("do_not_contact");
    expect(pipelineStatus({ contacts: [] }, { reviewed: true, doNotContact: false })).toBe("reviewed");
  });

  it("are recorded only after review, in order and on time", async () => {
    const { slug } = await createPreviewSite(input, { ...deps, now: day(1) });
    await expect(recordContact(slug, "first", "viber", { ...deps, now: day(1) })).rejects.toThrow(/Review/);
    await writeSiteOutreach(slug, deps);
    await setSiteReviewed(slug, true, deps);
    await expect(recordContact(slug, "followup", "viber", { ...deps, now: day(1) })).rejects.toThrow(/next step/);
    await recordContact(slug, "first", "viber", { ...deps, now: day(1) });
    await expect(recordContact(slug, "first", "viber", { ...deps, now: day(9) })).rejects.toThrow(/next step/);
    await expect(recordContact(slug, "followup", "viber", { ...deps, now: day(2) })).rejects.toThrow(/next step/);
    expect((await recordContact(slug, "followup", "sms", { ...deps, now: day(4) })).pipeline.contacts).toHaveLength(2);
    expect((await undoLastContact(slug, deps)).pipeline.contacts).toHaveLength(1);
  });

  it("survive generating the site again", async () => {
    const slug = await reviewedSite();
    await recordContact(slug, "first", "viber", { ...deps, now: day(1) });
    await updatePipeline(slug, { outcome: "won", notes: " Kliči popoldne ", dealValue: "1.290,50" }, deps);
    const again = await createPreviewSite(input, deps);
    expect(again.pipeline).toMatchObject({ outcome: "won", notes: "Kliči popoldne", dealValue: { cents: 129050, currency: "EUR" } });
    expect(again.pipeline.contacts).toHaveLength(1);
  });
});

describe("do-not-contact", () => {
  it("blocks site creation, edits, review, messages and recording", async () => {
    const slug = await reviewedSite();
    await blockSite(slug, "STOP", deps);
    const blocked = /do-not-contact/;
    await expect(createPreviewSite(input, deps)).rejects.toThrow(blocked);
    await expect(editPreviewSite(slug, "modra barva", deps)).rejects.toThrow(blocked);
    await expect(writeSiteOutreach(slug, deps)).rejects.toThrow(blocked);
    await expect(setSiteReviewed(slug, true, deps)).rejects.toThrow(blocked);
    await expect(recordContact(slug, "first", "viber", deps)).rejects.toThrow(blocked);
  });

  it("blocks by phone under another listing, and skips the business in searches", async () => {
    const query = { trade: "frizer", city: "Maribor", country: "SI" } as const;
    const lead = (await findProspects(query, deps)).leads.find((l) => l.classification.phoneE164)!;
    await blockContact(lead.classification.phoneE164!, "", deps);
    const after = await findProspects(query, deps);
    expect(after.leads.some((l) => l.classification.phoneE164 === lead.classification.phoneE164)).toBe(false);
    const skipped = after.skipped.find((l) => l.prospect.mapsPlaceId === lead.prospect.mapsPlaceId)!;
    expect(skipped).toMatchObject({ classification: { label: "do_not_contact", channels: [] }, score: { score: null } });
  });

  it("matches national phone formats and any email case, and rejects junk", async () => {
    await blockContact("040 123 456", "", deps);
    await blockContact("Info@Primer.si", "", deps);
    const entries = await deps.doNotContact.entries();
    expect(matchesEntry(entries, { phone: "+38640123456" })).toBe(true);
    expect(matchesEntry(entries, { email: "INFO@primer.si" })).toBe(true);
    expect(matchesEntry(entries, {})).toBe(false);
    await expect(blockContact("abc", "", deps)).rejects.toThrow(/valid/);
  });

  it("keeps every entry when several arrive at once", async () => {
    await Promise.all(["a", "b", "c"].map((n) => blockContact(`${n}@primer.si`, "", deps)));
    expect(await deps.doNotContact.entries()).toHaveLength(3);
  });

  it("keeps typed-in opt-outs in the real list even in demo mode, and always reads both lists", async () => {
    const before = process.env.SPLETKO_DATA_DIR;
    process.env.SPLETKO_DATA_DIR = dir;
    try {
      await blockContact("real@primer.si", "");
      await doNotContactList("mock").add([{ email: "demo@primer.si" }]);
      const real = await fileDoNotContactList(join(dir, "do-not-contact.json")).entries();
      expect(real.map((e) => e.email)).toEqual(["real@primer.si"]);
      expect(await doNotContactList().entries()).toHaveLength(2);
    } finally {
      process.env.SPLETKO_DATA_DIR = before;
    }
  });

  it("fails closed when the list is damaged", async () => {
    await writeFile(join(dir, "dnc.json"), "{oops");
    await expect(createPreviewSite(input, deps)).rejects.toThrow();
    await expect(findProspects({ trade: "frizer", city: "Maribor", country: "SI" }, deps)).rejects.toThrow();
  });
});

describe("preview views", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Mobile/15E148 Safari/604";
  const req = (ua: string, path = "", headers = {}) => new Request(`http://x.test/preview/a${path}`, { headers: { "user-agent": ua, ...headers } });

  it("count people, not link-preview programs, yourself or clicks inside the preview", () => {
    expect(viewDevice(req(IPHONE))).toBe("mobile");
    expect(viewDevice(req("Mozilla/5.0 (Windows NT 10.0) Chrome/140"))).toBe("desktop");
    expect(viewDevice(req("WhatsApp/2.24 A"))).toBeUndefined();
    expect(viewDevice(req("Mozilla/5.0 (compatible; Googlebot/2.1)"))).toBeUndefined();
    expect(viewDevice(req(IPHONE, "?own"))).toBeUndefined();
    expect(viewDevice(req(IPHONE, "", { "sec-fetch-site": "same-origin" }))).toBeUndefined();
  });

  it("are stored as time and device only", async () => {
    const { slug } = await createPreviewSite(input, deps);
    await deps.store.addView(slug, { at: day(2).toISOString(), device: "mobile" });
    expect(await deps.store.getViews(slug)).toEqual([{ at: day(2).toISOString(), device: "mobile" }]);
    expect(await deps.store.list()).toHaveLength(1);
  });
});

it("parses euro amounts", () => {
  expect([parseEuros("390"), parseEuros("390,5 €"), parseEuros("1.290,00"), parseEuros(" ")]).toEqual([39000, 39050, 129000, undefined]);
  expect(() => parseEuros("3.9")).toThrow();
  expect(() => parseEuros("-5")).toThrow();
});
