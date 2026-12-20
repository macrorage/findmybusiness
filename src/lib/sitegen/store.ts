/**
 * Where generated sites live until Supabase is connected (PROGRESS H1): one JSON file and one OG
 * image per site in .data/sites/ (gitignored). Keep the SiteStore interface when moving to the DB.
 */
import { randomBytes } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { OnlineSchema, OutreachPartsSchema } from "@/lib/outreach";
import { dataPath, isMissingFile as missing } from "@/lib/data-dir";
import { PipelineSchema } from "@/lib/pipeline";
import { DEVICES, type PreviewView } from "@/lib/pipeline/views";
import { EditReportSchema } from "./edit";
import { MEDIA_NAME, SiteContentSchema } from "./schema";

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
  /** Online at https://<name>.<PREVIEW_DOMAIN> since `at`. */
  published: z.object({ name: z.string(), at: z.iso.datetime() }).optional(),
  pipeline: PipelineSchema.default({ contacts: [] }),
});
export type StoredSite = z.infer<typeof StoredSiteSchema>;

export interface SiteStore {
  get(slug: string): Promise<StoredSite | undefined>;
  findByPlaceId(placeId: string): Promise<StoredSite | undefined>;
  list(): Promise<StoredSite[]>;
  save(site: StoredSite, ogImage?: Buffer): Promise<void>;
  getOgImage(slug: string): Promise<Buffer | undefined>;
  /** Photos and logos. Never deleted on edits: earlier versions (undo) still use them. */
  saveMedia(slug: string, name: string, data: Buffer): Promise<void>;
  getMedia(slug: string, name: string): Promise<Buffer | undefined>;
  addView(slug: string, view: PreviewView): Promise<void>;
  getViews(slug: string): Promise<PreviewView[]>;
}

const ViewSchema = z.object({ at: z.iso.datetime(), device: z.enum(DEVICES) });
/** Enough to see interest; stops a runaway client from filling the disk. */
const MAX_VIEWS = 1000;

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

export function fileSiteStore(dir = dataPath("sites")): SiteStore {
  // Every path goes through here: a slug from a URL must never leave the folder.
  const path = (slug: string, ext: "json" | "png" | "views.jsonl") => {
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
    async saveMedia(slug, name, data) {
      if (!SLUG.test(slug) || !MEDIA_NAME.test(name)) throw new Error("Invalid media name");
      const folder = join(/* turbopackIgnore: true */ dir, `${slug}.media`);
      await mkdir(folder, { recursive: true });
      await writeFile(join(/* turbopackIgnore: true */ folder, name), data);
    },
    async getMedia(slug, name) {
      if (!SLUG.test(slug) || !MEDIA_NAME.test(name)) return undefined;
      return read(join(/* turbopackIgnore: true */ dir, `${slug}.media`, name));
    },
    // Own file, one line per view: a visitor must never overwrite what you're editing.
    async addView(slug, view) {
      if ((await store.getViews(slug)).length >= MAX_VIEWS) return;
      await appendFile(path(slug, "views.jsonl"), `${JSON.stringify(ViewSchema.parse(view))}\n`);
    },
    async getViews(slug) {
      const raw = await read(path(slug, "views.jsonl"));
      return (raw?.toString("utf8") ?? "").split("\n").filter(Boolean).map((line) => ViewSchema.parse(JSON.parse(line)));
    },
  };
  return store;
}
