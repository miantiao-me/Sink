# Sink Repository Guide

## Non-obvious constraints

- Write all documentation and code comments in English.
- Use Node.js 24 or newer and pnpm 12 (`package.json` is authoritative). Tooling is unified via Vite+ (`vp`, which bundles Vite 8, Rolldown, Oxlint with `oxlint-tsgolint`, Oxfmt, and Vitest 5). Do not add ESLint, Prettier, or standalone Vitest.
- The root package is the TanStack Start + Nitro v3 Cloudflare Workers app; `docs/` is the `@sink/docs` Fumadocs + TanStack Start static documentation workspace package; `extension/` is the `@sink/extension` WXT + React 19 browser extension workspace package (reusing `src/styles/globals.css`, `src/components/ui/**`, `src/lib/utils.ts`, and `#shared/**` without copying files); `app/` is the standalone `@sink/app` Expo SDK 58 iOS & Android mobile client with its own `app/pnpm-workspace.yaml` and `app/AGENTS.md` (intentionally excluded from the root pnpm workspace, Oxlint/Oxfmt, and Vitest).
- Do not hand-edit `src/components/ui/**` (managed by shadcn Base UI) or `src/components/charts/**` / `src/components/shimmering-text.tsx` (vendored Bklit UI chart primitives). They are excluded from Oxlint and Oxfmt.
- Read `DESIGN.md` before UI work. The authoritative design sources are `src/styles/globals.css`, `src/components/ui/**`, and `src/components/charts/**`; `DESIGN.md` is a derived summary aligned with Bklit UI tokens (`--chart-1..5`, `--chart-scale-01..05`).
- Do not invent undocumented design tokens.
- Feature-level classes should stay focused on layout and composition. Prefer shared component variants and sizes over overriding primitive chrome such as radius, border, shadow, background, typography, padding, height, or focus, hover, and disabled states. Recurring product-specific exceptions should become app-owned wrappers outside `src/components/ui/**`.
- Use `DropdownMenu` for compact contextual action lists and `Popover` for richer anchored content; do not simulate menu items with buttons inside a `Popover`.
- Compose dashboard navigation and utilities with `SidebarMenu`, `SidebarMenuItem`, and `SidebarMenuButton`; do not recreate sidebar hover, focus, radius, or collapsed behavior with raw controls.
- After changing design tokens or `DESIGN.md`, run `npx @google/design.md lint DESIGN.md` and resolve all errors.
- All imports in `src/`, `server/`, and `shared/` are explicit (zero framework auto-imports). Use `lucide-react` for Lucide icons and `@icons-pack/react-simple-icons` for brand icons.
- Application forms must live in dedicated `*Form.tsx` components using `@tanstack/react-form` and Zod.
- Business dialogs must live in dedicated `*Dialog.tsx` or `*Modal.tsx` components; use `AlertDialog` for confirmations and `ResponsiveModal` for task content that adapts between dialog and drawer, and do not inline these implementations in unrelated components.
- Locale messages live in `i18n/locales/<locale>/*.json` and are loaded through `i18n/i18n.ts` into `i18next` / `react-i18next` with single-brace `{var}` interpolation. Organize feature messages by their owning product domain; do not introduce cross-cutting `ux`, `ui`, or `messages` namespaces at the top level or across product domains.
- Keep every locale directory aligned on module files, translation keys, and interpolation placeholders. Run `pnpm locales:check` after changing locale files, and update every locale and all application references in the same change.

## Setup and commands

```bash
pnpm install                              # also runs build:map, gen:types, and git hook setup
pnpm dev                                  # Vite+ dev server on port 7465
pnpm build                                # production build (8 GB Node heap) + .cloudflare/output/v1/
pnpm preview                              # local Worker preview via `cf dev`
pnpm dev:docs                             # Fumadocs dev server on port 4321
pnpm build:docs                           # static Fumadocs export to docs/dist/client
pnpm preview:docs                         # preview the docs build
pnpm dev:extension                        # WXT Chrome MV3 extension dev server with HMR
pnpm build:extension                      # WXT Chrome MV3 production build to extension/.output/chrome-mv3
pnpm zip:extension                        # package extension zip for store upload
pnpm check:extension                      # extension typecheck, Oxfmt, and Oxlint
pnpm test:extension                       # extension Vitest unit tests
pnpm lint                                 # Oxlint (type-aware + type-check + deny warnings)
pnpm lint:fix                             # auto-fix lint issues
pnpm fmt                                  # Oxfmt format
pnpm fmt:check                            # Oxfmt check only
pnpm types:check                          # Vite+ unified check (`vp -C . check`: fmt + lint + typecheck)
pnpm locales:check                        # verify all 11 locale directories stay aligned
pnpm test --run                           # full Vitest run, not watch mode
pnpm test --run tests/api/link.spec.ts    # one test file
pnpm test --run -t 'creates new link'     # tests matching a name
```

- Authenticated tests read `SINK_SITE_TOKEN` (with `NUXT_SITE_TOKEN` fallback) from `.env`, using `.env.example` as the template.
- There is no validation CI workflow. Run the relevant lint, format, typecheck, build, and test commands locally.
- The pre-commit hook runs `vp lint --fix` and `vp fmt` on staged files; it does not replace full-project verification.

## Architecture and data flow

- `src/` is a React 19 + TanStack Start + TanStack Router app: `/` (`src/routes/index.tsx`) and `__root.tsx` are SSR-enabled and prerendered by Nitro v3 (`prerender: { routes: ['/'] }`), while `/dashboard/**` (`src/routes/dashboard.tsx`) runs with `ssr: false` as a client-only SPA, and `/dashboard` redirects to `/dashboard/links`.
- `server/` is the Nitro v3 + H3 v2 backend using the `cloudflare_module` preset, targeting Cloudflare Workers (with Static Assets) exclusively. Cloudflare Pages is not supported.
- `shared/` owns Zod schemas, cross-runtime utilities, and shared types. Prefer `#shared/...`; never import `src/**` from `server/**`. Move cross-runtime code to `shared/**` instead.
- Runtime configuration uses `SINK_*` environment variables with automatic fallbacks to `NITRO_*`, `NUXT_PUBLIC_*`, and `NUXT_*` in `server/config/runtime.ts`. Public UI config is served at runtime by the unauthenticated `GET /api/config` endpoint and loaded once by the client.
- Use `@tanstack/react-query` + `apiFetch` (`src/lib/api.ts`) for server state, polling, searches, and mutations, and `zustand` (`src/stores/*`) for client-only session, filter, theme, and UI state.
- D1 is the authoritative link store. KV is a write-through read cache and the temporary source for pre-D1 links until D1 records a completed KV-to-D1 migration run. Route link persistence through `server/utils/link-store.ts`; direct KV-only writes can lose authoritative data.
- Link validation has separate create, edit, import, stored, and legacy-KV contracts in `shared/schemas/link.ts`. Do not merge them or remove legacy KV parsing without explicit confirmation that every deployed instance has completed KV-to-D1 migration.
- `server/middleware/1.redirect.ts` intentionally runs before `2.auth.ts`: public short-link resolution happens first, while every `/api/**` request (except `GET /api/config`) is authenticated by site token or allowed Cloudflare Access identity.
- Cloudflare Workers bindings (`DB`, `KV`, `ANALYTICS`, `ANALYTICS_SQL`, `AI`, `R2`, `ASSETS`) are declared in `cloudflare.config.ts` and managed by `cf`. Regenerate the ignored `.cloudflare/types/index.d.ts` with `pnpm gen:types` after changing bindings.
- The realtime dashboard (`/dashboard/realtime`) is intentionally pseudo-live: it polls analytics every 10 seconds, then replays initial and newly discovered access events through a bounded client-side queue at roughly one event per second. It renders an interactive 3D/2D `GlobeChart` (Bklit UI) with country coloring and city pulse markers; pausing stops polling, queue replay, and globe motion. It is not an SSE or WebSocket stream.
- OpenAPI docs remain served at `/_docs/openapi.json`, `/_docs/scalar`, and `/_docs/swagger`.

## Database and deployment

```bash
pnpm db:generate         # schema: server/database/schema.ts; output: drizzle/
pnpm db:migrate:local    # apply migrations to local D1 via cf
pnpm db:migrate:remote   # mutates the configured remote D1 database
```

- Commit generated migrations when changing the Drizzle schema; tests read and apply migrations from `drizzle/` automatically.
- Prefer Drizzle ORM for constructing and executing SQL. Use raw D1 SQL only when Drizzle cannot express the operation clearly or an existing migration-specific atomic pattern must be preserved.
- `pnpm deploy` runs remote D1 migrations and publishes `.cloudflare/output/v1/` via `cf deploy --prebuilt`. Treat `pnpm deploy` and `pnpm db:migrate:remote` as production-mutating commands; use `cf deploy --prebuilt --dry-run` for local verification.

## Testing quirks

- Vitest uses `@cloudflare/vitest-plugin` against `cloudflare.config.ts`, one Worker, `isolate: false`, and `maxWorkers: 1`. Storage is shared across the run. Analytics SQL is remote-only, so `tests/setup.ts` supplies a local stub.
- Worker tests execute `.output/server/worker.mjs` built by `pnpm build`. Always run `pnpm build` after server changes before running the full test suite, or tests may exercise stale output.
- Use unique slugs and cleanup helpers from `tests/utils.ts`; do not make state-sharing suites concurrent.
- `tests/setup.ts` applies all D1 migrations before tests. Update migrations, not ad hoc test setup, when schema changes.

## Generated artifacts

- `pnpm install` regenerates ignored `public/countries.geojson` via `build:map` and `.cloudflare/types/index.d.ts` via `gen:types`.
- `pnpm build` regenerates ignored `.output/`, `.cloudflare/output/v1/`, and `src/routeTree.gen.ts`.
- `pnpm build:docs` regenerates ignored `docs/dist/`, `docs/.source/`, and `docs/src/routeTree.gen.ts`.
- `pnpm build:extension` regenerates ignored `extension/.wxt/` and `extension/.output/`.
- `pnpm build:testimonials` updates `src/data/testimonials.json`; it is network-dependent and randomizes order.
