import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { fmt, getDictionary, intlLocale, type Dictionary } from "@/i18n";
import { formatPhone } from "@/lib/classify";
import { formatMoney } from "@/lib/money";
import { previewHost } from "@/lib/deploy/previews";
import { contactOptions } from "@/lib/outreach";
import { isDue, nextStep, OUTCOMES, pipelineStatus, type PipelineStatus } from "@/lib/pipeline";
import { doNotContactList, matchesEntry, siteContactIds } from "@/lib/pipeline/do-not-contact";
import type { PreviewView } from "@/lib/pipeline/views";
import { fileSiteStore, isExpired, type StoredSite } from "@/lib/sitegen/store";
import { SubmitButton } from "../sites/submit-button";
import { blockContactAction, updatePipelineAction } from "./actions";
import { BlockForm, ContactLog, nextStepText, RecordForm, shortDate } from "./contact-forms";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
interface Row {
  site: StoredSite;
  status: PipelineStatus;
  views: PreviewView[];
  /** A reminder or call whose day has come. */
  due: boolean;
}

/** Most urgent first; finished and blocked ones last. */
const ORDER: PipelineStatus[] = ["replied", "contacted", "reviewed", "site_built", "won", "lost", "do_not_contact"];

export default function PipelinePage({ searchParams }: { searchParams: SearchParams }) {
  const t = getDictionary();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:py-12">
      <nav className="mb-8 text-sm opacity-60">
        <Link href="/" className="hover:underline">
          {t.app.name}
        </Link>{" "}
        / {t.nav.pipeline}
      </nav>
      <h1 className="text-3xl font-semibold tracking-tight">{t.nav.pipeline}</h1>
      <p className="mt-2 max-w-2xl opacity-70">{t.crm.subtitle}</p>
      <Suspense>
        <PipelineList searchParams={searchParams} t={t} />
      </Suspense>
    </main>
  );
}

async function PipelineList({ searchParams, t }: { searchParams: SearchParams; t: Dictionary }) {
  await connection();
  const { error, blocked } = await searchParams;
  const store = fileSiteStore();
  const [sites, entries] = await Promise.all([store.list(), doNotContactList().entries()]);
  let viewsError: string | undefined;
  const onlineViews = await previewHost()
    ?.views()
    .catch((err: unknown) => {
      viewsError = err instanceof Error ? err.message : String(err);
      return undefined;
    });
  const rows: Row[] = await Promise.all(
    sites.map(async (site) => {
      const doNotContact = siteContactIds(site).some((ids) => matchesEntry(entries, ids));
      const step = nextStep(site.pipeline);
      return {
        site,
        status: pipelineStatus(site.pipeline, { reviewed: site.reviewedAt !== undefined, doNotContact }),
        views: [...(await store.getViews(site.slug)), ...(onlineViews?.get(site.slug) ?? [])].sort((a, b) => a.at.localeCompare(b.at)),
        due: !doNotContact && step !== undefined && step.kind !== "first" && isDue(step),
      };
    }),
  );
  rows.sort((a, b) => Number(b.due) - Number(a.due) || ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const due = rows.filter((r) => r.due).length;
  return (
    <>
      {typeof error === "string" && (
        <p role="alert" className="mt-6 rounded-md bg-red-50 px-3 py-2 text-red-900 dark:bg-red-950 dark:text-red-200">
          {fmt(t.crm.error, { message: error })}
        </p>
      )}
      {viewsError && <p className="mt-6 text-sm text-red-700 dark:text-red-300">{fmt(t.crm.viewsFailed, { message: viewsError })}</p>}
      {blocked === "1" && (
        <p role="status" className="mt-6 rounded-md border px-3 py-2">
          {t.crm.contactBlocked}
        </p>
      )}
      {rows.length === 0 ? (
        <p className="mt-8">
          {t.sites.empty}{" "}
          <Link href="/find" className="underline">
            {t.nav.find}
          </Link>
        </p>
      ) : (
        <>
          <p className="mt-6 font-medium">{due > 0 ? fmt(t.crm.dueCount, { count: due }) : t.crm.noneDue}</p>
          <ul className="mt-6 grid gap-8">
            {rows.map((row) => (
              <PipelineRow key={row.site.slug} row={row} t={t} />
            ))}
          </ul>
        </>
      )}
      <section className="mt-12 border-t pt-6">
        <h2 className="text-lg font-semibold">{t.crm.listTitle}</h2>
        <p className="mt-1 max-w-2xl text-sm opacity-70">{fmt(t.crm.listExplain, { count: entries.length })}</p>
        <form action={blockContactAction} className="mt-3 grid max-w-md gap-2 text-sm">
          <label className="grid gap-1">
            {t.crm.contact}
            <input name="contact" required maxLength={200} className="rounded-md border bg-transparent px-3 py-1.5" />
          </label>
          <label className="grid gap-1">
            {t.crm.reason}
            <input name="reason" maxLength={300} className="rounded-md border bg-transparent px-3 py-1.5" />
          </label>
          <div>
            <SubmitButton label={t.crm.blockConfirm} pendingLabel={t.outreach.saving} />
          </div>
        </form>
      </section>
    </>
  );
}

function PipelineRow({ row: { site, status, views, due }, t }: { row: Row; t: Dictionary }) {
  const { pipeline, content } = site;
  const step = nextStep(pipeline);
  const blocked = status === "do_not_contact";
  const last = views.at(-1);
  const deal = pipeline.dealValue;
  const channels = contactOptions(content).map((o) => o.channel).filter((c) => c !== "call");
  return (
    <li id={site.slug} className="grid gap-3 border-t pt-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold">{content.business.name}</h2>
        <span className="rounded-full border px-2 py-0.5 text-xs font-medium">{t.pipeline[status]}</span>
        {due && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{t.crm.due}</span>}
        {deal && <span className="text-sm tabular-nums">{formatMoney(deal, intlLocale())}</span>}
      </div>
      <p className="text-sm opacity-80">
        {content.business.address.city}
        {content.business.phone && ` · ${formatPhone(content.business.phone)}`} ·{" "}
        {last ? fmt(t.crm.views, { count: views.length, date: shortDate(last.at) }) : t.crm.noViews}
        {isExpired(site) && ` · ${t.sites.expired}`}
      </p>
      {blocked ? (
        <p className="text-sm">{t.crm.blockedNote}</p>
      ) : (
        <>
          <p className="text-sm font-medium">{nextStepText(pipeline, t)}</p>
          <ContactLog slug={site.slug} pipeline={pipeline} back="/pipeline" t={t} />
          {step?.kind === "call" && isDue(step) && <RecordForm slug={site.slug} kind="call" channels={channels} back="/pipeline" t={t} />}
          {step && step.kind !== "call" && (
            <Link href={`/sites#${site.slug}`} className="text-sm underline underline-offset-4">
              {t.crm.toMessages}
            </Link>
          )}
          <form key={JSON.stringify(pipeline)} action={updatePipelineAction} className="grid max-w-2xl gap-3 text-sm sm:grid-cols-2">
            <input type="hidden" name="slug" value={site.slug} />
            <label className="grid gap-1">
              {t.crm.outcome}
              <select name="outcome" defaultValue={pipeline.outcome ?? ""} className="rounded-md border bg-transparent px-2 py-1.5">
                <option value="">{t.crm.noOutcome}</option>
                {OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {t.pipeline[o]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              {t.crm.dealValue}
              <input
                name="dealValue"
                inputMode="decimal"
                defaultValue={deal ? (deal.cents / 100).toFixed(2).replace(".", ",") : ""}
                className="rounded-md border bg-transparent px-3 py-1.5"
              />
            </label>
            <label className="grid gap-1 sm:col-span-2">
              {t.crm.notes}
              <textarea name="notes" rows={2} maxLength={4000} defaultValue={pipeline.notes} className="rounded-md border bg-transparent px-3 py-2" />
            </label>
            <div>
              <SubmitButton label={t.crm.save} pendingLabel={t.outreach.saving} secondary />
            </div>
          </form>
          <BlockForm slug={site.slug} back="/pipeline" t={t} />
        </>
      )}
    </li>
  );
}
