/** Fixed parts of every message. A native speaker must review them (PROGRESS H6). Rules: docs/SALES.md §2. */
import type { SiteLanguage } from "@/lib/sitegen/strings";

export const OBJECTIONS = ["facebook", "expensive", "who", "no_time", "other_designer", "change"] as const;
export type Objection = (typeof OBJECTIONS)[number];

export interface OutreachStrings {
  greeting: string;
  /** {name} {phone} */
  signature: string;
  optOut: string;
  /** Answers to common replies (docs/SALES.md §3). {sender} = name, company and registration number. */
  replies: Record<Objection, string>;
}

export const OUTREACH_STRINGS: Record<SiteLanguage, OutreachStrings> = {
  sl: {
    greeting: "Pozdravljeni!",
    signature: "Lep pozdrav, {name}, {phone}",
    optOut: "(Če ne želite več sporočil, odpišite »STOP«.)",
    replies: {
      facebook: "Facebook kar obdržite. Kdor na Googlu išče storitev v vašem kraju, pa lažje najde podjetje, ki ima spletno stran in urejen Google profil. Oboje lahko povežemo.",
      expensive: "Razumem. Za primerjavo: koliko vam prinese ena nova stranka na mesec? Mesečno vzdrževanje lahko kadar koli prekinete, domena pa ostane vaša.",
      who: "Seveda: {sender}. Z veseljem vas tudi na kratko pokličem in odgovorim na vprašanja. Kdaj vam ustreza?",
      no_time: "Nič hudega, vse uredimo mi. Z vaše strani je dovolj desetminutni klic, da potrdimo podatke.",
      other_designer: "V redu, hvala za odgovor. Predlog je brezplačen, povezavo lahko uporabite za primerjavo.",
      change: "Seveda. Napišite, kaj naj bo drugače, in pošljem vam popravljen predlog.",
    },
  },
  hr: {
    greeting: "Poštovani!",
    signature: "Lijep pozdrav, {name}, {phone}",
    optOut: "(Ako ne želite više poruka, odgovorite »STOP«.)",
    replies: {
      facebook: "Facebook svakako zadržite. No tko na Googleu traži uslugu u vašem mjestu, lakše pronađe tvrtku koja ima web stranicu i uređen Google profil. Jedno i drugo možemo povezati.",
      expensive: "Razumijem. Za usporedbu: koliko vam donese jedan novi klijent mjesečno? Mjesečno održavanje možete prekinuti kad god želite, a domena ostaje vaša.",
      who: "Naravno: {sender}. Rado ću vas i kratko nazvati i odgovoriti na pitanja. Kada vam odgovara?",
      no_time: "Nema problema, sve uređujemo mi. S vaše strane dovoljan je poziv od deset minuta da potvrdimo podatke.",
      other_designer: "U redu, hvala na odgovoru. Prijedlog je besplatan, poveznicu možete iskoristiti za usporedbu.",
      change: "Naravno. Napišite što treba biti drugačije i poslat ću vam ispravljen prijedlog.",
    },
  },
  en: {
    greeting: "Hello!",
    signature: "Kind regards, {name}, {phone}",
    optOut: "(If you don't want any more messages, reply “STOP”.)",
    replies: {
      facebook: "Do keep Facebook. But people who search Google for a service in your town find a business more easily when it has a website and a complete Google profile. We can link the two.",
      expensive: "I understand. As a comparison: what does one new customer a month bring you? You can cancel the monthly plan at any time, and the domain stays yours.",
      who: "Of course: {sender}. I'm also happy to give you a short call and answer questions. When would suit you?",
      no_time: "No problem, we take care of everything. A ten-minute call to confirm the details is enough.",
      other_designer: "That's fine, thank you for replying. The proposal is free, and you can use the link to compare.",
      change: "Of course. Tell me what should be different and I'll send you an updated proposal.",
    },
  },
};
