/**
 * Copy for mock mode (AI_PROVIDER_MODE=mock): deterministic, free, in the site language.
 * It is deliberately generic. It keeps the generator, templates and UI testable without keys;
 * it isn't good enough to send to a prospect.
 */
import type { Language, SiteCopy } from "./schema";
import type { SiteCopyInput } from "./generate";

type Group = "trades" | "beauty" | "food" | "health" | "lodging";
interface GroupCopy {
  headline: string;
  subline: string;
  aboutHeading: string;
  about: string;
}

const SL: Record<Group, GroupCopy> = {
  trades: {
    headline: "Opišite težavo, mi poskrbimo za popravilo",
    subline: "Pokličite, povejte, kaj ne deluje, in dogovorili se bomo za termin.",
    aboutHeading: "Kako delamo",
    about:
      "Najprej poslušamo, kaj se dogaja, nato si stvar ogledamo. Preden začnemo, vam povemo, kaj je treba narediti in zakaj.\n\nPo končanem delu pustimo za seboj red in vam razložimo, na kaj bodite pozorni v prihodnje.",
  },
  beauty: {
    headline: "Čas, ki je namenjen samo vam",
    subline: "Naročite se na termin in povejte, kaj si želite. Za vse ostalo poskrbimo mi.",
    aboutHeading: "O salonu",
    about:
      "Pred vsakim obiskom se pogovorimo o tem, kaj si želite in kaj vam ustreza.\n\nDelamo po naročilu, da si za vsako stranko vzamemo dovolj časa.",
  },
  food: {
    headline: "Domača kuhinja in miza, ki čaka na vas",
    subline: "Pridite na kosilo, večerjo ali praznovanje. Mizo rezervirate s klicem.",
    aboutHeading: "O nas",
    about:
      "Kuhamo jedi, ki jih poznate od doma, in jih postrežemo brez naglice.\n\nČe načrtujete praznovanje ali večjo družbo, nas pokličite, da se dogovorimo o jedilniku in številu gostov.",
  },
  health: {
    headline: "Obravnava, pri kateri vas poslušamo",
    subline: "Pokličite in se dogovorite za termin.",
    aboutHeading: "O nas",
    about: "Pred začetkom se pogovorimo o vaših težavah in pričakovanjih.\n\nDelamo po naročilu, da ima vsak obisk dovolj časa.",
  },
  lodging: {
    headline: "Prostor za mirne dni in dobro jutro",
    subline: "Pišite ali pokličite za proste termine in povejte, koliko vas bo.",
    aboutHeading: "O nastanitvi",
    about:
      "Gostom želimo ponuditi urejen prostor, v katerem se hitro počutijo domače.\n\nPred prihodom se dogovorimo o uri prihoda in vam pošljemo navodila za pot.",
  },
};

const HR: Record<Group, GroupCopy> = {
  trades: {
    headline: "Opišite problem, mi se brinemo za popravak",
    subline: "Nazovite, recite što ne radi i dogovorit ćemo termin.",
    aboutHeading: "Kako radimo",
    about:
      "Prvo saslušamo što se događa, zatim pogledamo stanje na licu mjesta. Prije početka objasnimo što treba napraviti i zašto.\n\nNakon posla ostavljamo uredan prostor i kažemo na što ubuduće treba paziti.",
  },
  beauty: {
    headline: "Vrijeme koje je samo vaše",
    subline: "Dogovorite termin i recite nam što želite. Za sve ostalo brinemo se mi.",
    aboutHeading: "O salonu",
    about:
      "Prije svakog dolaska razgovaramo o tome što želite i što vam odgovara.\n\nRadimo po dogovoru kako bismo svakom klijentu posvetili dovoljno vremena.",
  },
  food: {
    headline: "Domaća kuhinja i stol koji vas čeka",
    subline: "Dođite na ručak, večeru ili proslavu. Stol rezervirate pozivom.",
    aboutHeading: "O nama",
    about:
      "Kuhamo jela koja poznajete od kuće i poslužujemo ih bez žurbe.\n\nAko planirate proslavu ili dolazite u većem društvu, nazovite nas da dogovorimo jelovnik i broj gostiju.",
  },
  health: {
    headline: "Pristup u kojem vas slušamo",
    subline: "Nazovite i dogovorite termin.",
    aboutHeading: "O nama",
    about: "Prije početka razgovaramo o vašim tegobama i očekivanjima.\n\nRadimo po dogovoru kako bi svaki dolazak imao dovoljno vremena.",
  },
  lodging: {
    headline: "Mjesto za mirne dane i dobro jutro",
    subline: "Pišite ili nazovite za slobodne termine i recite koliko vas dolazi.",
    aboutHeading: "O smještaju",
    about:
      "Gostima želimo ponuditi uredan prostor u kojem se brzo osjećaju kao kod kuće.\n\nPrije dolaska dogovaramo vrijeme dolaska i šaljemo upute za put.",
  },
};

const EN: Record<Group, GroupCopy> = {
  trades: {
    headline: "Tell us what's wrong, we'll take care of the repair",
    subline: "Call, describe the problem, and we'll agree on a time.",
    aboutHeading: "How we work",
    about:
      "We listen first, then take a look. Before we start, we explain what needs doing and why.\n\nWhen the job is done, we leave the place tidy and tell you what to watch for.",
  },
  beauty: {
    headline: "Time set aside just for you",
    subline: "Book a visit and tell us what you'd like. We'll take care of the rest.",
    aboutHeading: "About the salon",
    about: "Before every visit we talk about what you want and what suits you.\n\nWe work by appointment, so every client gets enough time.",
  },
  food: {
    headline: "Home cooking and a table waiting for you",
    subline: "Come for lunch, dinner or a celebration. Call to book a table.",
    aboutHeading: "About us",
    about:
      "We cook dishes you know from home and serve them without rushing.\n\nPlanning a celebration or coming with a larger group? Call us to agree on the menu.",
  },
  health: {
    headline: "Care that starts with listening",
    subline: "Call to arrange an appointment.",
    aboutHeading: "About us",
    about: "Before we begin, we talk about your concerns and expectations.\n\nWe work by appointment, so every visit gets enough time.",
  },
  lodging: {
    headline: "A place for quiet days and good mornings",
    subline: "Write or call to ask about free dates, and tell us how many of you are coming.",
    aboutHeading: "About the place",
    about:
      "We want guests to find a tidy place where they quickly feel at home.\n\nBefore you arrive, we agree on a time and send you directions.",
  },
};

const COPY: Partial<Record<Language, Record<Group, GroupCopy>>> = { sl: SL, hr: HR, en: EN };
const CTA: Partial<Record<Language, Record<SiteCopyInput["ctaKind"], string>>> = {
  sl: { call: "Pokličite nas", viber: "Pišite na Viber", whatsapp: "Pišite na WhatsApp", email: "Pošljite e-pošto", form: "Pošljite povpraševanje" },
  hr: { call: "Nazovite nas", viber: "Pišite na Viber", whatsapp: "Pišite na WhatsApp", email: "Pošaljite e-mail", form: "Pošaljite upit" },
  en: { call: "Call us", viber: "Message on Viber", whatsapp: "Message on WhatsApp", email: "Send an email", form: "Send an enquiry" },
};

const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

export function mockSiteCopy(input: SiteCopyInput): SiteCopy {
  const groups = COPY[input.language] ?? EN;
  const c = groups[input.templateGroup];
  const services = input.suggestedServices.slice(0, 8);
  return {
    seo: {
      title: cut(`${input.trade} · ${input.city}`, 60),
      description: cut(`${input.name}, ${input.city}. ${services.slice(0, 4).join(", ")}. ${c.subline}`, 160),
    },
    hero: {
      eyebrow: cut(`${input.trade} · ${input.city}`, 60),
      headline: c.headline,
      subline: c.subline,
      ctaLabel: (CTA[input.language] ?? CTA.en!)[input.ctaKind],
    },
    services: services.map((name) => ({ name })),
    about: { heading: c.aboutHeading, body: c.about },
    galleryAlts: [],
  };
}
