import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { resetMockResponders, setMockResponder, type ProviderCall } from "@/lib/ai";
import { checkSite, generateSite, renderSite } from "@/lib/sitegen";
import { createPreviewSite, editPreviewSite, undoPreviewSite } from "@/lib/sitegen/create";
import { applyEdit, editSite, SiteEditSchema, type SiteEdit } from "@/lib/sitegen/edit";
import type { SiteContent } from "@/lib/sitegen/schema";
import { fileSiteStore } from "@/lib/sitegen/store";
import { loadGoldenSet } from "../golden/golden";

const g01 = loadGoldenSet()[0]!;
const input = { prospect: g01.prospect, tradeId: g01.trade, legal: g01.legal };
let site: SiteContent;
beforeAll(async () => void ({ content: site } = await generateSite(input)));
afterEach(() => resetMockResponders());

const apply = (edit: SiteEdit, instruction: string, from = site) => applyEdit(from, edit, instruction);

describe("applyEdit", () => {
  it("changes only what the patch names, and reports it", () => {
    const { content, report } = apply({ palette: "kombi" }, "naj bo modra");
    expect(content).toEqual({ ...site, theme: { ...site.theme, palette: "kombi" } });
    expect(report).toMatchObject({ changed: ["palette"], rejected: [] });
  });

  it("accepts prices from the instruction and refuses invented ones", () => {
    const ask = "Dodaj cenik: striženje 15 €, barvanje od 40,50 €";
    const good = apply({ priceList: [{ name: "Striženje", price: "15 €" }, { name: "Barvanje", price: "od 40,50 €" }] }, ask);
    expect(good.report.changed).toEqual(["priceList"]);
    const bad = apply({ priceList: [{ name: "Striženje", price: "15 €" }, { name: "Feniranje", price: "20 €" }] }, ask);
    expect(bad.content.priceList).toBeUndefined();
    expect(bad.report.rejected).toEqual(["priceList"]);
    // Existing items stay valid without being repeated; an empty list removes the section.
    const more = apply({ priceList: [...good.content.priceList!, { name: "Feniranje", price: "20 €" }] }, "dodaj feniranje 20 €", good.content);
    expect(more.content.priceList).toHaveLength(3);
    expect(apply({ priceList: [] }, "odstrani cenik", good.content).content.priceList).toBeUndefined();
  });

  it("checks hours against the instruction", () => {
    const hours = [{ day: "mon" as const, opens: "09:00", closes: "17:30" }];
    expect(apply({ hours }, "v ponedeljek 9-17.30").content.business.hours).toEqual(hours);
    expect(apply({ hours }, "v ponedeljek od 9 naprej").report.rejected).toEqual(["hours"]);
  });

  it("checks facts and keeps the company details in step", () => {
    const { content, report } = apply(
      { facts: { phone: "+38631000555", email: "info@lasja.example", regNumber: "1234567", vatId: "SI99999999" } },
      "Nova številka je 031 000 555, mail info@lasja.example, matična 1234567",
    );
    expect(content.business).toMatchObject({ phone: "+38631000555", email: "info@lasja.example" });
    expect(content.legal).toMatchObject({ phone: "+38631000555", email: "info@lasja.example", regNumber: "1234567" });
    expect(content.legal.vatId).toBeUndefined();
    expect(report.rejected).toEqual(["vatId"]);
  });

  it("updates the registered address only when it was the same one", () => {
    const edit = { facts: { street: "Nova ulica 3" } };
    expect(apply(edit, "naslov je Nova ulica 3").content.legal.address).toBe("Nova ulica 3, 2000 Maribor");
    const other = { ...site, legal: { ...site.legal, address: "Drugje 1, 1000 Ljubljana" } };
    expect(apply(edit, "naslov je Nova ulica 3", other).content.legal.address).toBe("Drugje 1, 1000 Ljubljana");
  });

  it("never leaves a button without a working channel or with the wrong label", () => {
    const viber = apply({ channels: ["viber"] }, "samo viber").content;
    expect(viber.primaryCta).toBe("viber");
    expect(viber.copy.hero.ctaLabel).toBe("Viber");
    expect(apply({ channels: ["email"] }, "samo e-pošta").report.rejected).toEqual(["channels"]);
    const landline = apply({ facts: { phone: "02 230 00 11" } }, "telefon 02 230 00 11", viber).content;
    expect(landline.contact.channels).toEqual(["call"]);
    expect(landline.primaryCta).toBe("call");
  });
});

describe("editSite", () => {
  it("works in mock mode: colour and price list in one go", async () => {
    const { content, report } = await editSite(site, "Naj bo modra in dodaj cenik: Striženje 15 €, Barvanje od 40,50 €");
    expect(report.changed).toEqual(["palette", "priceList"]);
    expect(content.priceList).toEqual([{ name: "Striženje", price: "15 €" }, { name: "Barvanje", price: "od 40,50 €" }]);
    const bundle = renderSite(content, { mode: "production" });
    expect(bundle.get("index.html")!.body).toContain("od 40,50 €");
    expect(checkSite(content, bundle)).toEqual([]);
  });

  it("says so when it can't do something", async () => {
    const { report } = await editSite(site, "dodaj video");
    expect(report.changed).toEqual([]);
    expect(report.notDone).toBeTruthy();
  });

  it("keeps reviews out of the prompt", async () => {
    let call: ProviderCall | undefined;
    setMockResponder("site_edit", (c) => ((call = c), {}));
    await editSite(site, "naj bo modra");
    expect(call!.prompt).not.toContain("Maja K.");
    expect(call!.prompt).toContain("kombi: strong blue");
  });

  it("has a schema Claude accepts", () => {
    expect((betaZodOutputFormat(SiteEditSchema) as { type: string }).type).toBe("json_schema");
  });
});

describe("stored edits", () => {
  it("can be undone, also after generating the site again", async () => {
    const dir = await mkdtemp(join(tmpdir(), "spletko-"));
    try {
      const deps = { store: fileSiteStore(dir), ogImage: async () => Buffer.from("png") };
      const made = await createPreviewSite(input, deps);
      const edited = await editPreviewSite(made.slug, "naj bo črna", deps);
      expect(edited.content.theme.palette).toBe("grafit");
      const again = await createPreviewSite(input, deps);
      expect(again.content.theme.palette).toBe(made.content.theme.palette);
      expect((await undoPreviewSite(made.slug, deps)).content.theme.palette).toBe("grafit");
      const original = await undoPreviewSite(made.slug, deps);
      expect(original.content).toEqual(made.content);
      expect(original.history).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
