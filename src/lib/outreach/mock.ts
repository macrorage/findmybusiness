/** Messages in mock mode: based on the example in docs/SALES.md §2, filled with the real facts. */
import { siteStrings, type SiteLanguage } from "@/lib/sitegen/strings";
import type { OutreachFacts, OutreachParts } from "./index";

export function mockOutreach(f: OutreachFacts): OutreachParts {
  const lang = f.language;
  const t = siteStrings(lang);
  const rating =
    f.rating && {
      value: f.rating.value.toLocaleString(t.intl, { minimumFractionDigits: 1 }),
      count: f.rating.count.toLocaleString(t.intl),
      word: t.reviewsWord[new Intl.PluralRules(t.intl).select(f.rating.count)] ?? t.reviewsWord.other,
    };
  const r = rating && `${rating.value} ★, ${rating.count} ${rating.word}`;
  return TEXTS[lang](f, r);
}

const TEXTS: Record<SiteLanguage, (f: OutreachFacts, rating: string | undefined) => OutreachParts> = {
  sl: (f, r) => ({
    opening: [
      r ? `${f.business} ima na Googlu oceno ${r}.` : `Pišem vam glede spletne strani za ${f.business}.`,
      f.online === "none" ? "Na profilu pa ni povezave do spletne strani." : f.online === "social" ? `Na profilu pa je samo povezava na ${f.onlineName}.` : "",
    ].filter(Boolean).join(" "),
    proposal: "Zato je za vas pripravljen predlog, kako bi lahko izgledala vaša spletna stran:",
    closing: "Ogled je brez obveznosti. Če vam je všeč, jo lahko prilagodimo in objavimo na vaši domeni.",
    followUp: "Pred nekaj dnevi ste prejeli predlog spletne strani. Če ga še niste utegnili pogledati, je tukaj:",
    emailSubject: `Predlog spletne strani za ${f.business}`.slice(0, 70),
    callScript: [
      `Dober dan, kličem glede predloga spletne strani za ${f.business}.`,
      "Ste si ga že uspeli ogledati?",
      "Kaj vam je všeč in kaj bi bilo treba spremeniti?",
      "Če vas ne zanima, je to povsem v redu. Hvala za vaš čas in lep dan.",
    ],
  }),
  hr: (f, r) => ({
    opening: [
      r ? `${f.business} na Googleu ima ocjenu ${r}.` : `Javljam se u vezi web stranice za ${f.business}.`,
      f.online === "none" ? "Na profilu, međutim, nema poveznice na web stranicu." : f.online === "social" ? `Na profilu je, međutim, samo poveznica na ${f.onlineName}.` : "",
    ].filter(Boolean).join(" "),
    proposal: "Zato je za vas pripremljen prijedlog kako bi mogla izgledati vaša web stranica:",
    closing: "Pregled je bez obveze. Ako vam se sviđa, možemo je prilagoditi i objaviti na vašoj domeni.",
    followUp: "Prije nekoliko dana primili ste prijedlog web stranice. Ako ga još niste stigli pogledati, ovdje je:",
    emailSubject: `Prijedlog web stranice za ${f.business}`.slice(0, 70),
    callScript: [
      `Dobar dan, zovem u vezi prijedloga web stranice za ${f.business}.`,
      "Jeste li ga stigli pogledati?",
      "Što vam se sviđa, a što bi trebalo promijeniti?",
      "Ako vas ne zanima, to je sasvim u redu. Hvala na vremenu i ugodan dan.",
    ],
  }),
  en: (f, r) => ({
    opening: [
      r ? `${f.business} is rated ${r} on Google.` : `I'm writing about a website for ${f.business}.`,
      f.online === "none" ? "The profile has no link to a website, though." : f.online === "social" ? `The profile only links to ${f.onlineName}, though.` : "",
    ].filter(Boolean).join(" "),
    proposal: "So here is a proposal for how your website could look:",
    closing: "There's no obligation. If you like it, we can adapt it and publish it on your own domain.",
    followUp: "A few days ago you received a website proposal. In case you haven't had time to look at it, here it is:",
    emailSubject: `Website proposal for ${f.business}`.slice(0, 70),
    callScript: [
      `Hello, I'm calling about the website proposal for ${f.business}.`,
      "Did you get a chance to look at it?",
      "What do you like, and what would you change?",
      "If you're not interested, that's fine. Thank you for your time.",
    ],
  }),
};
