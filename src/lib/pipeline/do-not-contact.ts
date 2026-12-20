/**
 * The do-not-contact list (PRODUCT §5.7, §8). Permanent: there is no function to remove an entry,
 * on purpose. Same identifiers as the do_not_contact table: place ID, phone, email.
 *
 * If the file can't be read or is damaged, every check throws. Failing is safer than contacting
 * someone who opted out.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { dataPath, isMissingFile } from "@/lib/data-dir";
import type { SiteContent } from "@/lib/sitegen/schema";

const EntrySchema = z
  .object({
    placeId: z.string().min(1).optional(),
    phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional(),
    email: z.email().toLowerCase().optional(),
    reason: z.string().max(300).optional(),
    createdAt: z.iso.datetime(),
  })
  .refine((e) => e.placeId || e.phone || e.email, "needs a place ID, phone or email");
export type DoNotContactEntry = z.infer<typeof EntrySchema>;

export interface ContactIds {
  placeId?: string;
  phone?: string;
  email?: string;
}

export interface DoNotContactList {
  entries(): Promise<DoNotContactEntry[]>;
  add(ids: ContactIds[], reason?: string, now?: Date): Promise<void>;
}

export function matchesEntry(entries: DoNotContactEntry[], ids: ContactIds): boolean {
  const email = ids.email?.trim().toLowerCase();
  return entries.some(
    (e) =>
      (e.placeId !== undefined && e.placeId === ids.placeId) ||
      (e.phone !== undefined && e.phone === ids.phone) ||
      (e.email !== undefined && e.email === email),
  );
}

/**
 * Two files, so demo opt-outs (invented businesses) can be cleared without touching real ones.
 * Every check reads both, whatever mode the app is in: a real opt-out must never depend on a setting.
 */
const FILES = { live: "do-not-contact.json", mock: "do-not-contact.demo.json" };

/** The app's list. `mode` is the kind of business being added, not the mode the app runs in. */
export function doNotContactList(mode: keyof typeof FILES = "live"): DoNotContactList {
  const lists = { live: fileDoNotContactList(dataPath(FILES.live)), mock: fileDoNotContactList(dataPath(FILES.mock)) };
  return {
    entries: async () => [...(await lists.live.entries()), ...(await lists.mock.entries())],
    add: lists[mode].add,
  };
}

/** One write at a time, so two quick opt-outs can't overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();

export function fileDoNotContactList(file: string): DoNotContactList {
  const entries = async (): Promise<DoNotContactEntry[]> => {
    let raw: string;
    try {
      raw = await readFile(file, "utf8");
    } catch (err) {
      if (isMissingFile(err)) return [];
      throw err;
    }
    return z.array(EntrySchema).parse(JSON.parse(raw));
  };

  return {
    entries,
    add(ids, reason, now = new Date()) {
      const work = queue.then(async () => {
        const current = await entries();
        const added = ids.map((id) =>
          EntrySchema.parse({ ...id, ...(reason?.trim() ? { reason: reason.trim() } : {}), createdAt: now.toISOString() }),
        );
        await mkdir(dirname(file), { recursive: true });
        await writeFile(`${file}.tmp`, JSON.stringify([...current, ...added], null, 2));
        await rename(`${file}.tmp`, file);
      });
      queue = work.catch(() => {});
      return work;
    },
  };
}

/** Everything we know that identifies this business, including numbers that were edited away. */
export function siteContactIds(site: { placeId: string; content: SiteContent; history: SiteContent[] }): ContactIds[] {
  const versions = [site.content, ...site.history].map((c) => c.business);
  const phones = new Set(versions.flatMap((b) => (b.phone ? [b.phone] : [])));
  const emails = new Set(versions.flatMap((b) => (b.email ? [b.email] : [])));
  return [{ placeId: site.placeId }, ...[...phones].map((phone) => ({ phone })), ...[...emails].map((email) => ({ email }))];
}
