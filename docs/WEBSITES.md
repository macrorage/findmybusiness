# WEBSITES.md: website direction (the step after the system works)

Owner's feedback, 2026-12-20: the generated websites are **not good enough**. They feel like an afterthought
of the system, "manufactured" in a few minutes. The current layouts are placeholders, not a base to polish.

**When:** after the system works end to end (PROGRESS.md "In progress"). Then this is the main focus.

## The principle: website first, system second
1. Design **one complete website** for one trade, by hand, until the owner says "this is the website I like".
2. Turn that approved website into a template.
3. Build the automation around it, so the system reproduces that quality for other businesses.

Don't start from the schema or the generator. If the approved design needs new fields, sections or
assets, change `src/lib/sitegen/` to fit the design, not the design to fit the code.

## One template per type of business
- Each type gets its own template: hairdressers, plumbers, nail salons, small shops, and so on.
  Today there are only 4 shared layouts (beauty, trades, food, lodging).
- Within a type, the layout stays very similar from business to business.
- Trades without an approved template keep the current layout until theirs is ready.

## What the system adapts for each business
- **Brand colours** that are correct for that business, not just a preset palette.
- **Logo**, if there is one.
- **Reviews** from that business's own Google listing (already built: `src/lib/reviews/`).
- Name, services, contact details, opening hours and text.

## Still applies
- Photo and logo permission, legal pages, accessibility and speed (PRODUCT §5.5, §8, §9).
- Golden-set browser tests for every template (PRODUCT §11).

## Open questions (ask the owner when this step starts)
- Which trade first? Proposal: hairdressers.
- 2–3 websites they like (any trade or country), for direction only. Never copy a design.
- Where do brand colours come from before the owner of the business replies? Proposal: from a logo the
  human uploads with permission, otherwise the template's own default colours.
