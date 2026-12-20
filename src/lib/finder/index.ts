/**
 * Prospect finder pipeline (PRODUCT §5.1–5.3): Maps source → classify → score → rank.
 * Website checks (src/lib/checker) are a separate step: they're slower, so `needs_check`
 * leads are listed and checked on demand.
 */
import { buildContext, classifyProspect, type Classification } from "@/lib/classify";
import { assertUnauthenticatedAllowed } from "@/lib/access";
import { getEnv } from "@/lib/env";
import { getMapsSource, SUPPORTED_COUNTRIES, type CountryCode, type MapsQuery } from "@/lib/maps";
import { doNotContactList, matchesEntry, type DoNotContactList } from "@/lib/pipeline/do-not-contact";
import type { Prospect } from "@/lib/prospect";
import { scoreLead, type LeadScore } from "@/lib/score";
import { getTrade, listTrades } from "@/lib/trades";

export interface Lead {
  prospect: Prospect;
  classification: Classification;
  score: LeadScore;
}

export interface FinderResult {
  mode: "mock" | "live";
  keyword: string;
  estimatedCostUsdMicros: number;
  costUsdMicros: number;
  /** Leads, best first. */
  leads: Lead[];
  /** Chains, closed businesses and opt-outs, with the reason they were skipped. */
  skipped: Lead[];
}

export class FinderInputError extends Error {}

export function parseFinderQuery(input: { trade?: string; city?: string; country?: string }): MapsQuery {
  const trade = input.trade?.trim();
  const city = input.city?.trim();
  const country = (input.country?.trim().toUpperCase() || "SI") as CountryCode;
  if (!trade || !listTrades().some((t) => t.id === trade)) throw new FinderInputError("Unknown trade");
  if (!city || city.length < 2 || city.length > 80) throw new FinderInputError("City must be 2–80 characters");
  if (!SUPPORTED_COUNTRIES.includes(country)) throw new FinderInputError("Unsupported country");
  return { trade, city, country };
}

export async function findProspects(query: MapsQuery, deps: { doNotContact?: DoNotContactList } = {}): Promise<FinderResult> {
  const mode = getEnv().AI_PROVIDER_MODE;
  if (mode === "live") assertUnauthenticatedAllowed("Live searches");

  // Read the list before paying for a search: if it can't be read, stop here.
  const optOuts = await (deps.doNotContact ?? doNotContactList()).entries();
  const source = getMapsSource();
  const trade = getTrade(query.trade);
  const estimatedCostUsdMicros = source.estimateCostUsdMicros(query);
  const result = await source.search(query);

  const ctx = buildContext(result.prospects);
  const all: Lead[] = result.prospects.map((prospect) => {
    let classification = classifyProspect(prospect, trade, ctx);
    if (matchesEntry(optOuts, { placeId: prospect.mapsPlaceId, phone: classification.phoneE164 })) {
      classification = { ...classification, label: "do_not_contact", reasons: [{ code: "do_not_contact" }], channels: [], isLead: false };
    }
    return { prospect, classification, score: scoreLead({ prospect, classification, trade }) };
  });

  const leads = all
    .filter((l) => l.classification.isLead)
    .sort((a, b) => (b.score.score ?? 0) - (a.score.score ?? 0) || (b.prospect.reviewCount ?? 0) - (a.prospect.reviewCount ?? 0));

  return {
    mode,
    keyword: result.keyword,
    estimatedCostUsdMicros,
    costUsdMicros: result.costUsdMicros,
    leads,
    skipped: all.filter((l) => !l.classification.isLead),
  };
}
