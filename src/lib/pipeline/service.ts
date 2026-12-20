/** Pipeline changes on stored sites. Every rule is checked here too, not only in the UI. */
import { analysePhone } from "@/lib/classify";
import { assertContactAllowed, mustGet, type CreateSiteDeps } from "@/lib/sitegen/create";
import { isOutdatedOnline, takeDownBlocked, type PublishDeps } from "@/lib/sitegen/publish";
import { fileSiteStore, isExpired, type StoredSite } from "@/lib/sitegen/store";
import { doNotContactList, siteContactIds } from "./do-not-contact";
import { CONTACT_CHANNELS, ContactKindSchema, isDue, nextStep, OUTCOMES, parseEuros, type Pipeline } from "./index";

async function update(slug: string, deps: CreateSiteDeps, change: (site: StoredSite) => Pipeline): Promise<StoredSite> {
  const store = deps.store ?? fileSiteStore();
  const site = await mustGet(store, slug);
  const next: StoredSite = { ...site, pipeline: change(site) };
  await store.save(next);
  return next;
}

/** The human sent a message or made the call, and says so. */
export async function recordContact(slug: string, kind: string, channel: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  const now = deps.now ?? new Date();
  const k = ContactKindSchema.parse(kind);
  const ch = CONTACT_CHANNELS.find((c) => c === channel);
  if (!ch || (k === "call") !== (ch === "call")) throw new Error("Unknown channel");
  await assertContactAllowed(await mustGet(deps.store ?? fileSiteStore(), slug), deps);
  return update(slug, deps, (site) => {
    const step = nextStep(site.pipeline);
    if (step?.kind !== k || !isDue(step, now)) throw new Error("This contact isn't the next step");
    if (k !== "call" && (!site.reviewedAt || isExpired(site, now))) throw new Error("Review the site and messages first");
    if (k !== "call" && site.mode === "live" && (!site.published || isOutdatedOnline(site))) throw new Error("Publish the preview first");
    return {
      ...site.pipeline,
      contacts: [...site.pipeline.contacts, { kind: k, channel: ch, at: now.toISOString(), promptVersion: site.outreach?.promptVersion }],
    };
  });
}

/** For a wrong click: removes the newest entry. */
export async function undoLastContact(slug: string, deps: CreateSiteDeps = {}): Promise<StoredSite> {
  return update(slug, deps, (site) => ({ ...site.pipeline, contacts: site.pipeline.contacts.slice(0, -1) }));
}

export async function updatePipeline(
  slug: string,
  input: { outcome: string; notes: string; dealValue: string },
  deps: CreateSiteDeps = {},
): Promise<StoredSite> {
  const cents = parseEuros(input.dealValue);
  return update(slug, deps, (site) => ({
    ...site.pipeline,
    outcome: OUTCOMES.find((o) => o === input.outcome),
    notes: input.notes.trim() || undefined,
    dealValue: cents === undefined ? undefined : { cents, currency: "EUR" },
  }));
}

/** Permanent. Blocks the business everywhere and takes its preview offline. */
export async function blockSite(slug: string, reason: string, deps: PublishDeps = {}): Promise<StoredSite> {
  const site = await mustGet(deps.store ?? fileSiteStore(), slug);
  await (deps.doNotContact ?? doNotContactList(site.mode)).add(siteContactIds(site), reason, deps.now);
  await takeDownBlocked(deps);
  return site;
}

/** For someone who opts out without having a site here. */
export async function blockContact(contact: string, reason: string, deps: PublishDeps = {}): Promise<void> {
  const value = contact.trim();
  const phone = value.includes("@") ? undefined : analysePhone(value, "SI").e164;
  if (!value.includes("@") && !phone) throw new Error("Not a valid phone number or email");
  await (deps.doNotContact ?? doNotContactList()).add([phone ? { phone } : { email: value }], reason, deps.now);
  await takeDownBlocked(deps);
}
