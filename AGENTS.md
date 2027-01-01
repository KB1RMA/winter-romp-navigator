# Agent instructions

For any AI agent or person changing this repository. `apps/mobile/AGENTS.md` adds Expo specifics, and `docs/architecture.md` explains the design.

## Safety and privacy

People drive by this map and share where they are.

- Never guess a direction. Draw an arrow only when the source is settled; show anything else as unconfirmed.
- Never show an old position as current. Every position carries its age.
- Sharing is off until someone turns it on, and turns itself off.
- Outside a group, only its name, tag, truck count and center, and whether that center is approximate, are visible, and only once it is published. Never say how far off it is, or because of whom. While a member lets people nearby join, attendees close by also see its name and tag, and nothing else. Never expose member names or group codes.
- Mark simulated groups and trucks wherever they appear, and never let the real event's server run them.
- Never commit `data/romp*`, `data/drone/`, `trails.generated.json` or `.dev.vars`. This repository is public. Private data also goes in `.easignore`: phone app builds upload everything not listed there.
- The official map is never public. The organizers allow it only for registered attendees (app store reviewers may also get it), and it is kept in the private repository `KB1RMA/no-whining-map`.
- Never build the trail map into the phone apps. They download it: see `docs/map-pack.md`.

## Data flow

In `apps/mobile/src`, each layer imports only from the ones above it. ESLint enforces this.

| Layer         | Holds                                                            |
| ------------- | ---------------------------------------------------------------- |
| `model/`      | Types and pure functions. No React, no I/O                       |
| `storage/`    | What this device remembers. The only code that writes to it      |
| `services/`   | The outside world: API, location, push, files. Never React       |
| `actions/`    | Everything a view can do                                         |
| `hooks/`      | Everything a view can read                                       |
| `components/` | Views used by more than one screen, or big enough to stand alone |
| `app/`        | Screens. A file here is a route                                  |

- Views read through `hooks/` and change things through `actions/`.
- Server data lives in `LiveProvider`. Do not copy it into component state.
- Compute what can be derived; do not store it.
- Use an effect only to sync with something outside React.
- Request and response types come from `packages/shared`. The API validates every input with those schemas.

## Code

- TypeScript is strict, and lint warnings fail the build. If a rule must be disabled, do it for one line and say why.
- The React Compiler is on. Add `useMemo` only where a native view needs a stable value, such as map sources.
- Prefer `map`, `filter` and `reduce`, `const`, and new values over mutation.
- Describe every form in `packages/shared/src/forms.ts` with Zod, messages included. The app and web map use it through react-hook-form (`components/formFields.tsx` and `components/ui/Field.tsx`); the account pages, which have no scripts, check with it on the server.
- Build forms and lists from `components/form.tsx`, which draws SwiftUI and Material controls. Use `components/ui.tsx` only for panels over the map.
- Build the web map's views from `apps/web/src/components/ui`, and put styles in a CSS Module beside the component: see `docs/web.md`.
- Colors (each sign-in provider's too), corner sizes, touch size and the web font are in `packages/shared/src/theme.ts`, for the app, web map, website and account pages. Change the look there, not in each one. In the app, colors reach styles through `colors`; on the web, through CSS variables such as `var(--paper)`. iOS follows the system's theme live; Android keeps the one it started with. Draw symbols with `components/Icon.tsx`.
- The website (`apps/site`) and the API's pages share their header, footer and styles through `packages/ui`. Pages there load no scripts: see `docs/site.md`.
- Check layouts on a phone and a tablet, upright and sideways. Use `useLayout`. Touch targets are at least 48 points: people wear gloves.
- D1 migrations run before the new Worker is live, so each must also work with the previous version.

## Commits

Pull requests are squash-merged. Use conventional commit titles under 72 characters.
