"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertUnauthenticatedAllowed } from "@/lib/access";
import { ProspectSchema } from "@/lib/prospect";
import {
  addSiteMedia,
  createPreviewSite,
  editPreviewSite,
  hideSiteReview,
  refreshSiteReviews,
  removeSiteMedia,
  setBookingDemo,
  setSiteReviewed,
  undoPreviewSite,
  writeSiteOutreach,
} from "@/lib/sitegen/create";
import { publishPreview, unpublishPreview } from "@/lib/sitegen/publish";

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

export async function refreshReviewsAction(formData: FormData): Promise<void> {
  await run(() => refreshSiteReviews(String(formData.get("slug"))));
}

export async function hideReviewAction(formData: FormData): Promise<void> {
  await run(() => hideSiteReview(String(formData.get("slug")), Number(formData.get("index"))));
}

export async function setBookingDemoAction(formData: FormData): Promise<void> {
  await run(() => setBookingDemo(String(formData.get("slug")), formData.get("on") === "1"));
}

export async function addMediaAction(formData: FormData): Promise<void> {
  await run(async () => {
    if (formData.get("allowed") !== "on") throw new Error("Confirm that you may use the images");
    // An empty file input arrives as a file with no bytes.
    const files = async (name: string) =>
      Promise.all(formData.getAll(name).flatMap((f) => (f instanceof File && f.size > 0 ? [f.arrayBuffer().then((b) => Buffer.from(b))] : [])));
    const [photos, logos] = await Promise.all([files("photos"), files("logo")]);
    const source = formData.get("source") === "stock" ? "stock" : "client";
    return addSiteMedia(String(formData.get("slug")), { photos, source, logo: logos[0] });
  });
}

export async function removeMediaAction(formData: FormData): Promise<void> {
  await run(() => removeSiteMedia(String(formData.get("slug"))));
}

export async function publishAction(formData: FormData): Promise<void> {
  await run(() => publishPreview(String(formData.get("slug"))));
}

export async function unpublishAction(formData: FormData): Promise<void> {
  await run(() => unpublishPreview(String(formData.get("slug"))));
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
