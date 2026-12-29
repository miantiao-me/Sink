# Sink Repository Guide

Self-hosted URL shortener with analytics running on Cloudflare Workers (TanStack Start + React 19 + Nitro v3 + D1/KV/R2/Analytics Engine).

## Tech stack & sibling edition

- **Server**: Nitro v3 + H3 v2 on Cloudflare Workers with Static Assets (`cloudflare_module` preset, deployed via `cf`; Cloudflare Pages is unsupported).
- **Frontend**: React 19, TanStack Start, TanStack Router, TanStack Query, TanStack Form, and Zustand.
- **UI & Charts**: shadcn/ui (Base UI, `base-vega`), [Bklit UI](https://github.com/bklit/bklit-ui) charts (`@bklit` registry), and Tailwind CSS v4.
- **Storage & Services**: Cloudflare D1 (Drizzle ORM) as authoritative link store, Workers KV as write-through read cache, Analytics Engine for telemetry, optional R2 for backups/uploads, and optional Workers AI.
- **MCP**: Built-in `POST /api/mcp` using `@modelcontextprotocol/server` SDK v2 (per-request transport with stateless JSON fallback).
- **Toolchain & Docs**: Vite+ (`vp`), Fumadocs (`@sink/docs`), WXT (`@sink/extension`), and Expo SDK 58 (`@sink/app`).
- **Sibling repository**: [Slite](https://github.com/miantiao-me/Slite) is the Node.js 24+/Docker sibling edition. Keep features, API contracts, and file organization compatible wherever practical.
- **Agent skills**: Sink ships coding-agent skills installable via `npx skills add miantiao-me/sink`.

## Non-obvious constraints

- Write all documentation and code comments in English.
- Use Node.js >=24 and pnpm 12 (`package.json` is authoritative). Root tooling is unified via Vite+ (`vp`: Vite 8, Rolldown, Oxlint with `oxlint-tsgolint`, Oxfmt, Vitest 5). Do not add ESLint, Prettier, or standalone Vitest to the root package.
- Workspace scope: root is the Cloudflare Workers app; `docs/` (`@sink/docs`, see `docs/AGENTS.md`) and `extension/` (`@sink/extension`, see `extension/AGENTS.md`) are pnpm workspace packages; `app/` (`@sink/app`, see `app/AGENTS.md`) is an isolated Expo package with its own `app/pnpm-workspace.yaml`. Root `vite.config.ts` centralizes Oxlint (`typeAware` + `typeCheck`) and Oxfmt across **all four packages** (`vp check` discovers each package's `tsconfig.json` automatically; install `app` dependencies via `pnpm -C app install` before running full-repo `pnpm check`, or scope Web-only checks with `vp check src server shared tests scripts`). Vitest suites remain separate per package.
- Do not hand-edit `src/components/ui/**` (shadcn Base UI), `src/components/charts/**`, or `src/components/shimmering-text.tsx` (vendored Bklit UI primitives); all are excluded from Oxlint and Oxfmt.
- Read `DESIGN.md` before UI work across **Web, Mobile App, Browser Extension, and Docs** (`src/styles/globals.css`, `shared/config/chart-palettes.ts`, `src/components/ui/**`, and `src/components/charts/**` are authoritative). Do not invent undocumented tokens or override primitive chrome (radius, border, shadow, background, typography, padding, height, interaction states) in feature classes; build app-owned wrappers outside `src/components/ui/**` for recurring exceptions. Use `DropdownMenu` for action lists, `Popover` for anchored content, and `SidebarMenu`/`SidebarMenuItem`/`SidebarMenuButton` for sidebar nav. Run `npx @google/design.md lint DESIGN.md` after changing tokens or `DESIGN.md`.
- Brand icon assets across all platforms are generated deterministically from `scripts/build-icons.mjs` (`pnpm build:icons`); keep `<SinkLogo />` (`src/components/SinkLogo.tsx`) aligned with it.
- All imports in `src/`, `server/`, and `shared/` are explicit (zero framework auto-imports). Use `lucide-react` for Lucide icons and `@icons-pack/react-simple-icons` for brand icons.
- Application forms live in dedicated `*Form.tsx` components (`@tanstack/react-form` + Zod). Business dialogs live in dedicated `*Dialog.tsx` / `*Modal.tsx` components (`AlertDialog` for confirmations, `ResponsiveModal` for adaptive task flows); do not inline them in unrelated components.
- Locale JSON files live in `i18n/locales/<locale>/*.json` (declared in `i18n/config.json` with regional tags + flag emojis—`en-US`, `zh-CN`, `zh-TW`, `ja-JP`, `ko-KR`, `de-DE`, `fr-FR`, `id-ID`, `it-IT`, `pt-BR`, `pt-PT`, `vi-VN`, `ar-SA`—and mirrored in `shared/config/locales.ts`, `extension/src/lib/locales/*.json`, and `app/src/locales/*.json`). Group Web keys by owning product domain—never add cross-cutting `ux`, `ui`, or `messages` namespaces. Keep all 13 locales aligned across Web, Extension, and Mobile App on modules, keys, and single-brace `{var}` placeholders, and run `pnpm locales:check` after edits.

## Test design

- Test observable behavior at the lowest layer that can verify it. Keep distinct boundary cases and use representative values for equivalent inputs.
- Keep shared behavior covered in both editions with matching test names and paths where practical. Reserve integration tests for cross-layer behavior and platform-specific guarantees.

## Commands & verification

```bash
pnpm install                              # runs build:map, gen:types, and simple-git-hooks
pnpm dev                                  # applies local D1 migrations + Vite+ dev server on :7465
pnpm build                                # production build (8 GB heap) -> .output/ & .cloudflare/output/v1/
pnpm preview                              # local Worker preview via `cf dev`
pnpm check                                # repo-wide fmt + lint (type-aware, deny warnings) + typecheck (`vp -C . check`; alias: `pnpm types:check`)
pnpm check:docs                           # docs-only `vp check`
pnpm check:extension                      # extension `wxt prepare` + `vp check`
pnpm check:app                            # mobile app `vp check` (requires `pnpm -C app install`)
pnpm lint:fix                             # auto-fix repo-wide Oxlint issues
pnpm fmt                                  # format repo-wide files with Oxfmt
pnpm locales:check                        # verify all 13 locale packs across Web, Extension, and App
pnpm build:icons                          # regenerate Web, Docs, App, and Extension icon assets
pnpm test --run                           # full root Vitest suite (non-watch)
pnpm test --run tests/api/link.spec.ts    # single test file
pnpm test --run -t 'creates new link'     # tests matching a name
pnpm test:extension                       # extension Vitest suite (supports file/name args)
pnpm test:layout                          # browser layout checks for Web and Chrome extension pages
pnpm build:docs                           # static Fumadocs export to docs/dist/client
```

- There is no validation CI workflow (only `issue-assistant.yml`); run `pnpm types:check`, relevant tests, and subpackage checks locally before finishing.
- Pre-commit (`simple-git-hooks` + `lint-staged`) runs `vp lint --fix` and `vp fmt` on staged files only; it does not replace full checks.
- Authenticated tests read `SINK_SITE_TOKEN` (fallback `NUXT_SITE_TOKEN`) from `.env` (template: `.env.example`).

## Architecture & gotchas

- `src/` (React 19 + TanStack Start/Router): `/` and `__root.tsx` are SSR-prerendered (`prerender.routes: ['/']`); `/dashboard/**` runs client-only (`ssr: false`), and `/dashboard` redirects to `/dashboard/links`. Use `@tanstack/react-query` + `apiFetch` (`src/lib/api.ts`) for server state and `zustand` (`src/stores/*`) for client-only state.
- `server/` (Nitro v3 + H3 v2, `cloudflare_module` preset) targets Cloudflare Workers with Static Assets exclusively (Cloudflare Pages is unsupported). `shared/` owns cross-runtime Zod schemas, types, and utilities (`#shared/...`); never import `src/**` from `server/**`.
- Runtime env vars use `SINK_*` with `NITRO_*` / `NUXT_PUBLIC_*` / `NUXT_*` fallbacks in `server/config/runtime.ts`; public config is served unauthenticated by `GET /api/config`. When adding a non-secret runtime var, also add it to the allowlists in `cloudflare.config.ts` (`PUBLIC_RUNTIME_VAR_NAMES` / `SERVER_RUNTIME_VAR_NAMES`) so `cf deploy` forwards it as a Worker var—never add secrets (`SINK_SITE_TOKEN`, `SINK_WEBHOOK_SECRET`).
- D1 is the authoritative link store; KV is a write-through read cache and temporary fallback until D1 records a completed KV-to-D1 migration. Always persist links through `server/services/link-store/index.ts`; direct KV writes lose authoritative data.
- `server/services/analytics/` owns Analytics Engine access logs, query construction, ownership filters, and query execution for API routes and MCP tools.
- `shared/schemas/link.ts` maintains separate create, edit, import, stored, and legacy-KV contracts—do not merge them or drop legacy KV parsing.
- Middleware order in `server/middleware/` is load-bearing: `0.openapi.ts` (injects Zod JSON Schemas into `/_docs/openapi.json` because Nitro's `defineRouteMeta` is static-only; update it when changing documented request bodies) -> `1.redirect.ts` (public short-link resolution first) -> `2.auth.ts` (authenticates `/api/**` except `GET /api/config` via site token or Cloudflare Access) -> `3.link-store-gate.ts` (blocks link-store routes while KV-to-D1 migration is pending).
- Workers bindings (`DB`, `KV`, `ANALYTICS`, `ANALYTICS_SQL`, `AI`, `R2`, `ASSETS`) are declared in `cloudflare.config.ts`; run `pnpm gen:types` after changing bindings to regenerate `.cloudflare/types/index.d.ts`.
- `/dashboard/realtime` is intentionally pseudo-live (10s polling + bounded client-side replay queue at ~1 event/sec on Bklit `GlobeChart`); do not replace it with SSE or WebSockets.
- OpenAPI docs are served at `/_docs/openapi.json`, `/_docs/scalar`, and `/_docs/swagger`.

## Database & deployment

```bash
pnpm db:generate         # Drizzle schema: server/database/schema.ts -> drizzle/
pnpm db:migrate:local    # apply migrations to local D1 (.wrangler/state) via cf
pnpm db:migrate:remote   # MUTATES remote D1 (requires DEPLOY_D1_DATABASE_ID)
```

- Commit generated `drizzle/` migrations whenever `server/database/schema.ts` changes; tests apply `drizzle/` automatically. Prefer Drizzle ORM over raw D1 SQL unless Drizzle cannot express the operation or an atomic migration pattern must be preserved.
- `pnpm deploy` runs `pnpm db:migrate:remote && cf deploy --prebuilt`. Treat `pnpm deploy` and `pnpm db:migrate:remote` as production-mutating—ask first or use `cf deploy --prebuilt --dry-run` locally.

## Testing quirks

- Vitest runs `@cloudflare/vitest-plugin` against `cloudflare.config.ts` with one shared Worker (`isolate: false`, `maxWorkers: 1`); `tests/setup.ts` stubs remote-only `ANALYTICS_SQL` and applies `drizzle/` migrations.
- Worker/API tests execute `.output/server/worker.mjs` built by `pnpm build`. Always run `pnpm build` after `server/` or `cloudflare.config.ts` changes before running Worker tests, or tests will hit stale output.
- Use unique slugs and cleanup helpers from `tests/utils.ts`; never mark state-sharing suites concurrent.

## Generated & ignored artifacts

- `pnpm install` regenerates `public/countries.geojson` (`build:map`) and `.cloudflare/types/index.d.ts` (`gen:types`).
- `pnpm build` regenerates `.output/`, `.cloudflare/output/v1/`, and `src/routeTree.gen.ts`.
- `pnpm build:testimonials` mutates tracked `src/data/testimonials.json` (network-dependent, randomized order); do not run casually.
