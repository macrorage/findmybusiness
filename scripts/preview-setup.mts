/**
 * `pnpm preview:setup`: creates or updates everything previews need on Cloudflare: storage, database,
 * the Worker, DNS and routes. Safe to run again; run it after changing src/lib/deploy/worker.ts.
 */
import { cloudflare, findDb, findKv, findZone, query, RESOURCE_NAME } from "../src/lib/deploy/cloudflare.ts";
import { PREVIEW_TABLES } from "../src/lib/deploy/schema.ts";
import { workerModules } from "../src/lib/deploy/worker-bundle.ts";

const token = process.env.CLOUDFLARE_API_TOKEN;
const domain = process.env.PREVIEW_DOMAIN;
if (!token || !domain) throw new Error("Set PREVIEW_DOMAIN and CLOUDFLARE_API_TOKEN in .env first");

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });
const { zoneId, accountId } = await findZone(token, domain);
console.log(`✓ ${domain}`);

// DNS first: an unexpected record must stop the setup before anything is created.
interface DnsRecord { name: string; type: string; proxied?: boolean }
const records = await cloudflare<DnsRecord[]>(token, `/zones/${zoneId}/dns_records?per_page=100`);
for (const name of [domain, `*.${domain}`]) {
  const existing = records.filter((r) => r.name === name && ["A", "AAAA", "CNAME"].includes(r.type));
  if (existing.some((r) => !r.proxied)) throw new Error(`${name} already has a DNS record that bypasses Cloudflare. Check it in the Cloudflare dashboard.`);
  // 100:: is a placeholder: the Worker answers before any server would be contacted.
  if (existing.length === 0) await cloudflare(token, `/zones/${zoneId}/dns_records`, post({ type: "AAAA", name, content: "100::", proxied: true }));
}
console.log("✓ DNS");

const kvId =
  (await findKv(token, accountId)) ??
  (await cloudflare<{ id: string }>(token, `/accounts/${accountId}/storage/kv/namespaces`, post({ title: RESOURCE_NAME }))).id;
const dbId =
  (await findDb(token, accountId)) ??
  (await cloudflare<{ uuid: string }>(token, `/accounts/${accountId}/d1/database`, post({ name: RESOURCE_NAME, primary_location_hint: "eeur" }))).uuid;
for (const sql of PREVIEW_TABLES) await query(token, { accountId, dbId }, sql);
console.log("✓ storage");

const form = new FormData();
form.set(
  "metadata",
  JSON.stringify({
    main_module: "worker.js",
    compatibility_date: "2026-06-01",
    observability: { enabled: false }, // request logs would hold visitors' IP addresses
    bindings: [
      { type: "kv_namespace", name: "FILES", namespace_id: kvId },
      { type: "d1", name: "DB", id: dbId },
      { type: "plain_text", name: "DOMAIN", text: domain },
    ],
  }),
);
for (const { name, code } of workerModules()) form.set(name, new File([code], name, { type: "application/javascript+module" }));
await cloudflare(token, `/accounts/${accountId}/workers/scripts/${RESOURCE_NAME}`, { method: "PUT", body: form });
console.log("✓ worker");

const routes = await cloudflare<{ pattern: string; script?: string }[]>(token, `/zones/${zoneId}/workers/routes`);
for (const pattern of [`${domain}/*`, `*.${domain}/*`]) {
  const existing = routes.find((r) => r.pattern === pattern);
  if (existing && existing.script !== RESOURCE_NAME) throw new Error(`${pattern} is already used by another Worker`);
  if (!existing) await cloudflare(token, `/zones/${zoneId}/workers/routes`, post({ pattern, script: RESOURCE_NAME }));
}
console.log(`✓ routes\nDone: https://${domain}`);
