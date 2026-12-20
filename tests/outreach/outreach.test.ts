import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetMockResponders } from "@/lib/ai";
import { classifyProspect } from "@/lib/classify";
import {
  checkOutreach,
  composeMessages,
  contactOptions,
  getSender,
  isLocalUrl,
  onlineFrom,
  outreachFacts,
  OutreachPartsSchema,
  writeOutreach,
  type OutreachParts,
} from "@/lib/outreach";
import { contactHref } from "@/lib/outreach/links";
import { generateSite } from "@/lib/sitegen";
import { createPreviewSite, editPreviewSite, setSiteReviewed, writeSiteOutreach } from "@/lib/sitegen/create";
import type { SiteLanguage } from "@/lib/sitegen/strings";
import { fileSiteStore } from "@/lib/sitegen/store";
import { getTrade } from "@/lib/trades";
import { loadGoldenSet } from "../golden/golden";

const golden = loadGoldenSet();
const g01 = golden[0]!;
const sender = { name: "Ana Testna", phone: "041 000 999", company: "Testna d.o.o.", regNumber: "1234567000" };
const URL_ = "https://predogled.example/preview/salon-abc";

async function forCase(g = g01) {
  const { content } = await generateSite({ prospect: g.prospect, tradeId: g.trade, language: g.language, legal: g.legal });
  const facts = outreachFacts(content, onlineFrom(classifyProspect(g.prospect, getTrade(g.trade))));
  const { parts } = await writeOutreach(facts);
  return { content, facts, parts };
}

afterEach(() => {
  resetMockResponders();
  vi.unstubAllEnvs();
});

describe("messages", () => {
  it.each(golden.map((g) => [g.id, g] as const))("follow the sales rules for %s", async (_, g) => {
    const { content, facts, parts } = await forCase(g);
    expect(checkOutreach(parts, facts)).toEqual([]);
    const m = composeMessages(parts, content.lang as SiteLanguage, sender, URL_);
    for (const text of [m.first, m.followUp]) {
      expect(text.split("\n").length).toBeLessThanOrEqual(5);
      expect(text).toContain(URL_);
      expect(text).toContain("Ana Testna, 041 000 999");
      expect(text).toContain("STOP");
    }
    expect(m.first).toContain(content.business.name);
    expect(m.replies.who).toContain("Testna d.o.o., 1234567000");
    expect(JSON.stringify(m)).not.toMatch(/\{\w+\}|undefined/);
  });

  it("say only what the listing shows about their website", async () => {
    const opening = async (id: string) => (await forCase(golden.find((g) => g.id.startsWith(id))!)).parts.opening;
    expect(await opening("g01")).toContain("ni povezave do spletne strani");
    expect(await opening("g02")).toContain("Facebook");
    expect(await opening("g03")).not.toMatch(/ni povezave|samo povezava/); // has its own site
  });

  it("mention a rating only when it's a good one with enough reviews", async () => {
    const { content } = await forCase();
    const withRating = (value: number, count: number) =>
      outreachFacts({ ...content, business: { ...content.business, rating: { value, count } } }, { kind: "none" }).rating;
    expect(withRating(4.8, 52)).toBeDefined();
    expect(withRating(3.4, 52)).toBeUndefined();
    expect(withRating(5, 2)).toBeUndefined();
  });

  it("send the AI no phone number, address or reviewer names", async () => {
    const { facts } = await forCase();
    expect(Object.keys(facts).sort()).toEqual(["business", "city", "language", "online", "rating", "trade"]);
  });

  it("have a schema Claude accepts", () => {
    expect((betaZodOutputFormat(OutreachPartsSchema) as { type: string }).type).toBe("json_schema");
  });
});

describe("checkOutreach", () => {
  it("catches links, invented numbers and pressure", async () => {
    const { facts, parts } = await forCase();
    const codes = (change: Partial<OutreachParts>) => checkOutreach({ ...parts, ...change }, facts).map((i) => i.code);
    expect(codes({ closing: "Pišite na info@primer.si." })).toEqual(["contact_in_text"]);
    expect(codes({ closing: "Stran prinese 30 novih strank." })).toEqual(["invented_number"]);
    expect(codes({ closing: "Samo danes velja poseben popust." })).toEqual(["pressure"]);
    expect(codes({ opening: "Ocena 4,8 iz 52 mnenj je lepa." })).toEqual([]);
    for (const opening of ["Javljam Vam se jer sam vidio ocjenu.", "Pripravila sem predlog.", "Včeraj sem vam poslal predlog."]) {
      expect(codes({ opening })).toEqual(["gendered"]);
    }
    expect(codes({ opening: "Pošiljam vam predlog za vaš salon." })).toEqual([]);
  });
});

describe("contact options", () => {
  it("match the phone type and fill in what each app supports", async () => {
    const mobile = contactOptions((await forCase()).content);
    expect(mobile.map((o) => o.channel)).toEqual(["viber", "whatsapp", "sms", "call"]);
    const landline = contactOptions((await forCase(golden.find((g) => g.id.startsWith("g04"))!)).content);
    expect(landline.map((o) => o.channel)).toEqual(["call"]);

    const text = "Pozdravljeni!\nČaj & kava?";
    const href = (channel: "viber" | "whatsapp") => contactHref(mobile.find((o) => o.channel === channel)!, text, "Zadeva");
    expect(href("viber")).toBe("viber://chat?number=%2B38641000001");
    expect(new URL(href("whatsapp")).searchParams.get("text")).toBe(text);
    expect(new URL(contactHref({ channel: "email", target: "a@b.example" }, text, "Č & š")).searchParams.get("subject")).toBe("Č & š");
  });
});

describe("sender and link", () => {
  it("needs a real sender in live mode", () => {
    vi.stubEnv("SENDER_NAME", "");
    vi.stubEnv("AI_PROVIDER_MODE", "live");
    expect(getSender()).toBeUndefined();
    vi.stubEnv("SENDER_NAME", "Ana Testna");
    vi.stubEnv("SENDER_PHONE", "041 000 999");
    expect(getSender()).toMatchObject({ name: "Ana Testna" });
  });
  it("recognises links nobody else can open", () => {
    expect(["http://localhost:3123/x", "http://192.168.1.5/x", "http://127.0.0.1/x"].every(isLocalUrl)).toBe(true);
    expect(isLocalUrl(URL_)).toBe(false);
  });
});

describe("review gate", () => {
  it("needs messages first and is cleared by every change", async () => {
    const dir = await mkdtemp(join(tmpdir(), "spletko-"));
    try {
      const deps = { store: fileSiteStore(dir), ogImage: async () => Buffer.from("png") };
      const { slug, online } = await createPreviewSite({ prospect: g01.prospect, tradeId: g01.trade }, deps);
      expect(online).toEqual({ kind: "none" });
      await expect(setSiteReviewed(slug, true, deps)).rejects.toThrow();
      await writeSiteOutreach(slug, deps);
      expect((await setSiteReviewed(slug, true, deps)).reviewedAt).toBeDefined();
      const edited = await editPreviewSite(slug, "naj bo modra", deps);
      expect(edited.reviewedAt).toBeUndefined();
      expect(edited.outreach).toBeDefined();
      await setSiteReviewed(slug, true, deps);
      expect((await writeSiteOutreach(slug, deps)).reviewedAt).toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
