# Sink Documentation Site Guide

Static Fumadocs + TanStack Start documentation site (`@sink/docs`) deployed to Cloudflare Workers Static Assets (`sink-docs`).

## Commands & verification

```bash
pnpm dev:docs                                             # Fumadocs dev server on :4321
pnpm check:docs                                           # Oxfmt + Oxlint (type-aware) + typecheck via root vite.config.ts
pnpm build:docs                                           # static prerender -> docs/dist/client
pnpm preview:docs                                         # preview static build
```

- `@sink/docs` is covered by the repo-wide root `pnpm check` (`vp check`) and has no unit test suite. After edits, run `pnpm check:docs` and `pnpm build:docs` to verify type safety and prerendering.

## Constraints & gotchas

- **Bilingual dot-suffix convention**: `src/lib/i18n.ts` configures `en` (default, hidden prefix) and `zh-CN` with `parser: 'dot'`. Every English page `content/docs/.../<name>.mdx` pairs with `<name>.zh-CN.mdx`, and `meta.json` pairs with `meta.zh-CN.json`; keep both locales in sync.
- **Isomorphic static source**: `src/lib/source.ts` builds the browser page tree from frontmatter and `meta.json` because `docs.toFumadocsSource()` is empty in the browser. Route loaders preload the current MDX body through `docsClient` so static client navigation works without a server runtime.
- **Deployment & outputs**: `pnpm --filter @sink/docs deploy` publishes `docs/dist/client` directly to production (`sink-docs`)—treat as production-mutating. `docs/dist/`, `docs/.tanstack/`, and `docs/src/routeTree.gen.ts` are generated and gitignored.
