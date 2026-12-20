/** Publishing previews at https://<name>.<PREVIEW_DOMAIN>. Only ever started by the human's click. */
import { previewHost, previewUrl, type PreviewHost } from "@/lib/deploy/previews";
import { getSender } from "@/lib/outreach";
import { doNotContactList, matchesEntry, siteContactIds } from "@/lib/pipeline/do-not-contact";
import { assertContactAllowed, mustGet, PREVIEW_DAYS, type CreateSiteDeps } from "./create";
import { checkSite } from "./quality";
import { renderSite, type SiteBundle } from "./render";
import { fileSiteStore, type SiteStore, type StoredSite } from "./store";

export interface PublishDeps extends CreateSiteDeps {
  previews?: PreviewHost;
}

/** The "who made this" line every preview carries. */
export function previewAuthor(): string | undefined {
  const s = getSender();
  return s && [s.name, s.company, s.regNumber, s.phone].filter(Boolean).join(", ");
}

/** Changed since it was published: visitors still see the older version. */
export function isOutdatedOnline(site: StoredSite): boolean {
  return site.published !== undefined && (site.updatedAt ?? site.createdAt) > site.published.at;
}

function mustHost(deps: PublishDeps): PreviewHost {
  const host = deps.previews ?? previewHost();
  if (!host) throw new Error("Set PREVIEW_DOMAIN and CLOUDFLARE_API_TOKEN in .env first");
  return host;
}

async function completeBundle(site: StoredSite, siteUrl: string, store: SiteStore): Promise<SiteBundle> {
  const { gallery, logo } = site.content;
  const media = new Map<string, Buffer>();
  for (const { src } of logo ? [...gallery, logo] : gallery) {
    const data = await store.getMedia(site.slug, src);
    if (!data) throw new Error(`Image file is missing: ${src}`);
    media.set(src, data);
  }
  const og = site.hasOgImage ? await store.getOgImage(site.slug) : undefined;
  const files = renderSite(site.content, { mode: "preview", author: previewAuthor(), siteUrl, hasOgImage: og !== undefined, media });
  if (og) files.set("og.png", { contentType: "image/png", body: og });
  return files;
}

export async function publishPreview(slug: string, deps: PublishDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  await assertContactAllowed(site, deps);
  const host = mustHost(deps);
  const now = deps.now ?? new Date();
  const name = site.published?.name ?? (await host.pickName(slug));
  const files = await completeBundle(site, previewUrl(name, host.domain), store);
  if (checkSite(site.content, files).some((i) => i.severity === "error")) throw new Error("Fix the errors marked in red first");
  const expiresAt = new Date(now.getTime() + PREVIEW_DAYS * 86_400_000).toISOString();
  await host.publish({ name, slug, expiresAt, files });
  const next: StoredSite = { ...site, expiresAt, published: { name, at: now.toISOString() } };
  await store.save(next);
  return next;
}

export async function unpublishPreview(slug: string, deps: PublishDeps = {}): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  if (!site.published) return site;
  await mustHost(deps).unpublish(site.published.name);
  const next: StoredSite = { ...site, published: undefined };
  await store.save(next);
  return next;
}

/** After an opt-out: every published preview of that business goes offline. */
export async function takeDownBlocked(deps: PublishDeps = {}): Promise<void> {
  const store = deps.store ?? fileSiteStore();
  const entries = await (deps.doNotContact ?? doNotContactList()).entries();
  for (const site of await store.list()) {
    if (!site.published || !siteContactIds(site).some((ids) => matchesEntry(entries, ids))) continue;
    try {
      await unpublishPreview(site.slug, deps);
    } catch (err) {
      // The block itself is saved; the human must know that the page is still up.
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`Blocked, but the preview is STILL ONLINE. Take it offline on the sites page. ${reason}`);
    }
  }
}
