/** Puts previews online, takes them offline and reads who opened them. */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { DEVICES, type PreviewView } from "@/lib/pipeline/views";
import type { SiteBundle } from "@/lib/sitegen/render";
import { cloudflare, CloudflareError, findDb, findKv, findZone, query, type Resources } from "./cloudflare";

export interface PreviewHost {
  domain: string;
  /** A free address for this site: the plain business name, or the full slug when that is taken. */
  pickName(slug: string): Promise<string>;
  /** Visitors see either the old or the new version, never a mix. */
  publish(site: { name: string; slug: string; expiresAt: string; files: SiteBundle }): Promise<void>;
  /** Offline at once, then the files are deleted. */
  unpublish(name: string): Promise<void>;
  views(): Promise<Map<string, PreviewView[]>>;
}

const RESERVED = new Set(["www", "mail", "ftp", "api", "app", "admin"]);

/** "salon-ana-1a2b3c4d" → "salon-ana": the address is the first thing the business owner reads. */
export function readableName(slug: string): string {
  const name = slug.replace(/-[0-9a-f]{8}$/, "");
  return RESERVED.has(name) ? slug : name;
}

export function previewUrl(name: string, domain: string): string {
  return `https://${name}.${domain}`;
}

const ViewRow = z.object({ slug: z.string(), at: z.iso.datetime(), device: z.enum(DEVICES) });

/** Undefined until PREVIEW_DOMAIN and CLOUDFLARE_API_TOKEN are in .env. */
export function previewHost(): PreviewHost | undefined {
  const { PREVIEW_DOMAIN: domain, CLOUDFLARE_API_TOKEN: token } = getEnv();
  return domain && token ? cloudflareHost(token, domain) : undefined;
}

export function cloudflareHost(token: string, domain: string): PreviewHost {
  let found: Promise<Resources> | undefined;
  const resources = () =>
    (found ??= (async () => {
      const { accountId } = await findZone(token, domain);
      const [kvId, dbId] = await Promise.all([findKv(token, accountId), findDb(token, accountId)]);
      if (!kvId || !dbId) throw new CloudflareError("Cloudflare isn't set up yet: run pnpm preview:setup");
      return { accountId, kvId, dbId };
    })());

  return {
    domain,
    async pickName(slug) {
      const name = readableName(slug);
      const taken = await query(token, await resources(), "SELECT name FROM sites WHERE name = ? AND slug <> ?", [name, slug]);
      return taken.length > 0 ? slug : name;
    },
    async publish({ name, slug, expiresAt, files }) {
      const r = await resources();
      const version = randomUUID();
      await cloudflare(token, `/accounts/${r.accountId}/storage/kv/namespaces/${r.kvId}/bulk`, {
        method: "PUT",
        body: JSON.stringify(
          [...files].map(([path, file]) => ({
            key: `${name}/${version}/${path}`,
            value: Buffer.from(file.body).toString("base64"),
            base64: true,
            // Cloudflare deletes every version by itself when the preview ends.
            expiration: Math.floor(new Date(expiresAt).getTime() / 1000),
            metadata: { contentType: file.contentType },
          })),
        ),
      });
      await query(
        token,
        r,
        // The WHERE keeps one business from taking over another's address.
        "INSERT INTO sites (name, slug, version, expires_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (name) DO UPDATE SET version = ?3, expires_at = ?4 WHERE slug = ?2",
        [name, slug, version, expiresAt],
      );
      const [row] = await query<{ version: string }>(token, r, "SELECT version FROM sites WHERE name = ?", [name]);
      if (row?.version !== version) throw new CloudflareError("This address is already used by another preview");
    },
    async unpublish(name) {
      const r = await resources();
      await query(token, r, "DELETE FROM sites WHERE name = ?", [name]); // nothing is served without this row
      const ns = `/accounts/${r.accountId}/storage/kv/namespaces/${r.kvId}`;
      const keys = await cloudflare<{ name: string }[]>(token, `${ns}/keys?limit=1000&prefix=${encodeURIComponent(`${name}/`)}`);
      if (keys.length > 0) {
        await cloudflare(token, `${ns}/bulk/delete`, { method: "POST", body: JSON.stringify(keys.map((k) => k.name)) });
      }
    },
    async views() {
      const rows = z.array(ViewRow).parse(await query(token, await resources(), "SELECT slug, at, device FROM views ORDER BY at"));
      return Map.groupBy(rows, (row) => row.slug);
    },
  };
}
