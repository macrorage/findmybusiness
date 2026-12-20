/** Serves generated preview sites: /preview/<slug>, /preview/<slug>/zasebnost, /preview/<slug>/fonts/… */
import { getEnv } from "@/lib/env";
import { renderSite } from "@/lib/sitegen";
import { fileSiteStore, isExpired } from "@/lib/sitegen/store";

const HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  // Generated sites have no scripts and load nothing from elsewhere; make the browser enforce it.
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  "Cache-Control": "private, no-store",
};

export async function GET(request: Request, ctx: RouteContext<"/preview/[slug]/[[...path]]">) {
  const { slug, path = [] } = await ctx.params;
  const store = fileSiteStore();
  const site = await store.get(slug);
  if (!site) return new Response("Not found", { status: 404, headers: HEADERS });
  if (isExpired(site)) return new Response("Gone", { status: 410, headers: HEADERS });

  const key = path.join("/");
  if (key === "og.png") {
    const image = await store.getOgImage(slug);
    return image
      ? new Response(new Uint8Array(image), { headers: { ...HEADERS, "Content-Type": "image/png" } })
      : new Response("Not found", { status: 404, headers: HEADERS });
  }

  const basePath = `/preview/${slug}`;
  const origin = getEnv().PREVIEW_BASE_URL ?? new URL(request.url).origin;
  const bundle = renderSite(site.content, {
    mode: "preview",
    basePath,
    siteUrl: `${origin}${basePath}`,
    hasOgImage: site.hasOgImage,
  });
  const file = bundle.get(key || "index.html") ?? bundle.get(`${key}.html`);
  if (!file) return new Response("Not found", { status: 404, headers: HEADERS });
  const body = typeof file.body === "string" ? file.body : new Uint8Array(file.body);
  return new Response(body, { headers: { ...HEADERS, "Content-Type": file.contentType } });
}
