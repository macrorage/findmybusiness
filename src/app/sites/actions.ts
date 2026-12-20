"use server";

import { redirect } from "next/navigation";
import { assertUnauthenticatedAllowed } from "@/lib/access";
import { ProspectSchema } from "@/lib/prospect";
import { createPreviewSite } from "@/lib/sitegen/create";

/** Form action behind "Make site". The lead travels in the form, so a paid search isn't repeated. */
export async function createSiteAction(formData: FormData): Promise<void> {
  let target: string;
  try {
    assertUnauthenticatedAllowed("New sites");
    const prospect = ProspectSchema.parse(JSON.parse(String(formData.get("prospect"))));
    const site = await createPreviewSite({ prospect, tradeId: String(formData.get("trade")) });
    target = `/sites#${site.slug}`;
  } catch (err) {
    console.error("createSiteAction:", err);
    const message = err instanceof Error ? err.message : String(err);
    target = `/sites?error=${encodeURIComponent(message.slice(0, 200))}`;
  }
  redirect(target); // outside try: redirect() works by throwing
}
