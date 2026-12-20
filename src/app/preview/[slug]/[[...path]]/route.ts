/** Serves generated preview sites on this computer (published ones: src/lib/deploy/worker.ts): /preview/<slug>, /preview/<slug>/zasebnost, /preview/<slug>/fonts/… */
import { PREVIEW_HEADERS as HEADERS } from "@/lib/deploy/worker";
import { viewDevice } from "@/lib/pipeline/views";
import { renderSite } from "@/lib/sitegen";
import { assertContactAllowed, DoNotContactError } from "@/lib/sitegen/create";
import { previewAuthor } from "@/lib/sitegen/publish";
import { fileSiteStore, isExpired } from "@/lib/sitegen/store";

export async function GET(request: Request, ctx: RouteContext<"/preview/[slug]/[[...path]]">) {
  const { slug, path = [] } = await ctx.params;
  const store = fileSiteStore();
  const site = await store.get(slug);
  if (!site) return new Response("Not found", { status: 404, headers: HEADERS });
  if (isExpired(site)) return new Response("Gone", { status: 410, headers: HEADERS });
  try {
    await assertContactAllowed(site, {});
  } catch (err) {
    // They asked us to stop, so their preview goes offline too.
    if (err instanceof DoNotContactError) return new Response("Gone", { status: 410, headers: HEADERS });
    throw err;
  }

  const key = path.join("/");
  if (path.length === 2 && path[0] === "media") {
    const data = await store.getMedia(slug, path[1]!);
    return data
      ? new Response(new Uint8Array(data), { headers: { ...HEADERS, "Content-Type": "image/webp" } })
      : new Response("Not found", { status: 404, headers: HEADERS });
  }
  if (key === "og.png") {
    const image = await store.getOgImage(slug);
    return image
      ? new Response(new Uint8Array(image), { headers: { ...HEADERS, "Content-Type": "image/png" } })
      : new Response("Not found", { status: 404, headers: HEADERS });
  }

  const device = key === "" ? viewDevice(request) : undefined;
  if (device) {
    await store.addView(slug, { at: new Date().toISOString(), device }).catch((err) => console.error("Counting a view failed:", err));
  }

  const basePath = `/preview/${slug}`;
  const origin = new URL(request.url).origin;
  const bundle = renderSite(site.content, {
    mode: "preview",
    author: previewAuthor(),
    basePath,
    siteUrl: `${origin}${basePath}`,
    hasOgImage: site.hasOgImage,
  });
  const file = bundle.get(key || "index.html") ?? bundle.get(`${key}.html`);
  if (!file) return new Response("Not found", { status: 404, headers: HEADERS });
  const body = typeof file.body === "string" ? file.body : new Uint8Array(file.body);
  return new Response(body, { headers: { ...HEADERS, "Content-Type": file.contentType } });
}
