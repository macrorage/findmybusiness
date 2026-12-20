# PROGRESS.md: live project state

> Read `AGENTS.md` first. Update this file at milestones and **always before you stop** (AGENTS.md §3.4).
> If this file and `git log` disagree, git wins: fix this file first.

**Last updated:** 2026-12-20 by claude · **Phase:** 2 (site generator, mock mode) · **Build status:** ✅ `pnpm check` and `pnpm build` pass

---

## ▶ In progress
_**Live test.** Search, site and messages all work with real data (mode `live`, local `.env`). One real lead's site is in `.data/` waiting for the owner's opinion; **nothing is sent**. **The owner doesn't like the website designs**; they come right after the system works (`docs/WEBSITES.md`), so don't polish the current layouts. Next: (1) public previews are **built but not live**: 👤 `CLOUDFLARE_API_TOKEN` in `.env` (permissions in `.env.example`), then `pnpm preview:setup`, then publish an **invented** site and check it on a phone; only then a real one, when the owner says so, (2) first live website check with Gemini on a `needs_check` lead + the "check website" button (#12), (3) Supabase, login, budget cap, (4) website designs (#21)._

---

## ⏭ Next up (ordered: take the top one that isn't waiting on a 👤 human task)

**Phase 0: foundation** (PRODUCT §10)
1. [x] `git init`, `.gitignore`, first commit with these docs, push to `https://github.com/macrorage/findmybusiness`.
2. [x] Scaffold Next.js + TypeScript (strict) + Tailwind + pnpm. Add Vitest, ESLint, and `lint` / `typecheck` / `test` scripts. Create `.env.example` from PRODUCT §13. Create the folder layout from AGENTS.md §5.
3. [x] DB schema from PRODUCT §7 as an SQL migration in `supabase/migrations/`, tested with PGlite (`tests/db/schema.test.ts`).
   - [ ] Still open: apply it with `pnpm db:start` (needs **Docker Desktop running**), and to the hosted project (👤 H1: `pnpm exec supabase link` + `pnpm exec supabase db push`).
4. [x] `src/lib/ai/`: provider-agnostic wrapper (Claude + Gemini), a `task → model` routing table in config, **mock provider first** (`AI_PROVIDER_MODE=mock`), Zod-validated JSON output, cost logging hook (`configureAi({ log })`).
   - [ ] Still open: a DB logger writing `ai_calls` + the monthly budget check in `beforeCall` (needs Supabase); a live smoke test with real keys (👤 H1).
5. [x] Site content schema (Zod) in `src/lib/sitegen/schema.ts` + trade config format (`src/lib/trades.ts`) + 7 trades in `src/trades/` (frizer, kozmeticni-salon, avtoservis, vodovodar, elektricar, gostilna, apartmaji).
6. [x] i18n setup with `sl` + `en` (`src/i18n/`; UI language from `APP_LOCALE`, default `sl`).
7. [x] `tests/golden/`: 10 **invented** businesses (`businesses.json`, 7 SL + 3 HR, every classifier outcome) + loader and validity tests. Shared listing shape: `src/lib/prospect.ts`.

**Phase 1: prospect finder** (needs 👤 H1 for DataForSEO)
8. [x] `src/lib/maps/`: DataForSEO Google Maps client (request, parsing, cost estimate), demo source for mock mode.
   - [ ] Still open: first live run (👤 H1) to confirm the keyword strategy and that `language_code: "en"` gives English categories; DB cache (`api_cache`) and dedupe on save (needs Supabase).
9. [x] `src/lib/classify/`: rule-based labels + phone type / contact channels via libphonenumber-js. Golden set passes.
10. [x] `src/lib/score/`: lead score with a breakdown (PRODUCT §5.3).
11. [x] `src/lib/checker/`: HTML checks + rule score, public-URL guard, Playwright phone screenshot → `outdated_vision` AI score (prompt `src/prompts/outdated_vision.md` v1), rules fallback.
   - [ ] Still open: live AI scoring needs keys (👤 H1). Chromium: `pnpm exec playwright install chromium` once per machine.
12. [x] UI: `/find` page (`src/app/find/`) → ranked table with label badges, score breakdown (hover), formatted phones, channels, reasons, skipped section, cost. Pipeline in `src/lib/finder/`. Checked in the browser (desktop + phone width, no console errors).
   - [ ] Still open: save results to the DB (needs Supabase), "check website" button for `needs_check` leads, login before any deployment (live searches are blocked in production builds until then).
13. [x] Registry research → `docs/decisions/0001-registry-access.md`: SI PRS open data (CC BY 4.0, CSV/XML, twice monthly) = use; bizi.si terms forbid bulk export = don't use; HR Sudski registar to verify manually; obrt not covered.
   - [ ] Next: list the PRS CSV columns (needs 👤 OK to download the 122.5 MB file with sole-trader data), then a `registry_entries` migration + import + matching (Phase 5).

**Phase 2: sites** (PRODUCT §5.5)
14. [x] `src/lib/sitegen/generate.ts`: listing → `SiteContent` (AI copy via `src/prompts/site_content.md`, facts only from data, mock copy in SL/HR/EN).
15. [x] `src/lib/sitegen/render.ts` + `themes.ts` + `styles.ts` + `strings.ts`: static site (home, company details, privacy) in 4 layouts (beauty, trades, food, lodging) × 2 palettes.
16. [x] Checks (`quality.ts`), go-live checklist, axe + overflow tests in a real browser.
17. [x] "Make site" button on `/find` → `/sites` list → `/preview/<slug>` (noindex, demo note, 30-day expiry) + OG image.
    - [ ] Still open: first live generation to judge the real copy (👤 H1, H6); Lighthouse ≥ 90 check; stock photos (needs an Unsplash/Pexels key); separate preview domain (👤 H4).
18. [x] Plain-language edits with undo: `src/lib/sitegen/edit.ts` (prompt `site_edit` v1), edit box on `/sites`, price list section, 10 palettes usable in every layout.
    - [ ] Still open: try real instructions live (👤 H1). Mock mode only understands a colour, a headline and a price list.

**Phase 3: outreach + CRM** (PRODUCT §5.6, §5.7)
19. [x] `src/lib/outreach/`: first message, reminder, email subject, call script and reply answers per site (prompt `outreach` v1; rules checked in code); copy and Viber/WhatsApp/SMS/email buttons on `/sites`, locked until a human marks the site and messages as reviewed.
    - [ ] Still open: live messages (👤 H1), native review of `src/lib/outreach/strings.ts` (👤 H6), public preview domain (👤 H4).
20. [x] `src/lib/pipeline/` + `/pipeline`: first message → reminder after 3 days → call → stop, outcome, notes, deal value, preview views, permanent do-not-contact list (respected by search, site creation, edits, messages, recording and the preview itself).
    - [ ] Still open: move to Supabase (👤 H1); action errors such as a wrong amount are shown in English.

**After the system works: websites** (`docs/WEBSITES.md`)
21. [ ] Design one website the owner likes → turn it into a template → build the automation around it. One template per trade.

**Phase 4+:** see PRODUCT §10 (roadmap).

---

## 👤 Human tasks (only the human can do these; can run in parallel with coding)
- [ ] **H1 Accounts and API keys.** (2026-12-20: Anthropic, Gemini, DataForSEO and sender details are in `.env`; DataForSEO verified; still open: Supabase, Cloudflare.) Put them in a local `.env`, never in git.
  - Anthropic API key at console.anthropic.com (pay per use; **separate from the Claude subscription**).
  - Gemini API key at Google AI Studio.
  - Supabase project, DataForSEO account, Cloudflare account.
- [ ] **H2 Validation sprint** (PRODUCT §10, Phase 0.5): 2 trades × 2 cities, 25 leads by hand, 5 sites with Claude chat, 25 personal messages, follow-up calls. Write the results here.
- [ ] **H3 Legal and admin:** a lawyer or accountant checks outreach rules (SI/HR), the privacy and company-details texts of generated sites (`src/lib/sitegen/strings.ts`), a client contract + DPA template, invoicing setup (`s.p.` or `d.o.o.`). PRODUCT §8.
- [x] **H9 Sender details:** put `SENDER_NAME`, `SENDER_PHONE` (and company, registration number) in `.env`. Live messages need them.
- [ ] **H4 Domains:** preview domain **`najden.si`** bought by the owner (2026-12-20), one subdomain per preview, connected to Cloudflare. Still open: `CLOUDFLARE_API_TOKEN` in `.env`, a product domain.
- [ ] **H5 Repo visibility:** the GitHub repo is **public**. Decide whether to make it private.
- [ ] **H6 Native-speaker reviewer** for Slovenian and Croatian sites and messages. Start with the fixed texts in `src/lib/sitegen/strings.ts` and `mock-copy.ts`.
- [ ] **H7 Docker Desktop:** start it so `pnpm db:start` can run the local Supabase stack (the schema is only tested on PGlite so far).
- [ ] **H8 OK to download** the PRS open-data CSV (122.5 MB, CC BY 4.0, includes sole traders) to inspect its columns. Not committed to git.

---

## ⛔ Blockers / open decisions
- [x] Product name: **Spletko** (chosen 2026-11-26).
- [ ] Maps data source: DataForSEO (pay per use) or Google Places API? **Default: DataForSEO.**
- [ ] Claude model for sites and messages: **default `claude-opus-5-5`** (about $0.07 per generated site). Cheaper `claude-sonnet-5-5` / `claude-haiku-5-5` are priced in `src/lib/ai/models.ts`; switching is the owner's call (one line in `src/lib/ai/routing.ts`).

---

## 🧭 Decisions (append-only; one line each, newest at the bottom)
| Date | Decision | Why | By |
|---|---|---|---|
| 2026-11-26 | Multi-tool workflow: AGENTS.md + PROGRESS.md + git as the handoff mechanism | No single tool has enough quota; any tool must be able to resume | human + claude |
| 2026-11-26 | The product **writes** outreach and the **human sends it**. No auto-sending | GDPR/ePrivacy risk; same model as the reference product | human + claude |
| 2026-11-26 | Phase 1 = in-house agency use; Phase 2 = SaaS | Validate sales before building SaaS features | human + claude |
| 2026-11-26 | Stack (provisional): Next.js, TS, Tailwind, Supabase, Cloudflare Pages | Free tiers, AI tools know them well | claude |
| 2026-11-26 | AI routing: Gemini Flash = classify/vision; Claude = site and copy generation | Cost vs. quality | claude |
| 2026-11-26 | One tool at a time; `git pull` at the start and `git push` at the end of every session | Avoid tools overwriting each other | claude |
| 2026-11-26 | Sites are generated as **content JSON + templates**, not free-form HTML | Consistent quality, cheap edits, testable | claude |
| 2026-11-26 | AI wrapper gets a mock provider first | Build and test without keys or cost | claude |
| 2026-11-26 | No real prospect data in git; golden set = invented businesses | GDPR; the repo may be public | claude |
| 2026-11-26 | Every site and message is reviewed by a human before contact (`reviewed` status) | Language quality and trust | claude |
| 2026-11-26 | Next.js 16.4 + React 19.3 + Tailwind 4.3 (create-next-app defaults, incl. `cacheComponents`), ESLint 9 flat config, Vitest 5 | Current stable versions; scaffold defaults keep it standard | claude |
| 2026-11-26 | Node `^22.12 \|\| ^24 \|\| >=26` (`engines`) | Vitest 5 requirement | claude |
| 2026-11-26 | `typecheck` = `next typegen && tsc --noEmit` | `LayoutProps`/route types are generated; works on a fresh clone without a build | claude |
| 2026-11-26 | Next.js agent-rules block kept at the end of AGENTS.md | `next dev` re-adds it otherwise, leaving a dirty tree | claude |
| 2026-11-26 | Fonts load `latin-ext` + `cyrillic` subsets; `<html lang="sl">` until i18n | č ć š ž đ and sr-Cyrl/mk must render | claude |
| 2026-11-26 | Migrations are the schema's source of truth; tested on PGlite in Vitest | Works for every tool without Docker or keys | claude |
| 2026-11-26 | Status columns = text + CHECK, not enums | Easier to extend in later migrations | claude |
| 2026-11-26 | Provider costs (AI, DataForSEO) stored as integer micro-USD; customer money as cents + currency | AI calls cost fractions of a cent; providers bill in USD | claude |
| 2026-11-26 | Phase 1 security: RLS on everywhere, **no policies**; all DB access server-side with the service-role key after the admin email check | Simplest safe setup for one user; Phase 2 adds tenant policies | claude |
| 2026-11-26 | Added `api_cache` table and `is_do_not_contact()` function (not in the first PRODUCT draft) | Needed for §5.1 caching and §5.7 opt-outs | claude |
| 2026-11-26 | Supabase CLI and PGlite installed as dev dependencies (`pnpm exec supabase …`) | Same CLI version for every tool, no global install | claude |
| 2026-11-26 | AI SDKs: `@anthropic-ai/sdk` (beta `messages.parse` + `betaZodOutputFormat`), `@google/genai` (`responseJsonSchema` from `z.toJSONSchema`), Zod 4 | Official SDKs; structured output validated by Zod | claude |
| 2026-11-26 | Claude calls send `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`); no `thinking`/`temperature` params (Opus 5.5 rejects them); depth set with `output_config.effort` | Current Claude API rules; refusals auto-rerouted | claude |
| 2026-11-26 | Gemini models: `gemini-3.5-flash-lite` (classify/vision), `gemini-3.8-flash` (fallback for Claude tasks) | Checked on Google's model and pricing pages 2026-11-26; `gemini-2.5-*` is being retired | claude |
| 2026-11-26 | Callers use `generateText` / `generateObject(req, zodSchema)`; mock responders via `setMockResponder(task, fn)` | Typed results; mock mode fails loudly on missing fixtures | claude |
| 2026-11-26 | Site content = `SiteCopySchema` (AI writes) + facts from data (name, phone, address, hours, legal, real reviews) in `SiteContentSchema` | The AI can't invent phones or reviews (PRODUCT §8) | claude |
| 2026-11-26 | Trades are JSON files registered in `src/trades/index.ts` (static imports) | Works in the Next.js bundle; a test catches unregistered files | claude |
| 2026-11-26 | UI i18n = typed dictionaries (`sl` is the source; `en: Dictionary` must match), language from `APP_LOCALE`, no locale routing | One Slovenian user in Phase 1; avoids dynamic per-request APIs; per-user locale in Phase 2 | claude |
| 2026-11-26 | `Prospect` (src/lib/prospect.ts) is the one normalized listing shape every source must produce | Classifier, scorer and sitegen stay source-agnostic | claude |
| 2026-11-26 | Classifier pre-check label `needs_check` for businesses with their own site; the checker (#11) turns it into `outdated` or `ok` before storing | DB stores only final labels | claude |
| 2026-11-26 | One switch `AI_PROVIDER_MODE` (mock/live) controls AI **and** Maps data; mock Maps = deterministic "Demo …" businesses | One place to go live; UI demoable without keys | claude |
| 2026-11-26 | DataForSEO query: keyword = local trade word + city, `location_name` = country, `language_code: "en"` | No dependency on exact DataForSEO city names; English categories match trade configs. Verify on first live run | claude |
| 2026-11-26 | Chain rules: known-name list, ≥1000 reviews, or same name in ≥3 cities of one batch. Chat channels only for MOBILE numbers (libphonenumber-js `max` metadata) | Simple, testable first version; tune after validation | claude |
| 2026-11-26 | Checker: outdated if score ≥ 3 (1 = modern, 5 = very old); unreachable site = score 5; only public http(s) URLs are fetched | A broken site is a strong lead; Maps URLs are untrusted input | claude |
| 2026-11-26 | Real-browser tests are opt-in (`RUN_BROWSER_TESTS=1`) | Default suite stays offline and fast | claude |
| 2026-11-26 | `/find` is a server-rendered GET form (no client JS); the results part reads `searchParams` inside `<Suspense>` | Required by Next 16 Cache Components; shareable URLs | claude |
| 2026-11-26 | Production builds refuse live searches until login exists (override: `SPLETKO_ALLOW_UNAUTHENTICATED_LIVE=1`) | A deployed page must not be able to run up API costs | claude |
| 2026-11-26 | Registries: SI PRS open data yes; bizi.si no (terms); no scraping anywhere | See docs/decisions/0001-registry-access.md | claude |
| 2026-11-26 | No dentist/health trade yet | Healthcare advertising has extra rules; add after the legal check (H3) | claude |
| 2026-12-20 | Generated sites use hand-written CSS inlined per page, not Tailwind; no JavaScript | No build step per site, tiny pages, strict CSP. Replaces the provisional "static HTML + Tailwind" | claude |
| 2026-12-20 | Fonts self-hosted (Fontsource, OFL); directions link instead of a map embed | No third-party requests, so no cookie/consent banner | claude |
| 2026-12-20 | Missing facts are left out (street, postal code, hours, registration number) and listed in the go-live checklist | Never guess facts about a real business | claude |
| 2026-12-20 | Only reviews rated 4–5 are shown, word for word, with a note saying it's a selection; no `aggregateRating` in JSON-LD | Consumer rules on reviews; Google bans self-serving rating markup | claude |
| 2026-12-20 | Sites stored in `.data/sites/` (gitignored) behind the `SiteStore` interface until Supabase | Works without keys; one place to swap | claude |
| 2026-12-20 | Site languages for now: sl, hr, en. Leads in other countries show "not supported" | Fixed legal texts need a reviewed translation per language | claude |
| 2026-12-20 | `src/lib/access.ts` blocks live searches and new sites in production builds until login exists | Same rule for everything that costs money or stores data | claude |
| 2026-12-20 | Site edits: the AI returns a patch; `applyEdit` rejects any price, phone, email, hours or company detail not written in the instruction | The AI can't invent facts; the report is computed by comparing versions, not taken from the AI | claude |
| 2026-12-20 | Server actions call `revalidatePath` before `redirect` to the same page | Without it the browser shows a cached page after the action | claude |
| 2026-12-20 | Outreach: the AI writes only sentences; code adds the link, sender and STOP line, and flags links, unknown numbers, prices and pressure | These parts must never be missing or wrong | claude |
| 2026-12-20 | Messages say "the Google profile has no website link", not "you have no website"; an own site is never called outdated | It's all the listing proves | claude |
| 2026-12-20 | `reviewedAt` on a stored site unlocks copy/open buttons; any edit, undo or rewrite clears it | PRODUCT §5.7: nothing is contacted without review | claude |
| 2026-12-20 | Previews name the sender and the data source and offer removal | SALES.md §2 rule 3, GDPR transparency | claude |
| 2026-12-20 | Do-not-contact has no remove function; checks throw if the list can't be read; every check reads the real and the demo file in any mode | An opt-out must never be lost because of a setting or a damaged file | claude |
| 2026-12-20 | Contacts are recorded by the human; only the message whose turn it is can be opened; any outcome stops further contact | SALES.md §2: one reminder, one call, then stop | claude |
| 2026-12-20 | Views store time + device type only; link-preview programs, the `?own` link and clicks inside the preview aren't counted | PRODUCT §5.6, GDPR | claude |
| 2026-12-20 | Local data folder can be moved with `SPLETKO_DATA_DIR` (tests always do) | Tests and trial runs never touch real data | claude |
| 2026-12-20 | Messages: first person, present tense, no gendered past forms (`gendered` warning in `checkOutreach`); greetings end with "!" | First live output was impersonal, and "sam vidio" guesses the sender's gender | claude |
| 2026-12-20 | DataForSEO strategy confirmed live (trade word + city, country, English): 100 results, $0.002, right city and categories. Names come from `original_title` when Google translated them | Keeps categories matchable and the owner's real business name | claude |
| 2026-12-20 | Google reviews come right after the hero: 4–5 stars, quoted whole in the original language, author as "Ana T."; local language first; `src/lib/reviews/` (30 reviews, 16 s, $0.0045) | Strongest argument for a local service; GDPR minimisation | claude |
| 2026-12-20 | Booking is a labelled, CSS-only example in previews; `renderSite` never outputs it in production mode | Shows the upsell without misleading real customers | claude |
| 2026-12-20 | Photos and logo are uploaded by the human with a permission tick; never taken from Google. Re-encoded with sharp; stock photos get a note on the page | PRODUCT §5.5, copyright | claude |
| 2026-12-20 | Website first, system second: an approved design per trade becomes the template; current layouts are placeholders | Owner: the sites look manufactured and like an afterthought | human |
| 2026-12-20 | Published previews: one Worker on `*.najden.si`, files in KV, sites + views in D1; `pnpm preview:setup` creates it all; only `PREVIEW_DOMAIN` + token in `.env` (replaces `PREVIEW_BASE_URL`) | Works while the app runs only locally; one setup for any number of sites | claude |
| 2026-12-20 | Public address = business name without the random part (full slug if taken); data goes online only by a click; opt-outs take it offline | The address is the first thing the owner reads; the content is noindex and expires | claude |
| 2026-12-20 | `miniflare` pinned to v4 for tests | v5's docs still describe the v4 config | claude |

---

## 📓 Session log (newest first, keep the last 10)

### 2026-12-20 · claude · Publishing previews on najden.si
- Did: `src/lib/deploy/` (Worker, Cloudflare client, `previews.ts`), `src/lib/sitegen/publish.ts`, `scripts/preview-setup.mts`, publish / take offline on `/sites`, online views on `/pipeline`, live messages need a current published preview.
- Verified: `pnpm check` (186 tests, incl. Cloudflare's runtime locally) and `pnpm build`; setup script only against a fake Cloudflare; domain's nameservers point to Cloudflare.
- Not done: nothing ran on the real Cloudflare account (no token yet); publish buttons not clicked in the app.
- Next tool should: see "In progress".

### 2026-12-20 · claude · Owner's feedback on the websites
- Did: wrote `docs/WEBSITES.md` (design first, one template per trade) and added it as #21. No code changed.
- Next tool should: see "In progress".

### 2026-12-20 · claude · Reviews, booking example, photos and logo
- Did: `src/lib/reviews/`, reviews-first layout, booking example (`bookingDemo`), `src/lib/sitegen/media.ts`, controls on `/sites` (reviews, booking, upload), photo hero and gallery in all 4 layouts.
- Verified: `pnpm check`; browser tests on all golden sites at 360/800/1280 px with and without photos; reviews, booking, upload and undo used in the app.
- Not done: real booking system (Phase 4: pick a provider or build one), logo tried only with a placeholder.
- Next tool should: see "In progress".

### 2026-12-20 · claude · First live search and real lead
- Did: live search (frizer, Maribor): 98 leads, 53 without a website. Fixed translated names and listings dropped because of 24:00 hours. One real site + messages ($0.06), kept local.
- Verified: `pnpm check` passes (171 tests); all 100 results parse; preview and `/sites` checked in a browser, send buttons locked.
- Not done: live website check, live edit.
- Next tool should: see "In progress".

### 2026-12-20 · claude · First live AI test
- Did: live sites and messages for invented businesses (Opus 5.5: site about 13 s, site + messages $0.04–0.06, about $0.40 spent in total); prompts `site_content` v2 and `outreach` v2; DataForSEO errors now show the reason.
- Verified: all three logins; `pnpm check` passes (169 tests).
- Not done: live search (account not verified), live website check, live edit.
- Next tool should: see "In progress".

### 2026-12-20 · claude · Pipeline and do-not-contact (Next up #20)
- Did: `src/lib/pipeline/`, `/pipeline` page, recording and opt-out on `/sites`, opt-outs skipped in `/find`, view counter in the preview route, `src/lib/data-dir.ts`.
- Verified: `pnpm check` (169 tests) and `pnpm build` pass; record → view → save → block → preview returns 410 clicked through in a browser on a production build with throwaway data.
- Not done: nothing live (no keys); opt-in browser tests not rerun (site templates unchanged).
- Next tool should: ask for H1, or take the unblocked items under "In progress".

<!-- Template, copy for each session:
### YYYY-MM-DD · <tool> · <one-line summary>
- Did: ...
- Commits: <short hashes>
- Left unfinished: ...
- Next tool should: ...
-->

### 2026-12-20 · claude · Outreach messages (Next up #19)
- Did: `src/lib/outreach/`, prompt `outreach` v1, messages section and review step on `/sites`, `SENDER_*` env vars, author line in the preview note.
- Verified: `pnpm check` (156 tests), `pnpm build` and browser tests pass; make site → write → review → WhatsApp link tried in the app (nothing sent).
- Not done: no live AI call; opening Viber, SMS and email apps not tried; STOP replies are not recorded yet (#20).
- Next tool should: start #20.

### 2026-12-20 · claude · Plain-language site edits (Next up #18)
- Did: `edit.ts`, `mock-edit.ts`, prompt `site_edit` v1, price list in schema and templates, palettes shared by all layouts (+ grafit, opeka), version history (20) with undo, edit box on `/sites`. Making a site again keeps the edited version in history.
- Verified: `pnpm check` (137 tests) and `pnpm build` pass; browser tests pass with a price list on all golden sites; edit, undo and an unsupported request tried in the app.
- Not done: no live AI call (no keys).
- Next tool should: start #19 (outreach messages, read `docs/SALES.md` first).

### 2026-12-20 · claude · Site generator (Next up #14–#17)
- Did: the whole `src/lib/sitegen/` pipeline, prompt `site_content` v1, `/sites` page, `/preview/[slug]` route, "Make site" button on `/find`, `src/lib/access.ts`. New env use: `PREVIEW_BASE_URL`.
- Verified: `pnpm check` (126 tests) and `pnpm build` pass; browser tests (`RUN_BROWSER_TESTS=1 pnpm test`, `SCREENSHOT_DIR=…` saves screenshots) pass on all 10 golden sites at 360 and 1280 px: no serious axe issues, no sideways scroll, no outside requests. Clicked through find → make site → preview.
- Not done: no live AI call (no keys), no Lighthouse run, no photos, no native-speaker or legal review.
- Next tool should: start #18.

### 2026-11-26 · claude · Registry research (Next up #13)
- Did: researched OPSI/AJPES PRS (dataset page + field catalogue), bizi.si terms, data.gov.hr. Wrote `docs/decisions/0001-registry-access.md`.
- Not done: Croatian developer portal (redirect loop for automated fetches), Serbia/BiH/MK.
- Next tool should: see "In progress" (everything left waits on 👤 tasks).
