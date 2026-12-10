# Project rules (keep in force for the whole project)

## What this is
A personal daily exercise PWA for one user (35 year old male, Perth). Health first, basketball second. Offline-first, static, no backend. Full brief is in the first message (PROMPT.md). Training rules are in `docs/rules.md`. User profile is in `docs/profile.md`. Starter exercise data is in `data/exercises_seed.json`.

## What he is chasing
Health trajectory (declining, holding or improving) and feeling athletic again like his elite athlete years. Athletic and practically healthy, not muscular or six-pack. No aesthetic targets. Demo clips must be short and get to the movement fast.

## Source of truth
- `docs/rules.md` decides all training numbers and if/then logic. Do not change them without asking. Treat them as priors that the app updates from logged data.
- The seed library is a starting point. Extend it only to fill gaps by movement pattern and context.

## Working with the user
- Assume he has not read your reports or the code. Before recommending anything, say in plain words what happened or what exists.
- Plain words over figures when explaining results. Numbers go behind a details expander.
- No em dashes anywhere (code comments, UI text, reports).
- When revising or consolidating anything, say explicitly what was removed or changed and why. Do not silently drop agreed items.
- When a step is clearly going to fail as planned, build what it needs first.
- Avoid long test runs. Test an isolated piece once, when it is in its final state.
- At the start of each milestone, say which Claude model and effort level suit it, per the brief.
- Do not hedge with constant cautions. Give a decision, and name a better alternative only when you have one.

## Hosting and data
- Target hosting is GitHub Pages (static, no server). The app repo will probably be public, so never commit personal data. `docs/profile.md`, exported data, tokens and `.env` stay out of git.
- All progress and learned memory persist on the device (IndexedDB), save automatically, survive app updates, and can be exported and imported. Optional sync goes through a separate private data repo with a fine-grained token that is stored only on the device.

## Code rules
- TypeScript, Vite, minimal dependencies.
- All training logic in pure functions under `engine/`, no UI imports.
- Priors and tunable numbers live in one config file.
- Versioned storage schema with migrations. Export and import as JSON.
- Mobile first. Large tap targets.
- Heart rate fields exist in the data model but are hidden until the user turns on the device setting.
- Never claim a demo video is verified unless the user pasted it.
