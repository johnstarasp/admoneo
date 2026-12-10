# Quick add: "Type it like you'd say it" — design

Status: **approved** by the owner (2026-12-10, in conversation).

## What the owner sees

In the Add / Edit reminder sheet, the title field understands a time phrase typed into it:

| Typed | Chip | Title after Use |
| --- | --- | --- |
| Call mom tomorrow at 6 | Tomorrow · 18:00 | Call mom |
| Πλήρωσε ρεύμα κάθε μήνα στις 5 | Κάθε μήνα · ημέρα 5 · 09:00 | Πλήρωσε ρεύμα |
| Vitamins every day 9am | Every day · 09:00 | Vitamins |
| Meeting Friday 14:30 | Fri, Dec 11 · 14:30 | Meeting |
| σε 20 λεπτά βγάλε το φαγητό | Σήμερα · 12:20 | βγάλε το φαγητό |

- About 150 ms after typing stops, a chip appears under the title card: what was understood (resolved, in the
  user's 12/24-hour format) and the typed text with the understood words tinted.
- **Use** (tapping the chip or its Use button) fills the time and, when one was understood, the repeat, and removes
  the understood words from the title. Nothing changes until then: it is never automatic.
- **×** hides the chip for as long as the same words are understood (typing more of the title does not bring it
  back; changing the time words does).
- An edited reminder's title as loaded (or a title prefilled from a note) shows no chip until it is changed.
- Accessibility: the chip is one button, "Understood: tomorrow at 18:00. Double-tap to use.", at least 44 pt high;
  × is its own 44 pt button. At large text the chip stacks and wraps; it sits right under the title card, so it
  stays above the keyboard on an iPhone SE at accessibility sizes.

## What it understands (EN and EL, any UI language)

Matching is case- and accent-insensitive (αύριο = αυριο = ΑΎΡΙΟ), with final sigma folded (ς = σ).

- **Relative days:** today, tonight, tomorrow (tmrw), (the) day after tomorrow; σήμερα, απόψε, αύριο, μεθαύριο.
- **Weekdays:** Friday, on Friday, this Friday, next Friday, by Friday (short forms Fri, Mon… only after on / this /
  next / every); Παρασκευή, την Παρασκευή, το Σάββατο, την επόμενη / άλλη / ερχόμενη Παρασκευή, Παρ.
- **Dates:** 5/1, 5/1/2027, 5 Jan, 5th January, Jan 5, 5 Ιανουαρίου, 5 Ιαν, on the 5th, την 5η.
  Numeric dates are day-first (5/1 = 5 January) except for English with a 12-hour clock (US style, 5/1 = May 1).
- **Times:** at 6, at 6:30, 6pm, 6 pm, 6p.m., 9am, 18:00, at 18.30, noon / midday / midnight, at 6 o'clock;
  στις 6, στις 18:30, 6μμ, 6 π.μ., στις 6 και μισή / και τέταρτο / παρά τέταρτο.
- **Parts of the day:** in the morning / afternoon / evening, at night, this morning, tomorrow evening;
  το πρωί, το μεσημέρι, το απόγευμα, το βράδυ, τη νύχτα, αύριο πρωί. A bare part of the day ("Morning run")
  counts only right after a day word.
- **In …:** in 20 minutes / min, in 2 hours / h, in an hour, in half an hour, in 3 days, in a week;
  σε 20 λεπτά, σε 2 ώρες, σε μία ώρα, σε μισή ώρα, σε 3 μέρες, σε μια εβδομάδα.
- **Repeats**, only onto the rules the app has (`Recurrence`: daily, weekdays, weekly with days, monthly on a
  day, every 2–30 days):
  - every day, daily, everyday; κάθε μέρα, καθημερινά → Daily
  - every weekday, on weekdays; κάθε καθημερινή, τις καθημερινές → Weekdays
  - every week, weekly (+ on Friday); κάθε εβδομάδα (+ την Παρασκευή) → Weekly (that day, or the start day's)
  - every Monday (and Thursday), on Mondays; κάθε Δευτέρα (και Πέμπτη), τις Δευτέρες → Weekly on those days
  - every month (on the 5th), monthly, on the 5th of every month; κάθε μήνα (στις 5), στις 5 κάθε μήνα,
    κάθε 5 του μήνα → Monthly on that day (default: the start day's date)
  - every 3 days, every other day; κάθε 3 μέρες, μέρα παρά μέρα → Every N days (N 2–30; N = 1 is daily)
  - Anything the app cannot represent (every year, every hour, every 2 weeks, every weekend, every 45 days,
    κάθε χρόνο, κάθε Σαββατοκύριακο…) makes the whole text **not understood** (no chip), so a chip never shows a
    half-truth.

Not understood on purpose: bare numbers ("Room 6", "iPhone 15", "6 eggs", "Buy 2 milk"), bare part-of-day words,
"may" / "sun" / "sat" as words, fractions with units, a second day or time after the first (left in the title).

## Ambiguity rules

- **Default time.** A day or repeat with no time: 09:00. Parts of the day: morning 09:00, noon 12:00,
  afternoon 15:00, evening / tonight 20:00 (the quick chips' evening), night 21:00.
- **Clock hours 1–11 without am/pm** ("at 6", "στις 6"):
  - alone (no day): the next future one — today 18:00 if it is after 06:00 and before 18:00, today 06:00 before
    06:00, tomorrow 06:00 after 18:00;
  - with "today" / "tonight": the next future one today; none left today → not understood;
  - on another day or in a repeat: daytime reading, so the result does not depend on when it was typed —
    1–6 → afternoon (13–18), 7–11 → morning; "tomorrow at 6" = 18:00;
  - a part of the day decides when present ("at 6 in the morning", "στις 8 το βράδυ").
  - 12 is noon; 0 and 13–23 are literal; a leading zero ("06:30") is literal.
- **The 24-hour preference** sets how the chip writes times (18:00 vs 6:00 PM) and, with English, whether
  numeric dates are month-first. Readings do not change with it: people on 24-hour clocks still say "at 6" for 18:00.
- **A time alone that already passed today** means tomorrow.
- **A weekday alone** means its next occurrence; today counts only if the time is still ahead.
  "next Friday" is always after today (1–7 days ahead).
- **A date without a year** that has passed this year (or is today with the time passed) means next year.
  Invalid dates (31/2) are not understood.
- **Explicit today with a past time** ("today at 9" at 10:00) is not understood.
- **In 20 minutes** counts from the current whole minute (as the quick chips).
- **Repeats** start at the first slot after now on or after the start day (today, or the day given).
- **DST** (tests run in Europe/Athens): wall-clock times are built from calendar fields, so "tomorrow at 9" is
  09:00 across a change; a time inside the spring gap (03:30 on 28 Mar 2027) becomes the wall time the clock
  shows (04:30); "in 2 hours" is absolute.
- The chip always shows the resolved result, never the raw words.

## Technical

- `src/domain/quick-parse/` (pure TypeScript, no `Date.now()`; `now`, the language and 24-hour preference are
  inputs):
  - `normalize.ts` — case / accent / final-sigma folding that keeps a map back to the original characters;
  - `tokenizer.ts` — words, numbers, clock times (18:00), dates (5/1), am/pm with dots (p.m., π.μ.);
  - `vocabulary-en.ts`, `vocabulary-el.ts` — the words of each language; `rules.ts` — the phrase matchers that
    turn tokens into parts (day, time, part of day, "in …", repeat, unsupported);
  - `resolver.ts` — parts + `now` → the first moment, date, time and repeat;
  - `index.ts` — `parseQuickAdd(text, { now, lang, uses24h })` →
    `{ title, at, date, time, repeat?, matchedRanges } | null`.
- `src/features/edit/use-quick-parse.ts` — debounced (150 ms) parse of the title, the chip's texts, dismiss and use.
- `src/features/edit/components/QuickParseChip.tsx` — pure view (props only).
- Wired in `EditReminderScreenContainer` (hook + Use → `setTitle`, `pickDateTime`, `setRepeat`); the view renders
  the chip under the title card.
- Tests: 200+ table-driven parser cases with fixed `now` (EN, EL, accents, DST, month ends, past times, false
  positives), hook tests, chip view tests (props only), a container test for Use, and Maestro flow
  `16-quick-add.yaml` (one EN and one Greek phrase, Use, check the fields and the title).
