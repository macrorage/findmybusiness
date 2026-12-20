/**
 * Runs on Cloudflare, not in the app: serves published previews at https://<name>.<domain>.
 * Files are in KV, the list of published sites and the views in D1. `scripts/preview-setup.mts`
 * uploads this file together with `pipeline/views.ts`, so import nothing else here.
 */
import { viewDevice } from "../pipeline/views";

/** The few Cloudflare calls used here, so the app doesn't need Cloudflare's global types. */
interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
export interface WorkerEnv {
  DOMAIN: string;
  DB: { prepare(sql: string): Statement };
  FILES: { getWithMetadata(key: string, type: "arrayBuffer"): Promise<{ value: ArrayBuffer | null; metadata: unknown }> };
}

export const PREVIEW_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  // Generated sites have no scripts and load nothing from elsewhere; make the browser enforce it.
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  "Cache-Control": "private, no-store",
};

/** Enough to see interest; stops a runaway client from filling the database. */
const MAX_VIEWS = 1000;

function page(status: number, title: string, text: string): Response {
  const body = `<!doctype html><html lang="sl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font:18px/1.5 system-ui,sans-serif;max-width:34rem;margin:15vh auto;padding:0 1.25rem"><h1 style="font-size:1.6rem">${title}</h1><p>${text}</p></body></html>`;
  return new Response(body, { status, headers: { ...PREVIEW_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
}

const worker = {
  async fetch(request: Request, env: WorkerEnv, ctx: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    if (url.protocol === "http:") return Response.redirect(`https://${url.host}${url.pathname}${url.search}`, 301);
    if (url.hostname === env.DOMAIN || url.hostname === `www.${env.DOMAIN}`) {
      return url.pathname === "/"
        ? page(200, "Predogledi spletnih strani", "Tukaj so začasni predlogi spletnih strani za lokalna podjetja. Vsak predlog ima svoj naslov, na strani pa piše, kdo ga je pripravil.")
        : page(404, "Strani ni", "Preverite, ali je naslov pravilen.");
    }

    const name = url.hostname.slice(0, -env.DOMAIN.length - 1);
    const site = await env.DB.prepare("SELECT slug, version, expires_at FROM sites WHERE name = ?")
      .bind(name)
      .first<{ slug: string; version: string; expires_at: string }>();
    if (!site) return page(404, "Predogleda ni", "Naslov ni pravilen ali pa je bil predogled umaknjen.");
    if (new Date(site.expires_at) <= new Date()) return page(410, "Predogled je potekel", "Za nov predogled se obrnite na osebo, ki vam ga je poslala.");

    const key = url.pathname.replace(/^\/+|\/+$/g, "") || "index.html";
    const read = (path: string) => env.FILES.getWithMetadata(`${name}/${site.version}/${path}`, "arrayBuffer");
    let file = await read(key);
    if (!file.value && !key.includes(".")) file = await read(`${key}.html`);
    if (!file.value) return page(404, "Strani ni", "Preverite, ali je naslov pravilen.");

    const device = key === "index.html" ? viewDevice(request) : undefined;
    if (device) {
      const count = env.DB.prepare(
        "INSERT INTO views (slug, at, device) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM views WHERE slug = ?1) < ?4",
      ).bind(site.slug, new Date().toISOString(), device, MAX_VIEWS);
      ctx.waitUntil(count.run());
    }
    const { contentType } = file.metadata as { contentType: string };
    return new Response(request.method === "HEAD" ? null : file.value, { headers: { ...PREVIEW_HEADERS, "Content-Type": contentType } });
  },
};
export default worker;
