"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertUnauthenticatedAllowed } from "@/lib/access";
import { ProspectSchema } from "@/lib/prospect";
import { createPreviewSite, editPreviewSite, setSiteReviewed, undoPreviewSite, writeSiteOutreach } from "@/lib/sitegen/create";

/** Form action behind "Make site". The lead travels in the form, so a paid search isn't repeated. */
export async function createSiteAction(formData: FormData): Promise<void> {
  await run(() => {
    const prospect = ProspectSchema.parse(JSON.parse(String(formData.get("prospect"))));
    return createPreviewSite({ prospect, tradeId: String(formData.get("trade")) });
  });
}

export async function editSiteAction(formData: FormData): Promise<void> {
  await run(() => editPreviewSite(String(formData.get("slug")), String(formData.get("instruction"))));
}

export async function undoSiteAction(formData: FormData): Promise<void> {
  await run(() => undoPreviewSite(String(formData.get("slug"))));
}

export async function writeOutreachAction(formData: FormData): Promise<void> {
  await run(() => writeSiteOutreach(String(formData.get("slug"))));
}

export async function setReviewedAction(formData: FormData): Promise<void> {
  await run(() => setSiteReviewed(String(formData.get("slug")), formData.get("reviewed") === "1"));
}

/** Do the work, then go to the site's card, or show the error on /sites. */
async function run(work: () => Promise<{ slug: string }>): Promise<never> {
  let target: string;
  try {
    assertUnauthenticatedAllowed("Creating and editing sites");
    target = `/sites#${(await work()).slug}`;
  } catch (err) {
    console.error("sites action:", err);
    const message = err instanceof Error ? err.message : String(err);
    target = `/sites?error=${encodeURIComponent(message.slice(0, 200))}`;
  }
  revalidatePath("/sites"); // else the browser shows its cached copy of the page after the redirect
  redirect(target); // outside try: redirect() works by throwing
}
