/**
 * Business listing → SiteContent (PRODUCT §5.5). The AI writes the copy; every fact (name, phone,
 * address, hours, reviews, legal details) is copied from the listing in code, or left out.
 */
import { generateObject, hasMockResponder, loadPrompt, setMockResponder } from "@/lib/ai";
import { analysePhone } from "@/lib/classify";
import { getEnv } from "@/lib/env";
import type { Prospect } from "@/lib/prospect";
import { getTrade, tradeLabel, type TradeConfig } from "@/lib/trades";
import { mockSiteCopy } from "./mock-copy";
import {
  SiteContentSchema,
  SiteCopySchema,
  type BusinessFacts,
  type CtaKind,
  type Language,
  type Legal,
  type SiteContent,
} from "./schema";
import { SITE_LANGUAGES, type SiteLanguage } from "./strings";
import { pickTheme } from "./themes";

/** The listing can't become a site (no contact channel, no city, unsupported language). */
export class SiteGenInputError extends Error {}

/** What the AI sees. Sent as JSON inside the prompt, so keep it small and free of personal data. */
export interface SiteCopyInput {
  language: SiteLanguage;
  name: string;
  trade: string;
  templateGroup: TradeConfig["templateGroup"];
  city: string;
  ctaKind: CtaKind;
  suggestedServices: string[];
  /** Review texts without author names: hints about what customers value. */
  reviewTexts: string[];
}

export interface GenerateSiteInput {
  prospect: Prospect;
  tradeId: string;
  language?: Language;
  /** Registry data, when known. Without it the impressum shows the listing's name and address. */
  legal?: Legal;
  businessId?: string;
}

export interface GenerateSiteResult {
  content: SiteContent;
  promptVersion: string;
  model: string;
  costUsdMicros: number;
}

const COUNTRY_LANGUAGE: Record<string, SiteLanguage> = { SI: "sl", HR: "hr" };
export const LANGUAGE_NAMES: Record<SiteLanguage, string> = { sl: "Slovenian", hr: "Croatian", en: "English" };
const MIN_SHOWN_RATING = 4;

/** The local language of a country, or undefined when we have no site texts for it yet. */
export function siteLanguageFor(country: string): SiteLanguage | undefined {
  return COUNTRY_LANGUAGE[country];
}

/** Split "Ulica 12, 2000 Maribor" into parts. Only returns what is really there. */
export function parseAddress(p: Prospect): BusinessFacts["address"] | undefined {
  const line = p.address?.trim();
  const postal = line?.match(/(?:^|[\s,])(\d{4,5})\s+([\p{L}][\p{L}\s.'-]*)/u);
  const city = p.city ?? postal?.[2]?.trim();
  if (!city) return undefined;
  const first = line?.split(",")[0]?.trim();
  // A single-part line or one that starts with the postal code has no street.
  const street = p.street ?? (line?.includes(",") && first && !/^\d{4,5}\s/.test(first) && first !== city ? first : undefined);
  const postalCode = p.postalCode ?? postal?.[1];
  return { city, country: p.country, ...(street ? { street } : {}), ...(postalCode ? { postalCode } : {}) };
}

export function formatAddress(a: BusinessFacts["address"]): string {
  return [a.street, [a.postalCode, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

/** Quoted word for word or not at all: long reviews are left out, never shortened. */
export function toSiteReviews(reviews: Prospect["reviews"], lang: string): SiteContent["reviews"] {
  return reviews
    .filter((r) => r.rating >= MIN_SHOWN_RATING && r.text.trim().length > 0 && r.text.length <= 400 && r.author.length <= 60)
    .slice(0, 6)
    .map((r) => ({
      author: r.author,
      rating: r.rating,
      text: r.text.trim(),
      source: "google",
      date: r.date,
      lang: r.lang && r.lang !== lang ? r.lang : undefined,
    }));
}

export async function generateSite(input: GenerateSiteInput): Promise<GenerateSiteResult> {
  const { prospect } = input;
  const trade = getTrade(input.tradeId);
  const language = input.language ?? siteLanguageFor(prospect.country);
  if (!language || !(SITE_LANGUAGES as readonly string[]).includes(language)) {
    throw new SiteGenInputError(`No site texts for ${language ?? `country ${prospect.country}`} yet`);
  }
  const lang = language as SiteLanguage;

  const address = parseAddress(prospect);
  if (!address) throw new SiteGenInputError("The listing has no city");

  const phone = analysePhone(prospect.phone, prospect.country);
  if (!phone.e164) throw new SiteGenInputError("The listing has no valid phone number");
  // "call" first: it works for every number. The form needs a backend (Phase 4), so it's never the CTA yet.
  const contactChannels: CtaKind[] = ["call", ...phone.channels.filter((c) => c !== "call" && c !== "sms")];
  const primaryCta = contactChannels.includes(trade.primaryCta) ? trade.primaryCta : contactChannels[0]!;

  const copyInput: SiteCopyInput = {
    language: lang,
    name: prospect.name,
    trade: tradeLabel(trade, lang),
    templateGroup: trade.templateGroup,
    city: address.city,
    ctaKind: primaryCta,
    suggestedServices: trade.defaultServices[lang] ?? trade.defaultServices.en ?? [],
    reviewTexts: prospect.reviews.filter((r) => r.text.trim()).slice(0, 5).map((r) => r.text.slice(0, 400)),
  };

  if (getEnv().AI_PROVIDER_MODE === "mock" && !hasMockResponder("site_content")) {
    setMockResponder("site_content", (call) => mockSiteCopy(readCopyInput(call.prompt)));
  }
  const prompt = loadPrompt("site_content", {
    language_name: LANGUAGE_NAMES[lang],
    // "<" escaped so listing text can't close the <business> block.
    business_json: JSON.stringify(copyInput, null, 2).replace(/</g, "\\u003c"),
    cta_kind: primaryCta,
    gallery_count: 0,
  });
  const ai = await generateObject(
    {
      task: "site_content",
      system: prompt.system,
      prompt: prompt.prompt,
      promptVersion: prompt.version,
      businessId: input.businessId,
    },
    SiteCopySchema,
  );

  const content = SiteContentSchema.parse({
    schemaVersion: 1,
    lang,
    trade: trade.id,
    template: trade.templateGroup,
    theme: pickTheme(trade.templateGroup, prospect.mapsPlaceId),
    business: {
      name: prospect.name,
      phone: phone.e164,
      mapsPlaceId: prospect.source === "fixture" ? undefined : prospect.mapsPlaceId,
      address,
      geo: prospect.lat !== undefined && prospect.lng !== undefined ? { lat: prospect.lat, lng: prospect.lng } : undefined,
      hours: prospect.hours ?? [],
      rating:
        prospect.rating !== undefined && prospect.reviewCount
          ? { value: prospect.rating, count: prospect.reviewCount }
          : undefined,
    },
    legal: input.legal ?? { companyName: prospect.name, address: formatAddress(address), phone: phone.e164 },
    copy: { ...ai.data, galleryAlts: [] },
    primaryCta,
    reviews: toSiteReviews(prospect.reviews, lang),
    gallery: [],
    bookingDemo: trade.booking || undefined,
    contact: { formEnabled: false, channels: contactChannels, showMap: true },
  } satisfies SiteContent);

  return { content, promptVersion: prompt.version, model: ai.model, costUsdMicros: ai.costUsdMicros };
}

/** The mock provider only gets the prompt text, so read the input back from it. */
function readCopyInput(prompt: string): SiteCopyInput {
  const json = prompt.match(/<business>\n([\s\S]*?)\n<\/business>/)?.[1];
  if (!json) throw new Error("site_content prompt has no <business> block");
  return JSON.parse(json) as SiteCopyInput;
}
