/**
 * Pipeline of one business (PRODUCT §5.7) and the contact rules from docs/SALES.md §2:
 * first message → one reminder after 3 days → one phone call → stop. Pure functions, no storage.
 */
import { z } from "zod";

export const CONTACT_CHANNELS = ["viber", "whatsapp", "sms", "email", "call"] as const;
export const ContactKindSchema = z.enum(["first", "followup", "call"]);
export type ContactKind = z.infer<typeof ContactKindSchema>;

export const OUTCOMES = ["replied", "won", "lost"] as const;

export const PipelineSchema = z.object({
  /** Written down by the human after they sent it. The app never sends anything. */
  contacts: z
    .array(z.object({ kind: ContactKindSchema, channel: z.enum(CONTACT_CHANNELS), at: z.iso.datetime(), promptVersion: z.string().optional() }))
    .default([]),
  outcome: z.enum(OUTCOMES).optional(),
  notes: z.string().max(4000).optional(),
  /** Setup price, integer cents (AGENTS.md §5). Sites exist for SI and HR only, so always EUR. */
  dealValue: z.object({ cents: z.number().int().min(0), currency: z.literal("EUR") }).optional(),
});
export type Pipeline = z.infer<typeof PipelineSchema>;

export const PIPELINE_STATUSES = ["site_built", "reviewed", "contacted", "replied", "won", "lost", "do_not_contact"] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

export function pipelineStatus(p: Pipeline, opts: { reviewed: boolean; doNotContact: boolean }): PipelineStatus {
  if (opts.doNotContact) return "do_not_contact";
  if (p.outcome) return p.outcome;
  if (p.contacts.length > 0) return "contacted";
  return opts.reviewed ? "reviewed" : "site_built";
}

export const DAYS_BETWEEN_CONTACTS = 3;

export interface NextStep {
  kind: ContactKind;
  /** Start of the day from which it may be done. Undefined: right away. */
  dueAt?: Date;
}

/** The next allowed contact, or undefined when there is nothing more to send. */
export function nextStep(p: Pipeline): NextStep | undefined {
  if (p.outcome) return undefined;
  const done = new Set(p.contacts.map((c) => c.kind));
  if (done.has("call")) return undefined;
  const kind: ContactKind = done.has("followup") ? "call" : done.has("first") ? "followup" : "first";
  const last = p.contacts.at(-1);
  if (!last) return { kind };
  const dueAt = new Date(last.at);
  dueAt.setDate(dueAt.getDate() + DAYS_BETWEEN_CONTACTS);
  dueAt.setHours(0, 0, 0, 0); // whole days: sent Monday afternoon → reminder from Thursday morning
  return { kind, dueAt };
}

export function isDue(step: NextStep, now = new Date()): boolean {
  return !step.dueAt || step.dueAt <= now;
}

/** "390", "390,50" or "1.290,00" → cents. Undefined for empty; throws for anything else. */
export function parseEuros(input: string): number | undefined {
  const s = input.replace(/[€\s]/g, "");
  if (!s) return undefined;
  const m = s.match(/^(\d{1,3}(?:\.\d{3})+|\d{1,7})(?:,(\d{1,2}))?$/);
  if (!m) throw new Error(`Not an amount: ${input}`);
  return Number(m[1]!.replace(/\./g, "")) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
}
