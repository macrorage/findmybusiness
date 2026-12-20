/**
 * Outreach writer (PRODUCT §5.6, docs/SALES.md). Writes messages; the HUMAN sends them, one by one.
 * Nothing in here sends anything, and nothing ever should (AGENTS.md §4).
 *
 * The AI writes the sentences. Code adds the link, the sender and the opt-out line, so they can't
 * be missing or wrong.
 */
import { z } from "zod";
import { fmt } from "@/i18n";
import { generateObject, hasMockResponder, loadPrompt, setMockResponder } from "@/lib/ai";
import { analysePhone, type Classification } from "@/lib/classify";
import { getEnv } from "@/lib/env";
import { LANGUAGE_NAMES } from "@/lib/sitegen/generate";
import type { SiteContent } from "@/lib/sitegen/schema";
import type { SiteLanguage } from "@/lib/sitegen/strings";
import { getTrade, tradeLabel } from "@/lib/trades";
import type { ContactOption } from "./links";
import { mockOutreach } from "./mock";
import { OBJECTIONS, OUTREACH_STRINGS, type Objection } from "./strings";

export { OBJECTIONS, type Objection } from "./strings";

const line = (max: number) => z.string().min(5).max(max).refine((s) => !/[\r\n]/.test(s), "one paragraph, no line breaks");

export const OutreachPartsSchema = z.object({
  opening: line(240),
  proposal: line(200),
  closing: line(200),
  followUp: line(300),
  emailSubject: line(70),
  callScript: z.array(line(250)).min(3).max(5),
});
export type OutreachParts = z.infer<typeof OutreachPartsSchema>;

/** Where the business was online when the site was made, as far as the listing shows. */
export const OnlineSchema = z.object({
  kind: z.enum(["none", "social", "own_site", "unknown"]),
  name: z.string().optional(),
});
export type Online = z.infer<typeof OnlineSchema>;

const PLATFORM_NAMES: Record<string, string> = {
  "facebook.com": "Facebook", "fb.com": "Facebook", "fb.me": "Facebook", "instagram.com": "Instagram",
  "tiktok.com": "TikTok", "booking.com": "Booking.com", "airbnb.com": "Airbnb", "linktr.ee": "Linktree",
};

export function onlineFrom(c: Classification): Online {
  if (c.label === "needs_check") return { kind: "own_site" };
  if (c.label === "no_website") return { kind: c.reasons.some((r) => r.code === "invalid_website") ? "unknown" : "none" };
  const social = c.reasons.find((r) => r.code === "social_only");
  const name = social && PLATFORM_NAMES[social.domain];
  return name ? { kind: "social", name } : { kind: "unknown" };
}

/** What the AI sees about the business. No phone, address or review texts: it doesn't need them. */
export interface OutreachFacts {
  language: SiteLanguage;
  business: string;
  trade: string;
  city: string;
  online: Online["kind"];
  onlineName?: string;
  rating?: { value: number; count: number };
}

/** Below this a rating isn't a compliment, or says too little. */
const MIN_RATING = 4;
const MIN_REVIEWS = 5;

export function outreachFacts(c: SiteContent, online: Online): OutreachFacts {
  const lang = c.lang as SiteLanguage;
  const r = c.business.rating;
  return {
    language: lang,
    business: c.business.name,
    trade: tradeLabel(getTrade(c.trade), lang),
    city: c.business.address.city,
    online: online.kind,
    ...(online.name ? { onlineName: online.name } : {}),
    ...(r && r.value >= MIN_RATING && r.count >= MIN_REVIEWS ? { rating: r } : {}),
  };
}

export async function writeOutreach(facts: OutreachFacts, businessId?: string) {
  if (getEnv().AI_PROVIDER_MODE === "mock" && !hasMockResponder("outreach")) {
    setMockResponder("outreach", (call) =>
      mockOutreach(JSON.parse(call.prompt.match(/<business>\n([\s\S]*?)\n<\/business>/)![1]!) as OutreachFacts),
    );
  }
  const prompt = loadPrompt("outreach", {
    language_name: LANGUAGE_NAMES[facts.language],
    facts_json: JSON.stringify(facts, null, 2).replace(/</g, "\\u003c"),
  });
  const ai = await generateObject(
    { task: "outreach", system: prompt.system, prompt: prompt.prompt, promptVersion: prompt.version, businessId },
    OutreachPartsSchema,
  );
  return { parts: ai.data, promptVersion: prompt.version, costUsdMicros: ai.costUsdMicros };
}

// --- Sender ----------------------------------------------------------------

export interface Sender {
  name: string;
  phone: string;
  company?: string;
  regNumber?: string;
}

/** Undefined when SENDER_NAME or SENDER_PHONE is missing. Mock mode has an obviously fake sender. */
export function getSender(): Sender | undefined {
  const env = getEnv();
  if (env.SENDER_NAME && env.SENDER_PHONE) {
    return { name: env.SENDER_NAME, phone: env.SENDER_PHONE, company: env.SENDER_COMPANY, regNumber: env.SENDER_REG_NUMBER };
  }
  return env.AI_PROVIDER_MODE === "mock" ? { name: "Demo Demič", phone: "041 000 000" } : undefined;
}

// --- Messages --------------------------------------------------------------

export interface Messages {
  first: string;
  followUp: string;
  emailSubject: string;
  callScript: string[];
  replies: Record<Objection, string>;
}

export function composeMessages(parts: OutreachParts, lang: SiteLanguage, sender: Sender, previewUrl: string): Messages {
  const t = OUTREACH_STRINGS[lang];
  const signature = fmt(t.signature, { name: sender.name, phone: sender.phone });
  const who = [sender.name, sender.company, sender.regNumber].filter(Boolean).join(", ");
  return {
    first: [`${t.greeting} ${parts.opening}`, `${parts.proposal} ${previewUrl}`, parts.closing, signature, t.optOut].join("\n"),
    followUp: [`${t.greeting} ${parts.followUp} ${previewUrl}`, signature, t.optOut].join("\n"),
    emailSubject: parts.emailSubject,
    callScript: parts.callScript,
    replies: Object.fromEntries(OBJECTIONS.map((o) => [o, fmt(t.replies[o], { sender: who })])) as Record<Objection, string>,
  };
}

/** Only channels this phone number can have (PRODUCT §5.2), plus email when we know it. */
export function contactOptions(c: SiteContent): ContactOption[] {
  const phone = analysePhone(c.business.phone, c.business.address.country);
  const options: ContactOption[] = phone.e164 ? phone.channels.map((channel) => ({ channel, target: phone.e164! })) : [];
  if (c.business.email) options.push({ channel: "email", target: c.business.email });
  return options;
}

// --- Checks ----------------------------------------------------------------

export type OutreachIssueCode = "contact_in_text" | "invented_number" | "pressure" | "placeholder" | "gendered" | "local_link" | "outdated_preview" | "demo_site";
export interface OutreachIssue {
  code: OutreachIssueCode;
  severity: "error" | "warning";
  detail: string;
}

/** "sem videl", "sam vam pripremila", "vidio sam": past forms that give away the sender's gender. */
const GENDERED =
  /(?<!\p{L})(?:(?:sem|sam)\s+(?:(?:se|si|vam|vas|ga|jo|ju)\s+)*\p{L}+(?:el|il|al|la|io|ao|eo)|\p{L}+(?:el|il|al|la|io|ao|eo)\s+(?:sem|sam))(?!\p{L})/iu;

const PRESSURE =
  /popust|akcij|samo danes|samo še|zadnja priložnost|garantir|zagotovljen|samo danas|posljednja prilika|jamčim|discount|only today|last chance|guarantee|limited|[€%]/i;

/** The AI's sentences against the rules in docs/SALES.md §2. */
export function checkOutreach(parts: OutreachParts, facts: OutreachFacts): OutreachIssue[] {
  const issues: OutreachIssue[] = [];
  const add = (code: OutreachIssueCode, detail: string) => issues.push({ code, severity: "error", detail: detail.slice(0, 120) });
  const known = new Set<string>(
    facts.rating ? [String(facts.rating.value), facts.rating.value.toFixed(1), String(facts.rating.count)] : [],
  );
  for (const text of [parts.opening, parts.proposal, parts.closing, parts.followUp, parts.emailSubject, ...parts.callScript]) {
    const own = text.replaceAll(facts.business, "");
    if (/\{\{|\}\}|\[|\bTODO\b|lorem/i.test(own)) add("placeholder", text);
    if (/@|https?:|www\.|\d[\d\s/()-]{6,}\d/i.test(own)) add("contact_in_text", text);
    else if ((own.match(/\d+(?:[.,]\d+)?/g) ?? []).some((n) => !known.has(n.replace(",", ".")) && !known.has(n.replace(/[.,]/g, "")))) {
      add("invented_number", text);
    }
    if (PRESSURE.test(own)) add("pressure", text);
    // A wrong form is awkward, not unlawful: point it out and let the human fix it.
    if (GENDERED.test(own)) issues.push({ code: "gendered", severity: "warning", detail: text.slice(0, 120) });
  }
  return issues;
}

export function isLocalUrl(url: string): boolean {
  const { hostname } = new URL(url);
  return hostname === "localhost" || hostname.endsWith(".localhost") || /^(127\.|10\.|192\.168\.|\[)/.test(hostname);
}

