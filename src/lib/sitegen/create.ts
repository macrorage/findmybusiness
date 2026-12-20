/** Stored preview sites: create from a listing, edit in plain language, undo. */
import { classifyProspect } from "@/lib/classify";
import { getEnv } from "@/lib/env";
import { onlineFrom, outreachFacts, writeOutreach } from "@/lib/outreach";
import { getTrade } from "@/lib/trades";
import { renderOgImage } from "./browser";
import { editSite } from "./edit";
import { generateSite, type GenerateSiteInput } from "./generate";
import type { SiteContent } from "./schema";
import { fileSiteStore, newSlug, type SiteStore, type StoredSite } from "./store";

export const PREVIEW_DAYS = 30;
/** Versions kept for undo. */
export const MAX_HISTORY = 20;

export interface CreateSiteDeps {
  store?: SiteStore;
  ogImage?: (content: SiteContent) => Promise<Buffer>;
  now?: Date;
}

/** A missing browser must not cost the user the (paid) generated text, so failures only lose the image. */
async function tryOgImage(content: SiteContent, deps: CreateSiteDeps): Promise<Buffer | undefined> {
  try {
    return await (deps.ogImage ?? renderOgImage)(content);
  } catch (err) {
    console.error("OG image failed:", err instanceof Error ? err.message : err);
    return undefined;
  }
}

export async function createPreviewSite(input: GenerateSiteInput, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const now = deps.now ?? new Date();
  const result = await generateSite(input);
  const og = await tryOgImage(result.content, deps);

  const existing = await store.findByPlaceId(input.prospect.mapsPlaceId);
  const site: StoredSite = {
    slug: existing?.slug ?? newSlug(input.prospect.name),
    placeId: input.prospect.mapsPlaceId,
    mode: getEnv().AI_PROVIDER_MODE,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PREVIEW_DAYS * 86_400_000).toISOString(),
    content: result.content,
    promptVersion: result.promptVersion,
    model: result.model,
    costUsdMicros: result.costUsdMicros,
    hasOgImage: og !== undefined,
    // Generating again must not silently throw away edits: the old version stays one undo away.
    online: onlineFrom(classifyProspect(input.prospect, getTrade(input.tradeId))),
    history: existing ? [...existing.history, existing.content].slice(-MAX_HISTORY) : [],
  };
  await store.save(site, og);
  return site;
}

async function mustGet(store: SiteStore, slug: string): Promise<StoredSite> {
  const site = await store.get(slug);
  if (!site) throw new Error("Site not found");
  return site;
}

export async function editPreviewSite(slug: string, instruction: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  const { content, report, costUsdMicros } = await editSite(site.content, instruction);
  const next: StoredSite = { ...site, costUsdMicros: site.costUsdMicros + costUsdMicros, lastEdit: report };
  if (report.changed.length === 0) {
    await store.save(next);
    return next;
  }
  const og = await tryOgImage(content, deps);
  Object.assign(next, {
    content,
    history: [...site.history, site.content].slice(-MAX_HISTORY),
    updatedAt: (deps.now ?? new Date()).toISOString(),
    hasOgImage: og !== undefined,
    reviewedAt: undefined,
  } satisfies Partial<StoredSite>);
  await store.save(next, og);
  return next;
}

export async function undoPreviewSite(slug: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  const previous = site.history.at(-1);
  if (!previous) return site;
  const og = await tryOgImage(previous, deps);
  const next: StoredSite = {
    ...site,
    content: previous,
    history: site.history.slice(0, -1),
    updatedAt: (deps.now ?? new Date()).toISOString(),
    hasOgImage: og !== undefined,
    lastEdit: undefined,
    reviewedAt: undefined,
  };
  await store.save(next, og);
  return next;
}

export async function writeSiteOutreach(slug: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  const { parts, promptVersion, costUsdMicros } = await writeOutreach(outreachFacts(site.content, site.online));
  const next: StoredSite = {
    ...site,
    outreach: { parts, promptVersion },
    costUsdMicros: site.costUsdMicros + costUsdMicros,
    reviewedAt: undefined,
  };
  await store.save(next);
  return next;
}

export async function setSiteReviewed(slug: string, reviewed: boolean, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  if (reviewed && !site.outreach) throw new Error("Write the messages first");
  const next: StoredSite = { ...site, reviewedAt: reviewed ? (deps.now ?? new Date()).toISOString() : undefined };
  await store.save(next);
  return next;
}
