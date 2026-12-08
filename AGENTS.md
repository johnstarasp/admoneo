This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Component rules (owner's rules — apply to every new or changed component)

- **Constants live in their own files, never inside a component file.** Put them in a `constants.ts` next to the feature (e.g. `src/features/home/constants.ts`) or in `src/theme` / `src/domain` when shared. A component file imports them.
- **One component per file.** A file exports exactly one component. A sub-component, even a small one, gets its own file.
- **Arrow functions.** Write components as arrow functions (`export const Row = (props: RowProps) => …`, `memo((props: RowProps) => …)`), and write the handlers and helpers inside them as arrow functions too. Do not use `function` declarations for components.
- **View components are pure.** A view takes props and returns markup. No state, effects, data loading, services, navigation, timers or business rules. It may only read look-and-feel (theme, translations, safe-area insets, text scale). Conditions are limited to showing or hiding what the props say.
- **Logic goes in a wrapper component (container).** When a view needs data or behavior, write a wrapper that holds the logic (hooks, view model, handlers) and renders the pure view with plain props. Name the pair clearly, for example `ReminderRowContainer.tsx` → `ReminderRow.tsx`.
- **Tests follow the split.** Test pure views with props only. Test logic in the view-model hook or the container.
