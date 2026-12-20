/**
 * Where generated sites live until Supabase is connected (PROGRESS H1): one JSON file and one OG
 * image per site in .data/sites/ (gitignored). Keep the SiteStore interface when moving to the DB.
 */
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { OnlineSchema, OutreachPartsSchema } from "@/lib/outreach";
import { EditReportSchema } from "./edit";
import { SiteContentSchema } from "./schema";

export const StoredSiteSchema = z.object({
  slug: z.string(),
  /** Maps place ID: a business has one site, and generating again replaces it. */
  placeId: z.string(),
  mode: z.enum(["mock", "live"]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().optional(),
  expiresAt: z.iso.datetime(),
  content: SiteContentSchema,
  promptVersion: z.string(),
  model: z.string(),
  costUsdMicros: z.number().int().min(0),
  hasOgImage: z.boolean(),
  /** Earlier versions for undo, newest last. */
  history: z.array(SiteContentSchema).default([]),
  lastEdit: EditReportSchema.optional(),
  online: OnlineSchema.default({ kind: "unknown" }),
  outreach: z.object({ parts: OutreachPartsSchema, promptVersion: z.string() }).optional(),
  /** A human read the site and the messages. Cleared by every change; nothing is contacted without it (PRODUCT §5.7). */
  reviewedAt: z.iso.datetime().optional(),
});
export type StoredSite = z.infer<typeof StoredSiteSchema>;

export interface SiteStore {
  get(slug: string): Promise<StoredSite | undefined>;
  findByPlaceId(placeId: string): Promise<StoredSite | undefined>;
  list(): Promise<StoredSite[]>;
  save(site: StoredSite, ogImage?: Buffer): Promise<void>;
  getOgImage(slug: string): Promise<Buffer | undefined>;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Readable, plus a random part so nobody can guess other prospects' previews. */
export function newSlug(name: string): string {
  const readable = name
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-|-$/g, "");
  return [readable, randomBytes(4).toString("hex")].filter(Boolean).join("-");
}

export function isExpired(site: StoredSite, now = new Date()): boolean {
  return new Date(site.expiresAt) <= now;
}

const missing = (err: unknown) => (err as NodeJS.ErrnoException).code === "ENOENT";

export function fileSiteStore(dir = join(/* turbopackIgnore: true */ process.cwd(), ".data", "sites")): SiteStore {
  // Every path goes through here: a slug from a URL must never leave the folder.
  const path = (slug: string, ext: "json" | "png") => {
    if (!SLUG.test(slug)) throw new Error("Invalid slug");
    return join(/* turbopackIgnore: true */ dir, `${slug}.${ext}`);
  };
  const read = async (file: string) => {
    try {
      return await readFile(file);
    } catch (err) {
      if (missing(err)) return undefined;
      throw err;
    }
  };

  const store: SiteStore = {
    async get(slug) {
      if (!SLUG.test(slug)) return undefined;
      const raw = await read(path(slug, "json"));
      return raw && StoredSiteSchema.parse(JSON.parse(raw.toString("utf8")));
    },
    async list() {
      let names: string[];
      try {
        names = await readdir(dir);
      } catch (err) {
        if (missing(err)) return [];
        throw err;
      }
      const sites = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => store.get(n.slice(0, -5))));
      return sites.filter((s) => s !== undefined).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async findByPlaceId(placeId) {
      return (await store.list()).find((s) => s.placeId === placeId);
    },
    async save(site, ogImage) {
      await mkdir(dir, { recursive: true });
      if (ogImage) await writeFile(path(site.slug, "png"), ogImage);
      // Write then rename, so a reader never sees half a file.
      const tmp = `${path(site.slug, "json")}.tmp`;
      await writeFile(tmp, JSON.stringify(StoredSiteSchema.parse(site), null, 2));
      await rename(tmp, path(site.slug, "json"));
    },
    async getOgImage(slug) {
      return SLUG.test(slug) ? read(path(slug, "png")) : undefined;
    },
  };
  return store;
}
