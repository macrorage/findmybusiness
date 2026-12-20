"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertUnauthenticatedAllowed } from "@/lib/access";
import { blockContact, blockSite, recordContact, undoLastContact, updatePipeline } from "@/lib/pipeline/service";

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function recordContactAction(form: FormData): Promise<void> {
  await run(form, () => recordContact(text(form, "slug"), text(form, "kind"), text(form, "channel")));
}

export async function undoContactAction(form: FormData): Promise<void> {
  await run(form, () => undoLastContact(text(form, "slug")));
}

export async function updatePipelineAction(form: FormData): Promise<void> {
  await run(form, () =>
    updatePipeline(text(form, "slug"), { outcome: text(form, "outcome"), notes: text(form, "notes"), dealValue: text(form, "dealValue") }),
  );
}

export async function blockSiteAction(form: FormData): Promise<void> {
  await run(form, () => blockSite(text(form, "slug"), text(form, "reason")));
}

export async function blockContactAction(form: FormData): Promise<void> {
  await run(form, () => blockContact(text(form, "contact"), text(form, "reason")));
}

/** Do the work, then return to the page the form was on. */
async function run(form: FormData, work: () => Promise<{ slug: string } | void>): Promise<never> {
  const page = form.get("back") === "/sites" ? "/sites" : "/pipeline";
  let target: string;
  try {
    assertUnauthenticatedAllowed("Pipeline changes");
    const site = await work();
    target = site ? `${page}#${site.slug}` : `${page}?blocked=1`;
  } catch (err) {
    console.error("pipeline action:", err);
    const message = err instanceof Error ? err.message : String(err);
    target = `${page}?error=${encodeURIComponent(message.slice(0, 200))}`;
  }
  revalidatePath("/sites");
  revalidatePath("/pipeline");
  redirect(target); // outside try: redirect() works by throwing
}
