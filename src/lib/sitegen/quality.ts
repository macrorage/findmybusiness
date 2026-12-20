/**
 * Automatic checks on every generated site (PRODUCT §11) and the list of things still missing
 * before it can go live. Accessibility (axe) runs in tests/sitegen/site.browser.test.ts.
 */
import type { SiteBundle } from "./render";
import type { SiteContent } from "./schema";
import { siteStrings } from "./strings";

export type IssueCode = "placeholder_text" | "contact_in_copy" | "number_in_copy" | "wrong_lang" | "missing_page" | "broken_link";
export interface SiteIssue {
  code: IssueCode;
  /** error = don't show this to the prospect; warning = a human must check it. */
  severity: "error" | "warning";
  detail: string;
}

function copyTexts(c: SiteContent): string[] {
  const { seo, hero, services, about } = c.copy;
  return [
    seo.title, seo.description, hero.eyebrow ?? "", hero.headline, hero.subline, hero.ctaLabel,
    ...services.flatMap((s) => [s.name, s.description ?? ""]),
    about.heading, about.body,
  ].filter(Boolean);
}

export function checkSite(content: SiteContent, bundle: SiteBundle, basePath = ""): SiteIssue[] {
  const issues: SiteIssue[] = [];
  const add = (severity: SiteIssue["severity"], code: IssueCode, detail: string) => issues.push({ severity, code, detail });

  for (const text of copyTexts(content)) {
    if (/lorem ipsum|\bTODO\b|\{\{|\}\}|\[|\bundefined\b/i.test(text)) add("error", "placeholder_text", text.slice(0, 120));
    // The AI must never write contact data: it comes from the listing only.
    if (/@|https?:|www\.|\+?\d[\d\s/().-]{6,}\d/i.test(text)) add("error", "contact_in_copy", text.slice(0, 120));
    // Numbers ("since 1995", "20 years") can be invented, unless they are part of the business name.
    else if (/\d/.test(text.replaceAll(content.business.name, ""))) add("warning", "number_in_copy", text.slice(0, 120));
  }

  const t = siteStrings(content.lang);
  for (const file of ["index.html", `${t.legalSlug}.html`, `${t.privacySlug}.html`]) {
    if (!bundle.has(file)) add("error", "missing_page", file);
  }

  for (const [path, file] of bundle) {
    if (!path.endsWith(".html") || typeof file.body !== "string") continue;
    const page = file.body;
    if (!page.includes(`<html lang="${content.lang}">`)) add("error", "wrong_lang", path);
    for (const [, href] of page.matchAll(/\shref="([^"]*)"/g)) {
      if (!linkWorks(href!, page, bundle, basePath)) add("error", "broken_link", `${path}: ${href}`);
    }
  }
  return issues;
}

function linkWorks(href: string, page: string, bundle: SiteBundle, basePath: string): boolean {
  if (/^(tel:|viber:|mailto:|https:)/.test(href)) return true;
  if (href.startsWith("#")) return href.length > 1 && page.includes(` id="${href.slice(1)}"`);
  if (!href.startsWith(`${basePath}/`) && href !== basePath) return false;
  const path = href.slice(basePath.length).replace(/^\//, "");
  return path === "" || bundle.has(path) || bundle.has(`${path}.html`);
}

export type GoLiveItem = "services" | "legal_details" | "confirm_chat" | "opening_hours" | "email" | "street" | "photos" | "booking";

/** What to ask the client for before the site goes on their own domain. */
export function goLiveChecklist(c: SiteContent): GoLiveItem[] {
  // Services start from the trade's usual list, so the client must always confirm them.
  const items: GoLiveItem[] = ["services"];
  if (!c.legal.regNumber || !c.legal.vatId) items.push("legal_details");
  if (c.contact.channels.some((k) => k === "viber" || k === "whatsapp")) items.push("confirm_chat");
  if (c.business.hours.length === 0) items.push("opening_hours");
  if (!c.business.email && !c.legal.email) items.push("email");
  if (!c.business.address.street) items.push("street");
  if (!c.gallery.some((g) => g.source === "client")) items.push("photos");
  if (c.bookingDemo) items.push("booking");
  return items;
}
