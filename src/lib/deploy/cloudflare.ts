/** Cloudflare REST API: only what previews need. Also used by scripts/preview-setup.mts, so no "@/" imports. */
export const RESOURCE_NAME = "spletko-previews";

export class CloudflareError extends Error {}

/** One request. Never put the token or the URL (it has the account ID) in an error. */
export async function cloudflare<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, { ...init, headers, signal: AbortSignal.timeout(60_000) });
  const data = (await res.json().catch(() => undefined)) as
    | { success: boolean; result: T; errors?: { code: number; message: string }[] }
    | undefined;
  if (!res.ok || !data?.success) {
    const reason = data?.errors?.map((e) => `${e.message} (${e.code})`).join(", ");
    throw new CloudflareError(`Cloudflare: ${reason || `HTTP ${res.status}`}`);
  }
  return data.result;
}

export interface Zone {
  zoneId: string;
  accountId: string;
}

/** The account ID comes from the domain, so the user only has to provide a token. */
export async function findZone(token: string, domain: string): Promise<Zone> {
  const [zone] = await cloudflare<{ id: string; account: { id: string } }[]>(token, `/zones?name=${encodeURIComponent(domain)}`);
  if (!zone) throw new CloudflareError(`Cloudflare: the key has no access to ${domain}`);
  return { zoneId: zone.id, accountId: zone.account.id };
}

export interface Resources {
  accountId: string;
  kvId: string;
  dbId: string;
}

export async function findKv(token: string, accountId: string): Promise<string | undefined> {
  const all = await cloudflare<{ id: string; title: string }[]>(token, `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
  return all.find((n) => n.title === RESOURCE_NAME)?.id;
}

export async function findDb(token: string, accountId: string): Promise<string | undefined> {
  const all = await cloudflare<{ uuid: string; name: string }[]>(token, `/accounts/${accountId}/d1/database?name=${RESOURCE_NAME}`);
  return all.find((d) => d.name === RESOURCE_NAME)?.uuid;
}

export async function query<T>(token: string, r: Pick<Resources, "accountId" | "dbId">, sql: string, params: string[] = []): Promise<T[]> {
  const [first] = await cloudflare<{ results: T[] }[]>(token, `/accounts/${r.accountId}/d1/database/${r.dbId}/query`, {
    method: "POST",
    body: JSON.stringify({ sql, params }),
  });
  return first?.results ?? [];
}
