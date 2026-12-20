/** Publishes invented sites through the real client code into Cloudflare's own runtime, running locally. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Miniflare } from "miniflare";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cloudflareHost, readableName } from "@/lib/deploy/previews";
import { PREVIEW_TABLES } from "@/lib/deploy/schema";
import { workerModules } from "@/lib/deploy/worker-bundle";
import { fileDoNotContactList } from "@/lib/pipeline/do-not-contact";
import { blockContact, blockSite } from "@/lib/pipeline/service";
import { createPreviewSite, editPreviewSite } from "@/lib/sitegen/create";
import { isOutdatedOnline, publishPreview, unpublishPreview } from "@/lib/sitegen/publish";
import { fileSiteStore } from "@/lib/sitegen/store";
import { loadGoldenSet } from "../golden/golden";

const DOMAIN = "previews.test";
const PHONE = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" };
const golden = loadGoldenSet();
const lead = (i: number) => ({ prospect: golden[i]!.prospect, tradeId: golden[i]!.trade });

let mf: Miniflare;
let dir: string;
let deps: ReturnType<typeof makeDeps>;
let failing = false;
const makeDeps = (d: string) => ({
  store: fileSiteStore(join(d, "sites")),
  doNotContact: fileDoNotContactList(join(d, "dnc.json")),
  ogImage: async () => Buffer.from("png"),
  previews: cloudflareHost("test-token", DOMAIN),
});

/** Answers the REST calls from the local database and storage. */
async function fakeApi(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  if (url.host !== "api.cloudflare.com") throw new Error(`Unexpected request to ${url.host}`);
  if (failing) return Response.json({ success: false, errors: [{ code: 1, message: "down" }] }, { status: 500 });
  const ok = (result: unknown) => Response.json({ success: true, result });
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const path = url.pathname.replace("/client/v4", "");
  const kv = await mf.getKVNamespace("FILES");
  if (path === "/zones") return ok([{ id: "z", account: { id: "a" } }]);
  if (path.endsWith("/namespaces")) return ok([{ id: "kv", title: "spletko-previews" }]);
  if (path.endsWith("/database")) return ok([{ uuid: "db", name: "spletko-previews" }]);
  if (path.endsWith("/query")) {
    const statement = (await mf.getD1Database("DB")).prepare(body.sql).bind(...body.params);
    return ok([{ results: (await statement.all()).results }]);
  }
  if (path.endsWith("/bulk")) {
    for (const f of body) await kv.put(f.key, Buffer.from(f.value, "base64"), { expiration: f.expiration, metadata: f.metadata });
    return ok(null);
  }
  if (path.endsWith("/keys")) return ok((await kv.list({ prefix: url.searchParams.get("prefix")! })).keys.map((k) => ({ name: k.name })));
  if (path.endsWith("/bulk/delete")) {
    for (const key of body) await kv.delete(key);
    return ok(null);
  }
  throw new Error(`Unexpected call: ${path}`);
}

const open = (url: string, headers: Record<string, string> = PHONE) => mf.dispatchFetch(url, { headers, redirect: "manual" });

beforeAll(async () => {
  mf = new Miniflare({
    modules: workerModules().map((m) => ({ type: "ESModule" as const, path: m.name, contents: m.code })),
    compatibilityDate: "2026-06-01",
    kvNamespaces: ["FILES"],
    d1Databases: ["DB"],
    bindings: { DOMAIN },
  });
  await mf.ready;
}, 60_000);
afterAll(() => mf.dispose());

beforeEach(async () => {
  failing = false;
  vi.stubGlobal("fetch", fakeApi);
  const db = await mf.getD1Database("DB");
  for (const table of ["sites", "views"]) await db.prepare(`DROP TABLE IF EXISTS ${table}`).run();
  for (const sql of PREVIEW_TABLES) await db.prepare(sql).run();
  dir = await mkdtemp(join(tmpdir(), "spletko-"));
  deps = makeDeps(dir);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe("published previews", () => {
  it("serve every page, image and font, hidden from search engines", async () => {
    const { slug } = await createPreviewSite(lead(0), deps);
    const { published } = await publishPreview(slug, deps);
    expect(published!.name).toBe(readableName(slug));
    const base = `https://${published!.name}.${DOMAIN}`;

    const home = await open(`${base}/`);
    const html = await home.text();
    expect(home.status).toBe(200);
    expect(home.headers.get("x-robots-tag")).toContain("noindex");
    expect(home.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(html).toContain(golden[0]!.prospect.name);
    expect(html).toContain(`content="${base}/og.png"`);

    const links = [...html.matchAll(/(?:href|src)="(\/[^"#?]*)"/g)].map((m) => m[1]!);
    const fonts = [...html.matchAll(/url\(["']?(\/[^"')]+)/g)].map((m) => m[1]!);
    expect(fonts.length).toBeGreaterThan(0);
    for (const path of new Set([...links, ...fonts, "/og.png"])) expect((await open(base + path)).status, path).toBe(200);
    expect((await open(`${base}/nope`)).status).toBe(404);
    expect((await open(`http://${published!.name}.${DOMAIN}/`)).status).toBe(301);
  });

  it("keep serving the old version until published again", async () => {
    const { slug } = await createPreviewSite(lead(0), { ...deps, now: new Date(Date.now() - 60_000) });
    const { published } = await publishPreview(slug, deps);
    const url = `https://${published!.name}.${DOMAIN}/`;
    const before = await (await open(url)).text();
    const edited = await editPreviewSite(slug, "naslov: Nov napis", { ...deps, now: new Date(Date.now() + 1000) });
    expect(edited.lastEdit!.changed).toContain("hero");
    expect(isOutdatedOnline(edited)).toBe(true);
    expect(await (await open(url)).text()).toBe(before);
    const again = await publishPreview(slug, { ...deps, now: new Date(Date.now() + 2000) });
    expect(isOutdatedOnline(again)).toBe(false);
    expect(await (await open(url)).text()).toContain("Nov napis");
  });

  it("stop when expired, withdrawn or never published", async () => {
    const { slug } = await createPreviewSite(lead(0), deps);
    const { published } = await publishPreview(slug, deps);
    const url = `https://${published!.name}.${DOMAIN}/`;
    const db = await mf.getD1Database("DB");
    await db.prepare("UPDATE sites SET expires_at = '2020-01-01T00:00:00.000Z'").run();
    expect((await open(url)).status).toBe(410);
    expect((await unpublishPreview(slug, deps)).published).toBeUndefined();
    expect((await open(url)).status).toBe(404);
    expect((await (await mf.getKVNamespace("FILES")).list()).keys).toEqual([]);
    expect((await open(`https://${DOMAIN}/`)).status).toBe(200);
  });

  it("count people, not chat apps or the owner", async () => {
    const { slug } = await createPreviewSite(lead(0), deps);
    const { published } = await publishPreview(slug, deps);
    const url = `https://${published!.name}.${DOMAIN}/`;
    await open(url);
    await open(`${url}?own`);
    await open(url, { "user-agent": "WhatsApp/2.23" });
    await open(`${url}favicon.svg`);
    await vi.waitFor(async () => expect((await deps.previews.views()).get(slug)).toMatchObject([{ device: "mobile" }]));
  });

  it("never share an address between two businesses", async () => {
    const first = await createPreviewSite(lead(0), deps);
    const other = lead(1);
    const second = await createPreviewSite({ ...other, prospect: { ...other.prospect, name: golden[0]!.prospect.name } }, deps);
    const a = await publishPreview(first.slug, deps);
    const b = await publishPreview(second.slug, deps);
    expect(b.published!.name).toBe(second.slug);
    const files = new Map([["index.html", { contentType: "text/html", body: "x" }]]);
    await expect(
      deps.previews.publish({ name: a.published!.name, slug: second.slug, expiresAt: a.expiresAt, files }),
    ).rejects.toThrow();
  });

  it("go offline when the business opts out, and say so when that fails", async () => {
    const { slug } = await createPreviewSite(lead(0), deps);
    const { published } = await publishPreview(slug, deps);
    const url = `https://${published!.name}.${DOMAIN}/`;
    failing = true;
    await expect(blockContact(golden[0]!.prospect.phone!, "asked", deps)).rejects.toThrow(/STILL ONLINE/);
    failing = false;
    await expect(publishPreview(slug, deps)).rejects.toThrow(/do-not-contact/);
    await blockSite(slug, "asked", deps);
    expect((await open(url)).status).toBe(404);
  });
});

it("readable names drop only the random part", () => {
  expect(readableName("salon-ana-1a2b3c4d")).toBe("salon-ana");
  expect(readableName("1a2b3c4d")).toBe("1a2b3c4d");
  expect(readableName("www-1a2b3c4d")).toBe("www-1a2b3c4d");
});
