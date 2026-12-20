/**
 * Google reviews of one business via DataForSEO (task based: post, then poll).
 * Docs checked 2026-12-20: https://docs.dataforseo.com/v3/business_data/google/reviews/task_post/
 * Seen live: 30 reviews, priority 2 → 16 s, 0.0045 USD.
 */
import { z } from "zod";
import { requireEnv } from "@/lib/env";
import { COUNTRY_LOCATION_NAMES } from "@/lib/maps/dataforseo";
import type { CountryCode } from "@/lib/maps";
import type { Prospect } from "@/lib/prospect";

export type Review = Prospect["reviews"][number];

const ENDPOINT = "https://api.dataforseo.com/v3/business_data/google/reviews";
const DEPTH = 30;
/** One large quote and four smaller ones fill the layout evenly. */
const MAX_REVIEWS = 5;

const Item = z.object({
  type: z.literal("google_reviews_search"),
  rating: z.object({ value: z.number() }).nullish(),
  profile_name: z.string().nullish(),
  review_text: z.string().nullish(),
  /** Only set when review_text is Google's translation. */
  original_review_text: z.string().nullish(),
  original_language: z.string().nullish(),
  timestamp: z.string().nullish(),
});

const Response = z.object({
  status_code: z.number(),
  status_message: z.string(),
  cost: z.number().nullish(),
  tasks: z
    .array(
      z.object({
        id: z.string(),
        status_code: z.number(),
        status_message: z.string(),
        cost: z.number().nullish(),
        result: z.array(z.object({ items: z.array(z.unknown()).nullish() })).nullish(),
      }),
    )
    .nullish(),
});

/** "ana testna" → "Ana T.": enough to attribute the quote, without spreading full names further. */
export function shortAuthor(name: string): string {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
  const last = rest.at(-1)?.match(/\p{L}/u)?.[0];
  return (last ? `${cap(first)} ${last.toLocaleUpperCase()}.` : cap(first)).slice(0, 60);
}

/** "Fuuuull cooool": kind, but not what a business wants on its page. */
const SHOUTING = /(\p{L})\1{3}/iu;

/**
 * The reviews worth showing: rated 4 or 5, long enough to say something, short enough to quote
 * whole. The site's language first, then the ones that say the most, then the newest.
 */
export function pickReviews(items: unknown[], lang: string): Review[] {
  const usable = items.flatMap((raw) => {
    const parsed = Item.safeParse(raw);
    if (!parsed.success) return [];
    const i = parsed.data;
    const text = (i.original_review_text ?? i.review_text ?? "").replace(/\s+/g, " ").trim();
    const rating = i.rating?.value ?? 0;
    const letters = text.match(/\p{L}/gu)?.length ?? 0;
    if (!i.profile_name?.trim() || !Number.isInteger(rating) || rating < 4 || letters < 25 || text.length > 400 || SHOUTING.test(text)) return [];
    const review: Review = {
      author: shortAuthor(i.profile_name),
      rating,
      text,
      date: i.timestamp?.match(/^\d{4}-\d{2}-\d{2}/)?.[0],
      lang: i.original_language ?? undefined,
    };
    return [review];
  });
  const local = (r: Review) => Number(!r.lang || r.lang === lang);
  // Past about 150 characters longer isn't better, so the newest of those leads.
  const weight = (r: Review) => Math.min(r.text.length, 150);
  return usable
    .sort((a, b) => local(b) - local(a) || b.rating - a.rating || weight(b) - weight(a) || (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, MAX_REVIEWS);
}

export interface ReviewsResult {
  reviews: Review[];
  costUsdMicros: number;
}
export type FetchReviews = (q: { placeId: string; country: string; lang: string }) => Promise<ReviewsResult>;

async function call(path: string, body?: unknown) {
  const auth = Buffer.from(`${requireEnv("DATAFORSEO_LOGIN")}:${requireEnv("DATAFORSEO_PASSWORD")}`).toString("base64");
  const response = await fetch(`${ENDPOINT}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const res = Response.parse(await response.json());
  const task = res.tasks?.[0];
  if (res.status_code !== 20000 || !task) throw new Error(`DataForSEO reviews error ${res.status_code}: ${res.status_message}`);
  return task;
}

export const fetchGoogleReviews: FetchReviews = async ({ placeId, country, lang }) => {
  const posted = await call("/task_post", [
    { place_id: placeId, location_name: COUNTRY_LOCATION_NAMES[country as CountryCode], language_code: lang, depth: DEPTH, sort_by: "relevant", priority: 2 },
  ]);
  if (posted.status_code !== 20100) throw new Error(`DataForSEO reviews error ${posted.status_code}: ${posted.status_message}`);
  const costUsdMicros = Math.round((posted.cost ?? 0) * 1_000_000);

  for (let i = 0; i < 18; i++) {
    await new Promise((r) => setTimeout(r, 5_000));
    const task = await call(`/task_get/${posted.id}`);
    if (task.status_code === 20000) return { reviews: pickReviews(task.result?.[0]?.items ?? [], lang), costUsdMicros };
    // 40102 = no results; 40601/40602 = still working.
    if (task.status_code === 40102) return { reviews: [], costUsdMicros };
    if (task.status_code !== 40601 && task.status_code !== 40602) throw new Error(`DataForSEO reviews error ${task.status_code}: ${task.status_message}`);
  }
  throw new Error("Google reviews took too long. Try again later");
};
