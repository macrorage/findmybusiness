/**
 * Plain-language site edits (PRODUCT §5.5): "make it blue", "add a price list".
 * The AI returns a patch, never the whole site. Code applies it and refuses any fact (price, phone,
 * hours, company details) that the human didn't write in the instruction.
 */
import { z } from "zod";
import { getUiLocale } from "@/i18n";
import { generateObject, hasMockResponder, loadPrompt, setMockResponder } from "@/lib/ai";
import { analysePhone } from "@/lib/classify";
import { getEnv } from "@/lib/env";
import { formatAddress, LANGUAGE_NAMES } from "./generate";
import { mockSiteEdit } from "./mock-edit";
import {
  CtaKindSchema,
  OpeningHoursSchema,
  PriceListSchema,
  SiteContentSchema,
  SiteCopySchema,
  type PriceList,
  type SiteContent,
} from "./schema";
import { siteStrings, type SiteLanguage } from "./strings";
import { PALETTE_DESCRIPTIONS } from "./themes";

export const MAX_INSTRUCTION = 2000;
const PALETTE_IDS = Object.keys(PALETTE_DESCRIPTIONS) as [keyof typeof PALETTE_DESCRIPTIONS, ...(keyof typeof PALETTE_DESCRIPTIONS)[]];

export const SiteEditSchema = z.object({
  palette: z.enum(PALETTE_IDS).optional(),
  copy: SiteCopySchema.pick({ seo: true, hero: true, services: true, about: true }).partial().optional(),
  priceList: PriceListSchema.optional(),
  hours: OpeningHoursSchema.optional(),
  channels: z.array(CtaKindSchema.exclude(["form"])).min(1).optional().describe("Contact buttons to show"),
  primaryCta: CtaKindSchema.exclude(["form"]).optional(),
  facts: z
    .object({
      phone: z.string(),
      email: z.string(),
      street: z.string(),
      postalCode: z.string(),
      companyName: z.string(),
      legalForm: z.string(),
      regNumber: z.string(),
      vatId: z.string(),
    })
    .partial()
    .optional(),
  notDone: z.string().max(300).optional(),
});
export type SiteEdit = z.infer<typeof SiteEditSchema>;

export const EDIT_PARTS = [
  "palette", "seo", "hero", "services", "about", "priceList", "hours", "channels",
  "phone", "email", "street", "postalCode", "companyName", "legalForm", "regNumber", "vatId",
] as const;
export type EditPart = (typeof EDIT_PARTS)[number];

/** What happened, worked out by comparing versions in code, not taken from the AI's word. */
export const EditReportSchema = z.object({
  instruction: z.string(),
  changed: z.array(z.enum(EDIT_PARTS)),
  /** Refused: the value isn't in the instruction, or isn't valid. */
  rejected: z.array(z.enum(EDIT_PARTS)),
  notDone: z.string().optional(),
});
export type EditReport = z.infer<typeof EditReportSchema>;

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const digitGroups = (s: string): string[] => s.match(/\d+/g) ?? [];

/** Is every number in `price` written in the instruction, or already in the same item's price? */
function priceIsBacked(item: PriceList[number], instruction: string, current: PriceList): boolean {
  if (current.some((p) => p.name === item.name && p.price === item.price)) return true;
  const known = new Set(digitGroups(instruction));
  return digitGroups(item.price).every((n) => known.has(n) || (n === "00" && /[.,]00/.test(item.price)));
}

/** "8-16" backs 08:00–16:00, "8–4pm" backs 16:00. Times written as words don't count. */
function timeIsBacked(time: string, instruction: string): boolean {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const known = new Set(digitGroups(instruction).map(Number));
  return (known.has(h) || (h > 12 && known.has(h - 12) && /pm/i.test(instruction))) && (m === 0 || known.has(m));
}

export function applyEdit(current: SiteContent, edit: SiteEdit, instruction: string): { content: SiteContent; report: EditReport } {
  const next = structuredClone(current);
  const rejected = new Set<EditPart>();
  const { business, legal } = next;

  if (edit.palette) next.theme.palette = edit.palette;
  if (edit.copy) Object.assign(next.copy, Object.fromEntries(Object.entries(edit.copy).filter(([, v]) => v !== undefined)));

  if (edit.priceList) {
    const before = current.priceList ?? [];
    if (edit.priceList.every((p) => priceIsBacked(p, instruction, before))) {
      next.priceList = edit.priceList.length > 0 ? edit.priceList : undefined;
    } else rejected.add("priceList");
  }

  if (edit.hours) {
    const kept = new Set(current.business.hours.map((h) => `${h.opens}-${h.closes}`));
    const ok = edit.hours.every(
      (h) => kept.has(`${h.opens}-${h.closes}`) || (timeIsBacked(h.opens, instruction) && timeIsBacked(h.closes, instruction)),
    );
    if (ok) business.hours = edit.hours;
    else rejected.add("hours");
  }

  const oldAddress = formatAddress(business.address);
  for (const [key, raw] of Object.entries(edit.facts ?? {}) as [keyof NonNullable<SiteEdit["facts"]>, string | undefined][]) {
    const value = raw?.trim();
    if (!value) continue;
    if (key === "phone") {
      const phone = analysePhone(value, business.address.country);
      // Compare without the country code: "041 …" and "+386 41 …" are the same number.
      if (!phone.e164 || !squash(instruction).includes(phone.e164.slice(-8))) {
        rejected.add("phone");
        continue;
      }
      if (!legal.phone || legal.phone === business.phone) legal.phone = phone.e164;
      business.phone = phone.e164;
      // A landline can't be on Viber or WhatsApp.
      if (phone.type !== "mobile") next.contact.channels = next.contact.channels.filter((c) => c !== "viber" && c !== "whatsapp");
    } else if (key === "email" ? !instruction.toLowerCase().includes(value.toLowerCase()) : !squash(value) || !squash(instruction).includes(squash(value))) {
      rejected.add(key);
    } else if (key === "email") {
      if (!z.email().safeParse(value).success) rejected.add("email");
      else {
        if (!legal.email || legal.email === business.email) legal.email = value;
        business.email = value;
      }
    } else if (key === "street" || key === "postalCode") {
      business.address[key] = value;
    } else {
      legal[key] = value;
    }
  }
  if (legal.address === oldAddress) legal.address = formatAddress(business.address);

  if (edit.channels) {
    const mobile = analysePhone(business.phone, business.address.country).type === "mobile";
    const usable = [...new Set(edit.channels)].filter((c) => (c === "email" ? business.email : c === "call" ? business.phone : mobile));
    if (usable.length < new Set(edit.channels).size) rejected.add("channels");
    if (usable.length > 0) next.contact.channels = usable;
  }
  if (next.contact.channels.length === 0) next.contact.channels = ["call"];
  const wanted = edit.primaryCta ?? next.primaryCta;
  next.primaryCta = next.contact.channels.includes(wanted) ? wanted : next.contact.channels[0]!;
  if (edit.primaryCta && next.primaryCta !== edit.primaryCta) rejected.add("channels");
  // Never leave "Call us" on a Viber button.
  if (next.primaryCta !== current.primaryCta && next.copy.hero.ctaLabel === current.copy.hero.ctaLabel) {
    next.copy.hero = { ...next.copy.hero, ctaLabel: siteStrings(next.lang).channels[next.primaryCta] };
  }

  const content = SiteContentSchema.parse(next);
  return {
    content,
    report: {
      instruction,
      changed: changedParts(current, content),
      rejected: [...rejected],
      ...(edit.notDone?.trim() ? { notDone: edit.notDone.trim() } : {}),
    },
  };
}

function changedParts(a: SiteContent, b: SiteContent): EditPart[] {
  const pick: Record<EditPart, (c: SiteContent) => unknown> = {
    palette: (c) => c.theme.palette,
    seo: (c) => c.copy.seo,
    hero: (c) => c.copy.hero,
    services: (c) => c.copy.services,
    about: (c) => c.copy.about,
    priceList: (c) => c.priceList,
    hours: (c) => c.business.hours,
    channels: (c) => [c.contact.channels, c.primaryCta],
    phone: (c) => c.business.phone,
    email: (c) => c.business.email,
    street: (c) => c.business.address.street,
    postalCode: (c) => c.business.address.postalCode,
    companyName: (c) => c.legal.companyName,
    legalForm: (c) => c.legal.legalForm,
    regNumber: (c) => c.legal.regNumber,
    vatId: (c) => c.legal.vatId,
  };
  return EDIT_PARTS.filter((part) => JSON.stringify(pick[part](a)) !== JSON.stringify(pick[part](b)));
}

/** The editable part of a site. Reviews (other people's words and names) stay out of the prompt. */
function editableView(c: SiteContent) {
  const { seo, hero, services, about } = c.copy;
  return {
    businessName: c.business.name,
    palette: c.theme.palette,
    copy: { seo, hero, services, about },
    priceList: c.priceList ?? [],
    hours: c.business.hours,
    channels: c.contact.channels,
    primaryCta: c.primaryCta,
    facts: {
      phone: c.business.phone,
      email: c.business.email,
      street: c.business.address.street,
      postalCode: c.business.address.postalCode,
      companyName: c.legal.companyName,
      legalForm: c.legal.legalForm,
      regNumber: c.legal.regNumber,
      vatId: c.legal.vatId,
    },
  };
}

export async function editSite(current: SiteContent, rawInstruction: string, businessId?: string) {
  const instruction = rawInstruction.trim();
  if (instruction.length < 3 || instruction.length > MAX_INSTRUCTION) throw new Error(`3–${MAX_INSTRUCTION} characters, please`);

  if (getEnv().AI_PROVIDER_MODE === "mock" && !hasMockResponder("site_edit")) {
    setMockResponder("site_edit", (call) => mockSiteEdit(call.prompt));
  }
  const prompt = loadPrompt("site_edit", {
    language_name: LANGUAGE_NAMES[current.lang as SiteLanguage],
    ui_language_name: LANGUAGE_NAMES[getUiLocale()],
    site_json: JSON.stringify(editableView(current), null, 2).replace(/</g, "\\u003c"),
    palettes: Object.entries(PALETTE_DESCRIPTIONS).map(([id, text]) => `- ${id}: ${text}`).join("\n"),
    instruction,
  });
  const ai = await generateObject(
    { task: "site_edit", system: prompt.system, prompt: prompt.prompt, promptVersion: prompt.version, businessId },
    SiteEditSchema,
  );
  return { ...applyEdit(current, ai.data, instruction), costUsdMicros: ai.costUsdMicros };
}
