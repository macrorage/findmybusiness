/** One click: listing → generated, stored preview site with a link preview image. */
import { getEnv } from "@/lib/env";
import { renderOgImage } from "./browser";
import { generateSite, type GenerateSiteInput } from "./generate";
import type { SiteContent } from "./schema";
import { fileSiteStore, newSlug, type SiteStore, type StoredSite } from "./store";

export const PREVIEW_DAYS = 30;

export interface CreateSiteDeps {
  store?: SiteStore;
  ogImage?: (content: SiteContent) => Promise<Buffer>;
  now?: Date;
}

export async function createPreviewSite(input: GenerateSiteInput, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const now = deps.now ?? new Date();
  const result = await generateSite(input);

  // A missing browser must not cost the user the (paid) generated site.
  let og: Buffer | undefined;
  try {
    og = await (deps.ogImage ?? renderOgImage)(result.content);
  } catch (err) {
    console.error("OG image failed:", err instanceof Error ? err.message : err);
  }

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
  };
  await store.save(site, og);
  return site;
}
