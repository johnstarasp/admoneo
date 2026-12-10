# Delight animations

Status: approved by the owner in conversation, 2026-12-10.

## Why
Completing things should feel good. Today a reminder row jumps to its new place, a ticked checklist item just
moves, and the empty screens sit still. The aim is small, quick motion that rewards the user and never slows them down.

## What the owner asked for
1. **Completing a reminder** (Home row circle, swipe right, or Next up Done). The circle fills and a check draws
   itself in, a success haptic plays, then the row leaves smoothly instead of jumping. The data change waits at most
   ~300 ms for the animation. No tap is ever lost (a second tap is ignored, a row that scrolls away or is recycled
   still completes). Undo / toast behaviour is unchanged (Home has none).
2. **Ticking a checklist item** in the note editor. The strike-through sweeps across the text and the item fades in
   gently in the done group. Ticking the **last** open item gives a short success pulse on the note title and a
   success haptic.
3. **All clear on Home.** When the last open reminder of today is completed while Home is open (not on every app
   open), a short playful celebration: a check draws itself in a round badge and a burst of confetti in the app's
   palette, about 1.2 s. It never blocks touches (`pointerEvents="none"`) and runs once per transition.
   Confetti is made of Reanimated views (no new library): at most 40 pieces, transforms and opacity only.
4. **Empty states** (Home all clear, Notes empty, History empty): the illustration floats and breathes slowly in a
   loop, and stops when the screen is not focused. Notes and History get a small round illustration (an icon in a
   badge, like Home's) for this.
5. **Reduce Motion:** nothing moves. Things simply appear (the check is shown drawn, no confetti, no float, no
   sweep, no pulse). Haptics remain.

## Design notes
- **Home keeps done rows.** A reminder done today stays in Today, struck through, at the bottom. So "the row leaves"
  means: after the check is drawn the row fades out and shrinks a little, the data changes, and the row fades back
  in at its new place as done. FlashList measures rows itself, so the row's height is not animated.
- **All clear trigger.** Because done rows stay, Home does not become empty when the last reminder is completed.
  The celebration fires when the count of today's *open* reminders (overdue, later today, and Next up when it is
  today) drops from above zero to zero, Home is focused, and a Done was tapped on Home within the last 2 seconds.
  It is drawn as an overlay above Home: the badge with the drawn check, and the confetti.
- **Timing.** Check draw 220 ms; commit at 280 ms (≤ 300 ms); the row fades back in over 250 ms; confetti 1.2 s.
  The success haptic plays when the data changes, as the check finishes.
- **No new dependencies.** The check is a `react-native-svg` path whose stroke dash offset animates on the UI
  thread. Confetti and floats are Reanimated views.

## Code shape (owner's component rules)
- Durations, counts, distances and sizes live in `constants.ts` files; colours come from the theme.
- One component per file, arrow functions, `displayName` on memo components.
- Views are pure; animation logic lives in hooks: `use-check-draw.ts`, `use-complete-with-check.ts`,
  `use-confetti.ts`, `use-confetti-piece-style.ts`, `use-idle-float.ts`, `use-success-pulse.ts`,
  `use-strike-sweep.ts`, `use-checklist-tick.ts`, `use-all-clear-celebration.ts`.
- Pure helpers (confetti pieces, today's open count, what a tick means) are plain functions with unit tests.

## Testing
- Unit tests for the pure helpers and the hooks (timings, reduce motion, no lost taps, once per transition).
- View tests with props only.
- Maestro: the Home flows that complete reminders and the checklist flow, on iPhone 17 and iPhone SE.
- A quick frame check on the iPhone SE while completing a reminder and during the confetti.
