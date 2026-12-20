/** Stored preview sites: create from a listing, edit in plain language, undo. */
import { analysePhone, classifyProspect } from "@/lib/classify";
import { getEnv } from "@/lib/env";
import { onlineFrom, outreachFacts, writeOutreach } from "@/lib/outreach";
import { doNotContactList, matchesEntry, siteContactIds, type DoNotContactList } from "@/lib/pipeline/do-not-contact";
import { getTrade } from "@/lib/trades";
import { fetchGoogleReviews, type FetchReviews } from "@/lib/reviews";
import { renderOgImage } from "./browser";
import { editSite } from "./edit";
import { generateSite, siteLanguageFor, toSiteReviews, type GenerateSiteInput } from "./generate";
import { processImage } from "./media";
import { MAX_PHOTOS, type GalleryImage, type SiteContent } from "./schema";
import { fileSiteStore, newSlug, type SiteStore, type StoredSite } from "./store";

export const PREVIEW_DAYS = 30;
/** Versions kept for undo. */
export const MAX_HISTORY = 20;

export interface CreateSiteDeps {
  store?: SiteStore;
  doNotContact?: DoNotContactList;
  ogImage?: (content: SiteContent, media?: ReadonlyMap<string, Buffer>) => Promise<Buffer>;
  fetchReviews?: FetchReviews;
  now?: Date;
}

/** Thrown before any money is spent on a business that opted out. */
export class DoNotContactError extends Error {
  constructor() {
    super("This business is on the do-not-contact list");
  }
}

export async function assertContactAllowed(
  site: Pick<StoredSite, "placeId" | "content" | "history">,
  deps: CreateSiteDeps,
): Promise<void> {
  const entries = await (deps.doNotContact ?? doNotContactList()).entries();
  if (siteContactIds(site).some((ids) => matchesEntry(entries, ids))) throw new DoNotContactError();
}

/** A missing browser must not cost the user the (paid) generated text, so failures only lose the image. */
async function tryOgImage(content: SiteContent, deps: CreateSiteDeps, slug?: string): Promise<Buffer | undefined> {
  try {
    const store = deps.store ?? fileSiteStore();
    const media = new Map<string, Buffer>();
    for (const file of [content.gallery[0], content.logo]) {
      const data = file && slug ? await store.getMedia(slug, file.src) : undefined;
      if (file && data) media.set(file.src, data);
    }
    return await (deps.ogImage ?? renderOgImage)(content, media);
  } catch (err) {
    console.error("OG image failed:", err instanceof Error ? err.message : err);
    return undefined;
  }
}

/** Real listings only. Without reviews the site is still worth having, so a failure doesn't stop it. */
async function tryReviews({ prospect, language }: GenerateSiteInput, deps: CreateSiteDeps) {
  if (prospect.source !== "dataforseo" || !prospect.reviewCount || getEnv().AI_PROVIDER_MODE !== "live") return undefined;
  try {
    const lang = language ?? siteLanguageFor(prospect.country) ?? "en";
    return await (deps.fetchReviews ?? fetchGoogleReviews)({ placeId: prospect.mapsPlaceId, country: prospect.country, lang });
  } catch (err) {
    console.error("Google reviews failed:", err instanceof Error ? err.message : err);
    return undefined;
  }
}

export async function createPreviewSite(input: GenerateSiteInput, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const now = deps.now ?? new Date();
  const { prospect } = input;
  const ids = { placeId: prospect.mapsPlaceId, phone: analysePhone(prospect.phone, prospect.country).e164 };
  if (matchesEntry(await (deps.doNotContact ?? doNotContactList()).entries(), ids)) throw new DoNotContactError();
  const existing = await store.findByPlaceId(prospect.mapsPlaceId);
  const found = await tryReviews(input, deps);
  const result = await generateSite({ ...input, prospect: { ...prospect, reviews: found?.reviews ?? prospect.reviews } });
  // Photos and logo came from the human: a new text must not lose them.
  if (existing) Object.assign(result.content, { gallery: existing.content.gallery, logo: existing.content.logo } satisfies Partial<SiteContent>);
  const og = await tryOgImage(result.content, deps, existing?.slug);
  const site: StoredSite = {
    slug: existing?.slug ?? newSlug(input.prospect.name),
    placeId: input.prospect.mapsPlaceId,
    mode: getEnv().AI_PROVIDER_MODE,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PREVIEW_DAYS * 86_400_000).toISOString(),
    content: result.content,
    promptVersion: result.promptVersion,
    model: result.model,
    costUsdMicros: result.costUsdMicros + (found?.costUsdMicros ?? 0),
    hasOgImage: og !== undefined,
    online: onlineFrom(classifyProspect(input.prospect, getTrade(input.tradeId))),
    // Who was contacted, and when, must survive generating the site again.
    pipeline: existing?.pipeline ?? { contacts: [] },
    published: existing?.published,
    // Generating again must not silently throw away edits: the old version stays one undo away.
    history: existing ? [...existing.history, existing.content].slice(-MAX_HISTORY) : [],
  };
  await store.save(site, og);
  return site;
}

export async function mustGet(store: SiteStore, slug: string): Promise<StoredSite> {
  const site = await store.get(slug);
  if (!site) throw new Error("Site not found");
  return site;
}

export async function editPreviewSite(slug: string, instruction: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  await assertContactAllowed(site, deps);
  const { content, report, costUsdMicros } = await editSite(site.content, instruction);
  const next: StoredSite = { ...site, costUsdMicros: site.costUsdMicros + costUsdMicros, lastEdit: report };
  if (report.changed.length === 0) {
    await store.save(next);
    return next;
  }
  // The edit may bring in a phone or email that opted out.
  await assertContactAllowed({ ...site, content }, deps);
  return saveVersion(next, content, store, deps);
}

/** Save changed content: the old version goes to the undo list, and a human must review again. */
async function saveVersion(site: StoredSite, content: SiteContent, store: SiteStore, deps: CreateSiteDeps): Promise<StoredSite> {
  const og = await tryOgImage(content, deps, site.slug);
  const next: StoredSite = {
    ...site,
    content,
    history: [...site.history, site.content].slice(-MAX_HISTORY),
    updatedAt: (deps.now ?? new Date()).toISOString(),
    hasOgImage: og !== undefined,
    reviewedAt: undefined,
  };
  await store.save(next, og);
  return next;
}

export interface MediaInput {
  photos: Buffer[];
  source: GalleryImage["source"];
  logo?: Buffer;
}

export async function addSiteMedia(slug: string, input: MediaInput, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  await assertContactAllowed(site, deps);
  if (input.photos.length === 0 && !input.logo) throw new Error("Choose a photo or a logo first");
  // Real photos replace the examples: the two never stand side by side.
  const kept = site.content.gallery.filter((g) => g.source === input.source || input.photos.length === 0);
  if (kept.length + input.photos.length > MAX_PHOTOS) throw new Error(`At most ${MAX_PHOTOS} photos`);
  const photos = await Promise.all(input.photos.map((b) => processImage(b, "photo")));
  const logo = input.logo && (await processImage(input.logo, "logo"));
  for (const file of logo ? [...photos, logo] : photos) await store.saveMedia(slug, file.src, file.data);
  const content: SiteContent = {
    ...site.content,
    gallery: [...kept, ...photos.map(({ src, width, height }) => ({ src, width, height, source: input.source }))],
    logo: logo ? { src: logo.src, width: logo.width, height: logo.height } : site.content.logo,
  };
  return saveVersion({ ...site, lastEdit: undefined }, content, store, deps);
}

export async function removeSiteMedia(slug: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  return saveVersion({ ...site, lastEdit: undefined }, { ...site.content, gallery: [], logo: undefined }, store, deps);
}

export async function setBookingDemo(slug: string, on: boolean, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  return saveVersion({ ...site, lastEdit: undefined }, { ...site.content, bookingDemo: on || undefined }, store, deps);
}

export async function hideSiteReview(slug: string, index: number, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  const reviews = site.content.reviews.filter((_, i) => i !== index);
  if (reviews.length === site.content.reviews.length) throw new Error("Review not found");
  return saveVersion({ ...site, lastEdit: undefined }, { ...site.content, reviews }, store, deps);
}

/** Get (or refresh) the Google reviews of an existing site. */
export async function refreshSiteReviews(slug: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  await assertContactAllowed(site, deps);
  if (site.mode !== "live") throw new Error("Demo businesses have no Google reviews");
  const { country } = site.content.business.address;
  const { lang } = site.content;
  const { reviews, costUsdMicros } = await (deps.fetchReviews ?? fetchGoogleReviews)({ placeId: site.placeId, country, lang });
  const paid: StoredSite = { ...site, lastEdit: undefined, costUsdMicros: site.costUsdMicros + costUsdMicros };
  if (reviews.length === 0) {
    await store.save(paid);
    throw new Error("No suitable reviews found");
  }
  return saveVersion(paid, { ...site.content, reviews: toSiteReviews(reviews, lang) }, store, deps);
}

export async function undoPreviewSite(slug: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  const previous = site.history.at(-1);
  if (!previous) return site;
  const og = await tryOgImage(previous, deps, slug);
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
  await assertContactAllowed(site, deps);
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
  await assertContactAllowed(site, deps);
  if (reviewed && !site.outreach) throw new Error("Write the messages first");
  const next: StoredSite = { ...site, reviewedAt: reviewed ? (deps.now ?? new Date()).toISOString() : undefined };
  await store.save(next);
  return next;
}
