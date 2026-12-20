import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { fmt, getDictionary, intlLocale, type Dictionary } from "@/i18n";
import { formatPhone } from "@/lib/classify";
import { getEnv } from "@/lib/env";
import { formatUsdMicros } from "@/lib/money";
import {
  checkOutreach,
  composeMessages,
  contactOptions,
  getSender,
  isLocalUrl,
  OBJECTIONS,
  outreachFacts,
  type OutreachIssue,
} from "@/lib/outreach";
import { isDue, nextStep } from "@/lib/pipeline";
import { doNotContactList, matchesEntry, siteContactIds } from "@/lib/pipeline/do-not-contact";
import { previewUrl } from "@/lib/deploy/previews";
import { checkSite, goLiveChecklist, renderSite } from "@/lib/sitegen";
import type { SiteLanguage } from "@/lib/sitegen/strings";
import { isOutdatedOnline } from "@/lib/sitegen/publish";
import { fileSiteStore, isExpired, type StoredSite } from "@/lib/sitegen/store";

import { BlockForm, ContactLog, nextStepText, RecordForm } from "../pipeline/contact-forms";
import {
  addMediaAction,
  editSiteAction,
  hideReviewAction,
  publishAction,
  refreshReviewsAction,
  removeMediaAction,
  setBookingDemoAction,
  setReviewedAction,
  undoSiteAction,
  unpublishAction,
  writeOutreachAction,
} from "./actions";
import { MessageBox } from "./outreach-box";
import { SubmitButton } from "./submit-button";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function SitesPage({ searchParams }: { searchParams: SearchParams }) {
  const t = getDictionary();
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-12">
      <nav className="mb-8 text-sm opacity-60">
        <Link href="/" className="hover:underline">
          {t.app.name}
        </Link>{" "}
        / {t.nav.sites}
      </nav>
      <h1 className="text-3xl font-semibold tracking-tight">{t.sites.title}</h1>
      <p className="mt-2 max-w-2xl opacity-70">{t.sites.subtitle}</p>
      <Suspense>
        <SiteList searchParams={searchParams} t={t} />
      </Suspense>
    </main>
  );
}

async function SiteList({ searchParams, t }: { searchParams: SearchParams; t: Dictionary }) {
  await connection();
  const { error } = await searchParams;
  const [sites, optOuts] = await Promise.all([fileSiteStore().list(), doNotContactList().entries()]);
  const head = await headers();
  const origin = `${head.get("x-forwarded-proto") ?? "http"}://${head.get("host")}`;
  return (
    <>
      {typeof error === "string" && (
        <p className="mt-8 rounded-md bg-red-50 px-3 py-2 text-red-900 dark:bg-red-950 dark:text-red-200">
          {fmt(t.sites.error, { message: error })}
        </p>
      )}
      {sites.length === 0 ? (
        <p className="mt-8">
          {t.sites.empty}{" "}
          <Link href="/find" className="underline">
            {t.nav.find}
          </Link>
        </p>
      ) : (
        <ul className="mt-8 grid gap-8">
          {sites.map((site) => (
            <SiteCard
              key={site.slug}
              site={site}
              origin={origin}
              blocked={siteContactIds(site).some((ids) => matchesEntry(optOuts, ids))}
              t={t}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function SiteCard({ site, origin, blocked, t }: { site: StoredSite; origin: string; blocked: boolean; t: Dictionary }) {
  const { content } = site;
  if (blocked) {
    return (
      <li id={site.slug} className="border-t pt-6">
        <h2 className="text-xl font-semibold">{content.business.name}</h2>
        <p className="mt-1 text-sm">{site.published ? t.sites.publish.stillOnline : t.crm.blockedNote}</p>
        {site.published && <TakeDownForm slug={site.slug} t={t} />}
      </li>
    );
  }
  const href = `/preview/${site.slug}`;
  const issues = checkSite(content, renderSite(content, { mode: "preview", basePath: href }), href);
  const checklist = goLiveChecklist(content);
  const expired = isExpired(site);
  const domain = getEnv().PREVIEW_DOMAIN;
  const online = site.published && domain ? previewUrl(site.published.name, domain) : undefined;
  return (
    <li id={site.slug} className="grid gap-4 border-t pt-6 md:grid-cols-[20rem_1fr] md:gap-8">
      {site.hasOgImage && !expired ? (
        // eslint-disable-next-line @next/next/no-img-element -- generated per site, served by the preview route
        <img src={`${href}/og.png?v=${encodeURIComponent(site.updatedAt ?? site.createdAt)}`} alt="" width={1200} height={630} className="h-auto w-full rounded-md border" />
      ) : (
        <p className="text-sm opacity-70">{expired ? t.sites.expired : t.sites.noImage}</p>
      )}
      <div>
        <h2 className="text-xl font-semibold">{content.business.name}</h2>
        <p className="text-sm opacity-70">
          {content.business.address.city} ·{" "}
          {fmt(t.sites.expires, { date: new Date(site.expiresAt).toLocaleDateString(intlLocale()) })} ·{" "}
          {fmt(t.sites.cost, { cost: formatUsdMicros(site.costUsdMicros, intlLocale()) })}
        </p>
        {!expired && (
          <a href={`${href}?own`} target="_blank" className="mt-3 inline-block font-medium underline underline-offset-4">
            {t.sites.open}
          </a>
        )}
        {site.mode === "mock" && <p className="mt-3 text-sm opacity-80">{t.sites.mockNotice}</p>}
        <Publish site={site} online={online} canPublish={!issues.some((i) => i.severity === "error")} t={t} />
        <EditBox site={site} t={t} />
        <Extras site={site} t={t} />
        {issues.length > 0 && (
          <>
            <h3 className="mt-4 text-sm font-semibold">{t.sites.issuesTitle}</h3>
            <ul className="list-disc pl-5 text-sm">
              {issues.map((issue, i) => (
                <li key={i} className={issue.severity === "error" ? "text-red-700 dark:text-red-300" : ""}>
                  {fmt(t.sites.issues[issue.code], { detail: issue.detail })}
                </li>
              ))}
            </ul>
          </>
        )}
        {checklist.length > 0 && (
          <>
            <h3 className="mt-4 text-sm font-semibold">{t.sites.checklistTitle}</h3>
            <ul className="list-disc pl-5 text-sm opacity-80">
              {checklist.map((item) => (
                <li key={item}>{t.sites.checklist[item]}</li>
              ))}
            </ul>
          </>
        )}
        {!expired && (
          <Outreach site={site} link={online ?? `${origin}${href}`} siteHasErrors={issues.some((i) => i.severity === "error")} t={t} />
        )}
        <div className="mt-6">
          <BlockForm slug={site.slug} back="/sites" t={t} />
        </div>
      </div>
    </li>
  );
}

function TakeDownForm({ slug, t }: { slug: string; t: Dictionary }) {
  return (
    <form action={unpublishAction}>
      <input type="hidden" name="slug" value={slug} />
      <SubmitButton label={t.sites.publish.takeDown} pendingLabel={t.sites.publish.takingDown} secondary />
    </form>
  );
}

/** The public address of the preview. */
function Publish({ site, online, canPublish, t }: { site: StoredSite; online?: string; canPublish: boolean; t: Dictionary }) {
  const p = t.sites.publish;
  const env = getEnv();
  if (!env.PREVIEW_DOMAIN || !env.CLOUDFLARE_API_TOKEN) return <p className="mt-4 text-sm opacity-80">{p.notSetUp}</p>;
  const outdated = isOutdatedOnline(site);
  return (
    <div className="mt-4 grid gap-2 text-sm">
      {online ? (
        <p>
          {p.online}{" "}
          <a href={`${online}/?own`} target="_blank" className="font-medium underline underline-offset-4">
            {online.replace("https://", "")}
          </a>
        </p>
      ) : (
        <p className="opacity-80">{p.explain}</p>
      )}
      {outdated && <p className="text-red-700 dark:text-red-300">{p.outdated}</p>}
      <div className="flex flex-wrap gap-2">
        {canPublish && (
          <form action={publishAction}>
            <input type="hidden" name="slug" value={site.slug} />
            <SubmitButton label={online ? p.again : p.publish} pendingLabel={p.publishing} secondary={online !== undefined && !outdated} />
          </form>
        )}
        {online && <TakeDownForm slug={site.slug} t={t} />}
      </div>
    </div>
  );
}

/** Reviews, booking example, photos and logo. */
function Extras({ site, t }: { site: StoredSite; t: Dictionary }) {
  const x = t.sites.extras;
  const { content } = site;
  const slug = <input type="hidden" name="slug" value={site.slug} />;
  const hasMedia = content.gallery.length > 0 || content.logo !== undefined;
  return (
    <div className="mt-5 grid max-w-2xl gap-3 text-sm">
      <div className="flex flex-wrap gap-2">
        {site.mode === "live" && (
          <form action={refreshReviewsAction}>
            {slug}
            <SubmitButton label={content.reviews.length > 0 ? x.refreshReviews : x.addReviews} pendingLabel={x.gettingReviews} secondary />
          </form>
        )}
        {/* "Book an appointment" doesn't fit a restaurant or apartments. */}
        {(content.template === "beauty" || content.template === "trades") && <form action={setBookingDemoAction}>
          {slug}
          <input type="hidden" name="on" value={content.bookingDemo ? "0" : "1"} />
          <SubmitButton label={content.bookingDemo ? x.hideBooking : x.showBooking} pendingLabel={t.outreach.saving} secondary />
        </form>}
      </div>
      {content.reviews.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">{fmt(x.reviews, { count: content.reviews.length })}</summary>
          <ul className="mt-3 grid gap-3">
            {content.reviews.map((r, i) => (
              <li key={`${r.author}-${r.text}`} className="flex items-start justify-between gap-4">
                <span>
                  {r.text} <span className="opacity-70">({r.author})</span>
                </span>
                <form action={hideReviewAction}>
                  {slug}
                  <input type="hidden" name="index" value={i} />
                  <SubmitButton label={x.hideReview} pendingLabel={t.outreach.saving} secondary />
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary className="cursor-pointer font-medium">{fmt(x.media, { count: content.gallery.length })}</summary>
        <form key={site.updatedAt} action={addMediaAction} className="mt-3 grid gap-3">
          {slug}
          <label className="grid gap-1">
            {x.photos}
            <input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp" />
          </label>
          <label className="grid gap-1">
            {x.source}
            <select name="source" className="rounded-md border bg-transparent px-2 py-1.5">
              <option value="client">{x.sourceClient}</option>
              <option value="stock">{x.sourceStock}</option>
            </select>
          </label>
          <label className="grid gap-1">
            {x.logo}
            <input type="file" name="logo" accept="image/jpeg,image/png,image/webp,image/svg+xml" />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" name="allowed" required className="mt-1" />
            {x.allowed}
          </label>
          <div>
            <SubmitButton label={x.upload} pendingLabel={x.uploading} />
          </div>
        </form>
        {hasMedia && (
          <form action={removeMediaAction} className="mt-3">
            {slug}
            <SubmitButton label={x.remove} pendingLabel={t.outreach.saving} secondary />
          </form>
        )}
      </details>
    </div>
  );
}

function EditBox({ site, t }: { site: StoredSite; t: Dictionary }) {
  const report = site.lastEdit;
  const names = (parts: (keyof Dictionary["sites"]["parts"])[]) => parts.map((p) => t.sites.parts[p]).join(", ");
  const nothingElse = report?.changed.length === 0 && report.rejected.length === 0 && !report.notDone;
  return (
    <div className="mt-5">
      {/* The key empties the box after each change. */}
      <form key={`${site.updatedAt}-${report?.instruction}`} action={editSiteAction} className="grid max-w-2xl gap-2">
        <input type="hidden" name="slug" value={site.slug} />
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">{t.sites.editLabel}</span>
          <textarea
            name="instruction"
            required
            minLength={3}
            maxLength={2000}
            rows={2}
            placeholder={t.sites.editHint}
            className="rounded-md border bg-transparent px-3 py-2 text-base"
          />
        </label>
        <div>
          <SubmitButton label={t.sites.edit} pendingLabel={t.sites.editing} />
        </div>
      </form>
      {report && (
        <div role="status" className="mt-3 text-sm">
          {report.changed.length > 0 && <p>{fmt(t.sites.changed, { parts: names(report.changed) })}</p>}
          {report.rejected.length > 0 && (
            <p className="text-red-700 dark:text-red-300">{fmt(t.sites.rejected, { parts: names(report.rejected) })}</p>
          )}
          {report.notDone && <p>{fmt(t.sites.notDone, { detail: report.notDone })}</p>}
          {nothingElse && <p>{t.sites.unchanged}</p>}
        </div>
      )}
      {site.history.length > 0 && (
        <form action={undoSiteAction} className="mt-3">
          <input type="hidden" name="slug" value={site.slug} />
          <SubmitButton label={t.sites.undo} pendingLabel={t.sites.undoing} secondary />
        </form>
      )}
    </div>
  );
}

function Outreach({
  site,
  link,
  siteHasErrors,
  t,
}: {
  site: StoredSite;
  link: string;
  siteHasErrors: boolean;
  t: Dictionary;
}) {
  const o = t.outreach;
  const sender = getSender();
  const { content, outreach } = site;
  const live = getEnv().AI_PROVIDER_MODE === "live";

  const writeForm = (label: string, secondary: boolean) => (
    <form action={writeOutreachAction}>
      <input type="hidden" name="slug" value={site.slug} />
      <SubmitButton label={label} pendingLabel={o.writing} secondary={secondary} />
    </form>
  );
  if (!sender || !outreach) {
    return (
      <section className="mt-8">
        <h3 className="mb-2 text-lg font-semibold">{o.title}</h3>
        {sender ? writeForm(o.write, false) : <p className="text-sm">{o.noSender}</p>}
      </section>
    );
  }

  const issues: OutreachIssue[] = checkOutreach(outreach.parts, outreachFacts(content, site.online));
  // In demo mode everything is fake and local anyway, so only mention it.
  if (isLocalUrl(link)) issues.push({ code: "local_link", severity: live ? "error" : "warning", detail: "" });
  if (isOutdatedOnline(site)) issues.push({ code: "outdated_preview", severity: "error", detail: "" });
  if (live && site.mode === "mock") issues.push({ code: "demo_site", severity: "error", detail: "" });
  const blocked = siteHasErrors || issues.some((i) => i.severity === "error");
  const enabled = !blocked && site.reviewedAt !== undefined;

  const messages = composeMessages(outreach.parts, content.lang as SiteLanguage, sender, link);
  const options = contactOptions(content);
  const step = nextStep(site.pipeline);
  // Only the message whose turn it is can be copied, opened and recorded (docs/SALES.md §2).
  const turn = (kind: "first" | "followup") => enabled && step?.kind === kind && isDue(step);
  const box = { subject: messages.emailSubject, options, labels: o };
  const channels = options.map((x) => x.channel).filter((c) => c !== "call");
  const record = (kind: "first" | "followup") =>
    turn(kind) && <RecordForm slug={site.slug} kind={kind} channels={channels} back="/sites" t={t} />;
  return (
    <section className="mt-8 max-w-2xl">
      <h3 className="text-lg font-semibold">{o.title}</h3>
      {issues.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {issues.map((issue, i) => (
            <li key={i} className={issue.severity === "error" ? "text-red-700 dark:text-red-300" : ""}>
              {fmt(o.issues[issue.code], { detail: issue.detail })}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-sm">
        {blocked
          ? o.fixFirst
          : site.reviewedAt
            ? fmt(o.reviewed, { date: new Date(site.reviewedAt).toLocaleDateString(intlLocale()) })
            : o.reviewFirst}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!blocked && (
          <form action={setReviewedAction}>
            <input type="hidden" name="slug" value={site.slug} />
            <input type="hidden" name="reviewed" value={site.reviewedAt ? "0" : "1"} />
            <SubmitButton
              label={site.reviewedAt ? o.unmark : o.markReviewed}
              pendingLabel={o.saving}
              secondary={site.reviewedAt !== undefined}
            />
          </form>
        )}
        {writeForm(o.rewrite, true)}
      </div>
      <div className="mt-4 grid gap-2">
        <p className="text-sm font-medium">{nextStepText(site.pipeline, t)}</p>
        <ContactLog slug={site.slug} pipeline={site.pipeline} back="/sites" t={t} />
      </div>
      {/* Keys reset the boxes when the messages are written again. */}
      <div className="mt-5 grid gap-6">
        <MessageBox key={`first-${messages.first}`} title={o.first} text={messages.first} enabled={turn("first")} {...box} />
        {record("first")}
        <MessageBox key={`follow-${messages.followUp}`} title={o.followUp} text={messages.followUp} enabled={turn("followup")} {...box} />
        {record("followup")}
      </div>
      {options.some((x) => x.channel === "email") && (
        <p className="mt-3 text-sm">{fmt(o.emailSubject, { subject: messages.emailSubject })}</p>
      )}
      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-medium">{o.callScript}</summary>
        {content.business.phone && <p className="mt-2 text-sm">{formatPhone(content.business.phone)}</p>}
        <ol className="mt-2 list-decimal pl-5 text-sm">
          {messages.callScript.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </details>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium">{o.replies}</summary>
        <dl className="mt-2 grid gap-3 text-sm">
          {OBJECTIONS.map((key) => (
            <div key={key}>
              <dt className="opacity-70">{o.objections[key]}</dt>
              <dd>{messages.replies[key]}</dd>
            </div>
          ))}
        </dl>
      </details>
      <p className="mt-4 text-sm font-medium">{o.stop}</p>
    </section>
  );
}
