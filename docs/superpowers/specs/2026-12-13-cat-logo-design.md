# Cat logo (logo D) design

Approved by the owner on 2026-12-13 (board of every variant reviewed first).

## Intent

Replace the bell logo with an original, flat, characterful mark: a black cat peeking over a note card with a checked
row. The style was inspired by a flat cat illustration the owner liked; the cat is our own drawing, not a copy.
The app name stays "Admoneo" for now (a rename may come later; nothing here depends on the name).

## Look

- Colours: cream `#F4EEDF`, ink `#1F1B2D`, periwinkle `#9AA8FC` (left eye, card), amber `#F2B33D` (right eye, nose,
  checked box). Dark variant: background `#2B2647`, cat `#0F0C19`, card `#8F9BF5`.
- Full artwork (app icons): ears + head, odd eyes with slit pupils, amber nose, card with two rows (first checked),
  paws over the card's top edge.
- Compact mark (in-app: launch tile, Home header mark): head scaled up, card runs off the tile's bottom, one
  checked row. Reads at 28 pt.
- One-colour glyph (iOS tinted, Android themed icon): cat solid with eye holes, card as an outline with its rows.
- Android notification glyph: white head with eye holes above a bar.

## Where it goes

- iOS: `assets/expo.icon` (Icon Composer): cream fill, dark fill specialisation; light artwork layer, dark artwork
  layer and a white glyph layer switched by appearance (`hidden-specializations`). `assets/images/icon.png` (1024,
  App Store / fallback).
- Android: adaptive foreground (artwork inside the 66% safe zone), cream background, monochrome glyph; notification
  small icon. Adaptive background colour = cream.
- Splash: `splash-icon.png` = the compact mark in its first-frame state (cat lowered, box unchecked), light and dark
  images; splash background colours stay equal to the theme backgrounds (Home is revealed under them).
- In-app: `LogoTile` redrawn as the compact mark, light or dark. Header mark follows the app theme; the launch tile
  follows the system scheme (as the native splash does).
- Favicon from the compact mark.

## Launch animation

Same frame and about the same timing as before (first frame = native splash, 120 pt tile; exit at 600 ms, total 1.37 s; glide onto the
header mark; Reduce Motion crossfade; tap to skip; safety timeout). Inside the tile, instead of the bell ring:
the head rises from peeking (hold 100, spring up), the tick pops in (260), the cat blinks (340-490).

## Approaches considered

1. One design everywhere (full artwork also in-app): simplest, but the note lines blur at 28 pt.
2. Full artwork for app icons, compact mark in-app (chosen): readable at every size; launch tile and header mark are
   the same drawing, so the glide hand-off stays seamless.
3. Morph full → compact during the glide: smooth but complex for a 150 ms difference nobody sees.

## Decisions left to the builder

Asset generation is a dev-time script (`scripts/brand/render-brand.mts`) that writes the SVGs and renders PNGs with
headless Chrome, so all files come from one geometry source.
