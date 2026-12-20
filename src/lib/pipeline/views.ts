/** Preview views (PRODUCT §5.6): time and device type only. No IP, no cookies, no user-agent stored. */
export const DEVICES = ["mobile", "tablet", "desktop", "unknown"] as const;
export type Device = (typeof DEVICES)[number];
export interface PreviewView {
  at: string;
  device: Device;
}

/** Device of a person opening the preview, or undefined for anything that shouldn't count. */
export function viewDevice(request: Request): Device | undefined {
  const h = request.headers;
  if (request.method !== "GET") return undefined;
  if (new URL(request.url).searchParams.has("own")) return undefined; // the link on /sites
  if (h.get("sec-fetch-site") === "same-origin") return undefined; // moving around inside the preview
  if (/prefetch|preview/i.test(`${h.get("purpose")} ${h.get("sec-purpose")}`)) return undefined;
  const ua = h.get("user-agent") ?? "";
  // Chat apps fetch links to draw the preview card; those programs don't identify as a browser or say "bot".
  if (!ua.startsWith("Mozilla/") || /bot\b|crawl|spider|facebookexternalhit|whatsapp\/|headless|preview/i.test(ua)) return undefined;
  if (/ipad|tablet|android(?!.*mobile)/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return /windows|macintosh|linux|cros/i.test(ua) ? "desktop" : "unknown";
}
