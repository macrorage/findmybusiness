/**
 * Fixed texts of the generated client sites (not the Spletko app UI, which is in src/i18n).
 * `sl` is the source; every site language needs the same keys. A native speaker must review
 * these (PROGRESS H6), and a lawyer the privacy text (H3).
 */
export const SITE_LANGUAGES = ["sl", "hr", "en"] as const;
export type SiteLanguage = (typeof SITE_LANGUAGES)[number];

type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface SiteStrings {
  intl: string;
  ogLocale: string;
  skipToContent: string;
  services: string;
  offer: string;
  prices: string;
  reviews: string;
  /** {rating} {count} {reviewsWord} */
  ratingLine: string;
  reviewsWord: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
  /** Next to the large rating number. {count} {reviewsWord} */
  ratingOn: string;
  photos: string;
  /** {name} {n} */
  photoAlt: string;
  stockNote: string;
  booking: Record<"title" | "nav" | "note" | "service" | "day" | "time" | "submit" | "done", string>;
  reviewsNote: string;
  /** {rating} */
  starsLabel: string;
  hours: string;
  closed: string;
  contact: string;
  address: string;
  phone: string;
  email: string;
  directions: string;
  days: Record<Day, string>;
  channels: { call: string; viber: string; whatsapp: string; email: string; form: string };
  /** {name} */
  demoNote: string;
  /** {author}: who made the proposal, so the business knows whom to ask. */
  demoAuthor: string;
  back: string;
  legalTitle: string;
  legalSlug: string;
  legalFields: { companyName: string; legalForm: string; address: string; regNumber: string; vatId: string; email: string; phone: string };
  privacyTitle: string;
  privacySlug: string;
  /** {company} {address} {contact} {authority} */
  privacy: { heading: string; body: string }[];
  authorities: Record<string, string> & { default: string };
}

const sl: SiteStrings = {
  intl: "sl-SI",
  ogLocale: "sl_SI",
  skipToContent: "Na vsebino",
  services: "Storitve",
  offer: "Ponudba",
  prices: "Cenik",
  reviews: "Mnenja strank",
  ratingLine: "{rating} na Googlu, {count} {reviewsWord}",
  reviewsWord: { one: "mnenje", two: "mnenji", few: "mnenja", other: "mnenj" },
  ratingOn: "na Googlu, {count} {reviewsWord}",
  photos: "Fotografije",
  photoAlt: "{name}, fotografija {n}",
  stockNote: "Fotografije so za primer in ne prikazujejo tega podjetja.",
  booking: {
    title: "Naročite se na termin",
    nav: "Termin",
    note: "Prikaz spletnega naročanja. Ta obrazec ne rezervira termina.",
    service: "Storitev",
    day: "Dan",
    time: "Ura",
    submit: "Rezerviraj termin",
    done: "Tako bi stranka videla potrditev, vi pa bi dobili obvestilo. To je le prikaz, termin ni rezerviran.",
  },
  reviewsNote: "Izbor mnenj z oceno 4 ali 5, objavljenih na Googlu. Povprečje zgoraj vključuje vsa mnenja.",
  starsLabel: "Ocena {rating} od 5",
  hours: "Delovni čas",
  closed: "Zaprto",
  contact: "Kontakt",
  address: "Naslov",
  phone: "Telefon",
  email: "E-pošta",
  directions: "Pot v Google Zemljevidih",
  days: { mon: "Ponedeljek", tue: "Torek", wed: "Sreda", thu: "Četrtek", fri: "Petek", sat: "Sobota", sun: "Nedelja" },
  channels: { call: "Pokličite", viber: "Viber", whatsapp: "WhatsApp", email: "E-pošta", form: "Povpraševanje" },
  demoNote: "Predlog spletne strani, pripravljen za: {name}. To ni uradna stran podjetja.",
  demoAuthor: "Avtor predloga: {author}. Podatki so iz javnega Google profila; na vašo željo predlog odstranimo.",
  back: "Nazaj na prvo stran",
  legalTitle: "Podatki o podjetju",
  legalSlug: "podatki-o-podjetju",
  legalFields: { companyName: "Naziv", legalForm: "Pravna oblika", address: "Naslov", regNumber: "Matična številka", vatId: "Davčna številka", email: "E-pošta", phone: "Telefon" },
  privacyTitle: "Varstvo osebnih podatkov",
  privacySlug: "zasebnost",
  privacy: [
    { heading: "Kdo je odgovoren za podatke", body: "Upravljavec osebnih podatkov na tej strani je {company}, {address}. Kontakt: {contact}." },
    { heading: "Piškotki in sledenje", body: "Ta stran ne uporablja piškotkov, orodij za sledenje ali oglasnih omrežij. Pisave se naložijo z istega strežnika kot stran." },
    { heading: "Podatki ob obisku", body: "Ponudnik gostovanja ob obisku samodejno obdela tehnične podatke, kot so naslov IP, čas obiska in vrsta brskalnika. To je potrebno za prikaz in varnost strani. Pravna podlaga je zakoniti interes (člen 6(1)(f) Splošne uredbe o varstvu podatkov)." },
    { heading: "Če nas kontaktirate", body: "Če nas pokličete ali nam pišete, vaše podatke uporabimo za odgovor in dogovor o storitvi. Ne posredujemo jih drugim, razen če to zahteva zakon." },
    { heading: "Zunanje povezave", body: "Povezave na Google Zemljevide, Viber in WhatsApp odprejo storitve drugih ponudnikov, za katere veljajo njihova pravila zasebnosti. Podatki se jim pošljejo šele, ko povezavo odprete." },
    { heading: "Vaše pravice", body: "Zahtevate lahko dostop do svojih podatkov, popravek, izbris ali omejitev obdelave ter ugovarjate obdelavi. Pišite ali pokličite na zgornji kontakt. Pritožbo lahko vložite pri nadzornem organu: {authority}." },
  ],
  authorities: { SI: "Informacijski pooblaščenec Republike Slovenije", HR: "Agencija za zaštitu osobnih podataka (AZOP), Hrvaška", default: "pristojni organ za varstvo podatkov v vaši državi" },
};

const hr: SiteStrings = {
  intl: "hr-HR",
  ogLocale: "hr_HR",
  skipToContent: "Na sadržaj",
  services: "Usluge",
  offer: "Ponuda",
  prices: "Cjenik",
  reviews: "Recenzije",
  ratingLine: "{rating} na Googleu, {count} {reviewsWord}",
  reviewsWord: { one: "recenzija", few: "recenzije", other: "recenzija" },
  ratingOn: "na Googleu, {count} {reviewsWord}",
  photos: "Fotografije",
  photoAlt: "{name}, fotografija {n}",
  stockNote: "Fotografije su primjer i ne prikazuju ovu tvrtku.",
  booking: {
    title: "Rezervirajte termin",
    nav: "Termin",
    note: "Prikaz online rezervacije. Ovaj obrazac ne rezervira termin.",
    service: "Usluga",
    day: "Dan",
    time: "Vrijeme",
    submit: "Rezerviraj termin",
    done: "Ovako bi klijent vidio potvrdu, a vi biste dobili obavijest. Ovo je samo prikaz, termin nije rezerviran.",
  },
  reviewsNote: "Izbor recenzija s ocjenom 4 ili 5 objavljenih na Googleu. Prosjek iznad uključuje sve recenzije.",
  starsLabel: "Ocjena {rating} od 5",
  hours: "Radno vrijeme",
  closed: "Zatvoreno",
  contact: "Kontakt",
  address: "Adresa",
  phone: "Telefon",
  email: "E-mail",
  directions: "Upute na Google kartama",
  days: { mon: "Ponedjeljak", tue: "Utorak", wed: "Srijeda", thu: "Četvrtak", fri: "Petak", sat: "Subota", sun: "Nedjelja" },
  channels: { call: "Nazovite", viber: "Viber", whatsapp: "WhatsApp", email: "E-mail", form: "Upit" },
  demoNote: "Prijedlog web stranice pripremljen za: {name}. Ovo nije službena stranica tvrtke.",
  demoAuthor: "Autor prijedloga: {author}. Podaci su s javnog Google profila; na vaš zahtjev prijedlog uklanjamo.",
  back: "Natrag na početnu",
  legalTitle: "Podaci o tvrtki",
  legalSlug: "podaci-o-tvrtki",
  legalFields: { companyName: "Naziv", legalForm: "Pravni oblik", address: "Adresa", regNumber: "Matični broj", vatId: "OIB", email: "E-mail", phone: "Telefon" },
  privacyTitle: "Zaštita osobnih podataka",
  privacySlug: "privatnost",
  privacy: [
    { heading: "Tko je odgovoran za podatke", body: "Voditelj obrade osobnih podataka na ovoj stranici je {company}, {address}. Kontakt: {contact}." },
    { heading: "Kolačići i praćenje", body: "Ova stranica ne koristi kolačiće, alate za praćenje ni oglasne mreže. Fontovi se učitavaju s istog poslužitelja kao i stranica." },
    { heading: "Podaci pri posjetu", body: "Pružatelj hostinga pri posjetu automatski obrađuje tehničke podatke kao što su IP adresa, vrijeme posjeta i vrsta preglednika. To je potrebno za prikaz i sigurnost stranice. Pravna osnova je legitimni interes (članak 6. stavak 1. točka (f) Opće uredbe o zaštiti podataka)." },
    { heading: "Ako nas kontaktirate", body: "Ako nas nazovete ili nam pišete, vaše podatke koristimo za odgovor i dogovor o usluzi. Ne dajemo ih drugima, osim ako to zahtijeva zakon." },
    { heading: "Vanjske poveznice", body: "Poveznice na Google karte, Viber i WhatsApp otvaraju usluge drugih pružatelja, za koje vrijede njihova pravila privatnosti. Podaci im se šalju tek kada otvorite poveznicu." },
    { heading: "Vaša prava", body: "Možete zatražiti pristup svojim podacima, ispravak, brisanje ili ograničenje obrade te uložiti prigovor na obradu. Pišite ili nazovite na gornji kontakt. Pritužbu možete podnijeti nadzornom tijelu: {authority}." },
  ],
  authorities: { SI: "Informacijski pooblaščenec Republike Slovenije, Slovenija", HR: "Agencija za zaštitu osobnih podataka (AZOP)", default: "nadležno tijelo za zaštitu podataka u vašoj državi" },
};

const en: SiteStrings = {
  intl: "en-GB",
  ogLocale: "en_GB",
  skipToContent: "Skip to content",
  services: "Services",
  offer: "What we offer",
  prices: "Prices",
  reviews: "Reviews",
  ratingLine: "{rating} on Google, {count} {reviewsWord}",
  reviewsWord: { one: "review", other: "reviews" },
  ratingOn: "on Google, {count} {reviewsWord}",
  photos: "Photos",
  photoAlt: "{name}, photo {n}",
  stockNote: "These photos are examples and don't show this business.",
  booking: {
    title: "Book an appointment",
    nav: "Booking",
    note: "An example of online booking. This form doesn't book anything.",
    service: "Service",
    day: "Day",
    time: "Time",
    submit: "Book the appointment",
    done: "This is where the client would see a confirmation and you would get a notification. It's only an example; nothing is booked.",
  },
  reviewsNote: "A selection of reviews rated 4 or 5 on Google. The average above includes all reviews.",
  starsLabel: "Rated {rating} out of 5",
  hours: "Opening hours",
  closed: "Closed",
  contact: "Contact",
  address: "Address",
  phone: "Phone",
  email: "Email",
  directions: "Directions in Google Maps",
  days: { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" },
  channels: { call: "Call", viber: "Viber", whatsapp: "WhatsApp", email: "Email", form: "Enquiry" },
  demoNote: "Website proposal prepared for: {name}. This is not the company's official website.",
  demoAuthor: "Proposal by {author}. The details come from the public Google profile; we'll remove the proposal if you ask.",
  back: "Back to the home page",
  legalTitle: "Company details",
  legalSlug: "company-details",
  legalFields: { companyName: "Name", legalForm: "Legal form", address: "Address", regNumber: "Registration number", vatId: "VAT ID", email: "Email", phone: "Phone" },
  privacyTitle: "Privacy policy",
  privacySlug: "privacy",
  privacy: [
    { heading: "Who is responsible for your data", body: "The controller of personal data on this website is {company}, {address}. Contact: {contact}." },
    { heading: "Cookies and tracking", body: "This website doesn't use cookies, tracking tools or advertising networks. Fonts load from the same server as the website." },
    { heading: "Data processed when you visit", body: "When you visit, the hosting provider automatically processes technical data such as your IP address, the time of the visit and your browser type. This is needed to show the website and keep it secure. The legal basis is legitimate interest (Article 6(1)(f) GDPR)." },
    { heading: "If you contact us", body: "If you call or write to us, we use your data to reply and to agree on the service. We don't pass it on unless the law requires it." },
    { heading: "External links", body: "Links to Google Maps, Viber and WhatsApp open services run by other providers under their own privacy rules. Data is sent to them only when you open a link." },
    { heading: "Your rights", body: "You can ask for access to your data, correction, deletion or restriction of processing, and you can object to processing. Use the contact details above. You can lodge a complaint with the supervisory authority: {authority}." },
  ],
  authorities: { SI: "Information Commissioner of the Republic of Slovenia", HR: "Croatian Personal Data Protection Agency (AZOP)", default: "the data protection authority in your country" },
};

const STRINGS: Record<SiteLanguage, SiteStrings> = { sl, hr, en };

export function siteStrings(lang: string): SiteStrings {
  const s = STRINGS[lang as SiteLanguage];
  if (!s) throw new Error(`No site texts for language "${lang}" yet (src/lib/sitegen/strings.ts)`);
  return s;
}
