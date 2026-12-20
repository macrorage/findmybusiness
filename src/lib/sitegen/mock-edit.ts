/**
 * Site edits in mock mode: understands a colour, "naslov: …" (headline) and "cenik: …" (price list),
 * in Slovenian or English. Enough to try the flow without keys; anything else is reported as not done.
 */
import { getUiLocale } from "@/i18n";
import type { SiteCopy } from "./schema";
import type { SiteEdit } from "./edit";

const COLOURS: [RegExp, NonNullable<SiteEdit["palette"]>][] = [
  [/modr|\bblue/i, "kombi"],
  [/zelen|\bgreen/i, "vrt"],
  [/rdeč|\bred\b/i, "delavnica"],
  [/vijoličn|\bpurple/i, "sliva"],
  [/črn|\bsiv|\bblack|\bgr[ae]y/i, "grafit"],
  [/oranžn|rjav|\borange|\bbrown/i, "opeka"],
];

const NOT_DONE = {
  sl: "Demo način razume le barvo, »naslov: …« in »cenik: Striženje 15 €, Barvanje 40 €«.",
  en: "Demo mode only understands a colour, “headline: …” and “prices: Haircut 15 €, Colouring 40 €”.",
};

export function mockSiteEdit(prompt: string): SiteEdit {
  const instruction = prompt.match(/<instruction>\n([\s\S]*)\n<\/instruction>/)?.[1] ?? "";
  const site = JSON.parse(prompt.match(/<site>\n([\s\S]*?)\n<\/site>/)![1]!) as { copy: SiteCopy };
  const edit: SiteEdit = {};

  const headline = instruction.match(/(?:naslov|headline)\s*:\s*(.+)/i)?.[1]?.trim();
  if (headline && headline.length >= 5 && headline.length <= 80) edit.copy = { hero: { ...site.copy.hero, headline } };

  const prices = instruction.match(/(?:cenik|prices?(?: list)?)\s*:\s*([\s\S]+)/i)?.[1];
  if (prices) {
    // Split on line breaks, ";" and commas that aren't decimal commas ("12,50 €").
    const items = prices.split(/\n|;|,(?!\d)/).flatMap((part) => {
      const m = part.trim().match(/^(.+?)[\s:–-]+((?:od |from )?\d[\d.,]*\s*(?:€|eur)?)$/i);
      return m ? [{ name: m[1]!, price: m[2]! }] : [];
    });
    if (items.length > 0) edit.priceList = items;
  }

  // Colour words inside a new headline or price list ("Barvanje, modra") aren't a colour request.
  const rest = instruction.replace(/(?:naslov|headline|cenik|prices?(?: list)?)\s*:[\s\S]*/i, "");
  const palette = COLOURS.find(([re]) => re.test(rest))?.[1];
  if (palette) edit.palette = palette;

  return Object.keys(edit).length > 0 ? edit : { notDone: NOT_DONE[getUiLocale()] };
}
