/** Forms shared by /sites and /pipeline. */
import { fmt, intlLocale, type Dictionary } from "@/i18n";
import type { Channel } from "@/lib/classify";
import { isDue, nextStep, type ContactKind, type Pipeline } from "@/lib/pipeline";
import { SubmitButton } from "../sites/submit-button";
import { blockSiteAction, recordContactAction, undoContactAction } from "./actions";

type Back = "/sites" | "/pipeline";

export const shortDate = (d: Date | string) => new Date(d).toLocaleDateString(intlLocale());

/** What to do next, in words. */
export function nextStepText(p: Pipeline, t: Dictionary): string {
  const step = nextStep(p);
  if (!step) return t.crm.nothingNext;
  const when = isDue(step) ? t.crm.now : fmt(t.crm.from, { date: shortDate(step.dueAt!) });
  return fmt(t.crm.next, { step: t.crm.kinds[step.kind], when });
}

export function RecordForm({ slug, kind, channels, back, t }: { slug: string; kind: ContactKind; channels: Channel[]; back: Back; t: Dictionary }) {
  return (
    <form action={recordContactAction} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="back" value={back} />
      {kind === "call" ? (
        <input type="hidden" name="channel" value="call" />
      ) : (
        <label className="flex items-center gap-2">
          {t.crm.sentBy}
          <select name="channel" className="rounded-md border bg-transparent px-2 py-1.5">
            {channels.map((c) => (
              <option key={c} value={c}>
                {t.channels[c]}
              </option>
            ))}
          </select>
        </label>
      )}
      <SubmitButton label={kind === "call" ? t.crm.recordCall : t.crm.recordSent} pendingLabel={t.outreach.saving} secondary />
    </form>
  );
}

export function ContactLog({ slug, pipeline, back, t }: { slug: string; pipeline: Pipeline; back: Back; t: Dictionary }) {
  if (pipeline.contacts.length === 0) return null;
  return (
    <div className="text-sm">
      <ul>
        {pipeline.contacts.map((c) => (
          <li key={c.kind}>
            {shortDate(c.at)}: {t.crm.kinds[c.kind]}
            {c.channel !== "call" && ` (${t.channels[c.channel]})`}
          </li>
        ))}
      </ul>
      <form action={undoContactAction} className="mt-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="back" value={back} />
        <SubmitButton label={t.crm.undoContact} pendingLabel={t.outreach.saving} secondary />
      </form>
    </div>
  );
}

/** Opt-out is permanent, so it takes two steps: open, then confirm. */
export function BlockForm({ slug, back, t }: { slug: string; back: Back; t: Dictionary }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-red-700 dark:text-red-300">{t.crm.block}</summary>
      <form action={blockSiteAction} className="mt-2 grid max-w-md gap-2">
        <p>{t.crm.blockExplain}</p>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="back" value={back} />
        <label className="grid gap-1">
          {t.crm.reason}
          <input name="reason" maxLength={300} className="rounded-md border bg-transparent px-3 py-1.5" />
        </label>
        <div>
          <SubmitButton label={t.crm.blockConfirm} pendingLabel={t.outreach.saving} />
        </div>
      </form>
    </details>
  );
}
