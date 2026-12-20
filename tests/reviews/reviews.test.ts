import { describe, expect, it } from "vitest";
import { pickReviews, shortAuthor } from "@/lib/reviews";

// Invented reviews in DataForSEO's shape.
const item = (o: object) => ({
  type: "google_reviews_search",
  rating: { value: 5 },
  profile_name: "Ana Testna",
  original_language: "sl",
  timestamp: "2025-03-04 10:00:00 +00:00",
  review_text: "Zelo lepo urejeno, prijazno in točno ob dogovorjeni uri.",
  original_review_text: null,
  ...o,
});

describe("pickReviews", () => {
  it("shortens names", () => {
    expect([shortAuthor("ana marija čebulj"), shortAuthor("Ana"), shortAuthor("Ana 😀")]).toEqual(["Ana Č.", "Ana", "Ana"]);
  });

  it("leaves out low ratings, empty praise, emoji and texts too long to quote whole", () => {
    const out = pickReviews(
      [item({ rating: { value: 3 } }), item({ review_text: "Super 👌" }), item({ review_text: "Fuuuulll dobro, res morate poskusiti ta salon" }), item({ review_text: null }), item({ review_text: "a".repeat(401) }), { type: "x" }, item({})],
      "sl",
    );
    expect(out).toEqual([
      { author: "Ana T.", rating: 5, text: "Zelo lepo urejeno, prijazno in točno ob dogovorjeni uri.", date: "2025-03-04", lang: "sl" },
    ]);
  });

  it("puts the site's language first and quotes other languages as written, not translated", () => {
    const out = pickReviews(
      [item({ original_language: "en", review_text: "Prevod, ki ga je naredil Google, ne stranka sama.", original_review_text: "Friendly, quick and exactly what I asked for, will come again." }), item({})],
      "sl",
    );
    expect(out.map((r) => r.lang)).toEqual(["sl", "en"]);
    expect(out[1]!.text).toMatch(/^Friendly/);
  });
});
