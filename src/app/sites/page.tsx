import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { fmt, getDictionary, intlLocale, type Dictionary } from "@/i18n";
import { formatUsdMicros } from "@/lib/money";
import { checkSite, goLiveChecklist, renderSite } from "@/lib/sitegen";
import { fileSiteStore, isExpired, type StoredSite } from "@/lib/sitegen/store";

import { editSiteAction, undoSiteAction } from "./actions";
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
  const sites = await fileSiteStore().list();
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
            <SiteCard key={site.slug} site={site} t={t} />
          ))}
        </ul>
      )}
    </>
  );
}

function SiteCard({ site, t }: { site: StoredSite; t: Dictionary }) {
  const { content } = site;
  const href = `/preview/${site.slug}`;
  const issues = checkSite(content, renderSite(content, { mode: "preview", basePath: href }), href);
  const checklist = goLiveChecklist(content);
  const expired = isExpired(site);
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
          <a href={href} target="_blank" className="mt-3 inline-block font-medium underline underline-offset-4">
            {t.sites.open}
          </a>
        )}
        {site.mode === "mock" && <p className="mt-3 text-sm opacity-80">{t.sites.mockNotice}</p>}
        <EditBox site={site} t={t} />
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
      </div>
    </li>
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
