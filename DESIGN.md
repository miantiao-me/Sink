---
version: alpha
name: Sink
description: Cross-platform design system for Sink (Web, Mobile App, Browser Extension, and Documentation), aligned with Bklit UI and shadcn Base UI.
colors:
  primary: 'oklch(0.269 0 0)'
  light:
    background: 'oklch(1 0 0)'
    foreground: 'oklch(0.269 0 0)'
    card: 'oklch(1 0 0)'
    card-foreground: 'oklch(0.269 0 0)'
    popover: 'oklch(1 0 0)'
    popover-foreground: 'oklch(0.269 0 0)'
    primary: 'oklch(0.269 0 0)'
    primary-foreground: 'oklch(0.985 0 0)'
    secondary: 'oklch(0.96 0 0)'
    secondary-foreground: 'oklch(0.269 0 0)'
    muted: 'oklch(0.96 0 0)'
    muted-foreground: 'oklch(0.45 0 0)'
    accent: 'oklch(0.96 0 0)'
    accent-foreground: 'oklch(0.269 0 0)'
    info: 'oklch(0.955 0.025 255)'
    info-foreground: 'oklch(0.42 0.21 262)'
    success: 'oklch(0.955 0.03 163)'
    success-foreground: 'oklch(0.41 0.12 164)'
    warning: 'oklch(0.965 0.04 82)'
    warning-foreground: 'oklch(0.44 0.14 50)'
    destructive: 'oklch(0.955 0.03 25)'
    destructive-foreground: 'oklch(0.46 0.21 27)'
    border: 'oklch(0.92 0 0)'
    input: 'oklch(0.9 0 0)'
    ring: 'oklch(0.708 0 0)'
    sidebar: 'oklch(0.985 0 0)'
    sidebar-foreground: 'oklch(0.42 0 0)'
    sidebar-primary: 'oklch(0.269 0 0)'
    sidebar-primary-foreground: 'oklch(0.985 0 0)'
    sidebar-accent: 'oklch(0.96 0 0)'
    sidebar-accent-foreground: 'oklch(0.269 0 0)'
    sidebar-border: 'oklch(0.94 0 0)'
  dark:
    background: 'oklch(0.145 0 0)'
    foreground: 'oklch(0.97 0 0)'
    card: 'oklch(0.165 0 0)'
    card-foreground: 'oklch(0.97 0 0)'
    popover: 'oklch(0.18 0 0)'
    popover-foreground: 'oklch(0.97 0 0)'
    primary: 'oklch(0.97 0 0)'
    primary-foreground: 'oklch(0.269 0 0)'
    secondary: 'oklch(0.22 0 0)'
    secondary-foreground: 'oklch(0.97 0 0)'
    muted: 'oklch(0.22 0 0)'
    muted-foreground: 'oklch(0.7 0 0)'
    accent: 'oklch(0.22 0 0)'
    accent-foreground: 'oklch(0.97 0 0)'
    info: 'oklch(0.24 0.06 260)'
    info-foreground: 'oklch(0.78 0.14 254)'
    success: 'oklch(0.24 0.05 163)'
    success-foreground: 'oklch(0.8 0.16 163)'
    warning: 'oklch(0.25 0.06 75)'
    warning-foreground: 'oklch(0.86 0.16 84)'
    destructive: 'oklch(0.25 0.07 25)'
    destructive-foreground: 'oklch(0.78 0.17 23)'
    border: 'oklch(0.26 0 0)'
    input: 'oklch(0.28 0 0)'
    ring: 'oklch(0.556 0 0)'
    sidebar: 'oklch(0.155 0 0)'
    sidebar-foreground: 'oklch(0.74 0 0)'
    sidebar-primary: 'oklch(0.97 0 0)'
    sidebar-primary-foreground: 'oklch(0.269 0 0)'
    sidebar-accent: 'oklch(0.22 0 0)'
    sidebar-accent-foreground: 'oklch(0.97 0 0)'
    sidebar-border: 'oklch(0.24 0 0)'
  chart:
    series-1: 'oklch(0.585 0.233 277.117)'
    series-2: 'oklch(0.596 0.145 163.225)'
    series-3: 'oklch(0.459 0.156 302.679)'
    series-4: 'oklch(0.56 0.021 213.5)'
    series-5: 'oklch(0.769 0.188 70.08)'
    positive: 'oklch(0.696 0.17 162.48)'
    negative: 'oklch(0.637 0.237 25.331)'
typography:
  display-hero:
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 3rem
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 1.5rem
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.02em
  headline-md:
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 1.125rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.015em
  body-md:
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.45
  label-sm:
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.3
  mono-code:
    fontFamily: 'Geist Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.5
  mono-metric:
    fontFamily: 'Geist Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    fontSize: 1.5rem
    fontWeight: 700
    lineHeight: 1.15
    fontFeature: '"tnum" 1'
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  base: 16px
  lg: 24px
  xl: 32px
  section: 48px
  container-max: 1152px
  sidebar-width: 240px
rounded:
  none: 0px
  sm: 6px
  md: 8px
  lg: 10px
  xl: 14px
  mobile-card: 16px
  full: 9999px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
  chart-reveal:
    duration: 600ms
    delay: 0ms
    timingFunction: cubic-bezier(0.23, 1, 0.32, 1)
components:
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.light.primary-foreground}'
    typography: '{typography.body-md}'
    rounded: '{rounded.md}'
    height: 36px
    padding: 12px
  button-primary-light:
    backgroundColor: '{colors.light.primary}'
    textColor: '{colors.light.primary-foreground}'
    rounded: '{rounded.md}'
  button-primary-dark:
    backgroundColor: '{colors.dark.primary}'
    textColor: '{colors.dark.primary-foreground}'
    rounded: '{rounded.md}'
  button-secondary-light:
    backgroundColor: '{colors.light.secondary}'
    textColor: '{colors.light.secondary-foreground}'
    rounded: '{rounded.md}'
  button-secondary-dark:
    backgroundColor: '{colors.dark.secondary}'
    textColor: '{colors.dark.secondary-foreground}'
    rounded: '{rounded.md}'
  button-ghost-hover-light:
    backgroundColor: '{colors.light.accent}'
    textColor: '{colors.light.accent-foreground}'
    rounded: '{rounded.md}'
  button-ghost-hover-dark:
    backgroundColor: '{colors.dark.accent}'
    textColor: '{colors.dark.accent-foreground}'
    rounded: '{rounded.md}'
  surface-canvas-light:
    backgroundColor: '{colors.light.background}'
    textColor: '{colors.light.foreground}'
  surface-canvas-dark:
    backgroundColor: '{colors.dark.background}'
    textColor: '{colors.dark.foreground}'
  card-light:
    backgroundColor: '{colors.light.card}'
    textColor: '{colors.light.card-foreground}'
    rounded: '{rounded.xl}'
    padding: 16px
  card-dark:
    backgroundColor: '{colors.dark.card}'
    textColor: '{colors.dark.card-foreground}'
    rounded: '{rounded.xl}'
    padding: 16px
  card-muted-light:
    backgroundColor: '{colors.light.muted}'
    textColor: '{colors.light.muted-foreground}'
    rounded: '{rounded.lg}'
  card-muted-dark:
    backgroundColor: '{colors.dark.muted}'
    textColor: '{colors.dark.muted-foreground}'
    rounded: '{rounded.lg}'
  popover-light:
    backgroundColor: '{colors.light.popover}'
    textColor: '{colors.light.popover-foreground}'
    rounded: '{rounded.lg}'
  popover-dark:
    backgroundColor: '{colors.dark.popover}'
    textColor: '{colors.dark.popover-foreground}'
    rounded: '{rounded.lg}'
  input-light:
    backgroundColor: '{colors.light.background}'
    textColor: '{colors.light.foreground}'
    rounded: '{rounded.md}'
    height: 36px
  input-border-light:
    backgroundColor: '{colors.light.input}'
  input-border-dark:
    backgroundColor: '{colors.dark.input}'
  focus-ring-light:
    backgroundColor: '{colors.light.ring}'
  focus-ring-dark:
    backgroundColor: '{colors.dark.ring}'
  divider-light:
    backgroundColor: '{colors.light.border}'
  divider-dark:
    backgroundColor: '{colors.dark.border}'
  badge-info-light:
    backgroundColor: '{colors.light.info}'
    textColor: '{colors.light.info-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-info-dark:
    backgroundColor: '{colors.dark.info}'
    textColor: '{colors.dark.info-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-success-light:
    backgroundColor: '{colors.light.success}'
    textColor: '{colors.light.success-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-success-dark:
    backgroundColor: '{colors.dark.success}'
    textColor: '{colors.dark.success-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-warning-light:
    backgroundColor: '{colors.light.warning}'
    textColor: '{colors.light.warning-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-warning-dark:
    backgroundColor: '{colors.dark.warning}'
    textColor: '{colors.dark.warning-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-destructive-light:
    backgroundColor: '{colors.light.destructive}'
    textColor: '{colors.light.destructive-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  badge-destructive-dark:
    backgroundColor: '{colors.dark.destructive}'
    textColor: '{colors.dark.destructive-foreground}'
    typography: '{typography.label-sm}'
    rounded: '{rounded.full}'
  sidebar-light:
    backgroundColor: '{colors.light.sidebar}'
    textColor: '{colors.light.sidebar-foreground}'
    width: 240px
  sidebar-dark:
    backgroundColor: '{colors.dark.sidebar}'
    textColor: '{colors.dark.sidebar-foreground}'
    width: 240px
  sidebar-item-active-light:
    backgroundColor: '{colors.light.sidebar-accent}'
    textColor: '{colors.light.sidebar-accent-foreground}'
    rounded: '{rounded.md}'
  sidebar-item-active-dark:
    backgroundColor: '{colors.dark.sidebar-accent}'
    textColor: '{colors.dark.sidebar-accent-foreground}'
    rounded: '{rounded.md}'
  sidebar-primary-light:
    backgroundColor: '{colors.light.sidebar-primary}'
    textColor: '{colors.light.sidebar-primary-foreground}'
    rounded: '{rounded.md}'
  sidebar-primary-dark:
    backgroundColor: '{colors.dark.sidebar-primary}'
    textColor: '{colors.dark.sidebar-primary-foreground}'
    rounded: '{rounded.md}'
  sidebar-border-light:
    backgroundColor: '{colors.light.sidebar-border}'
  sidebar-border-dark:
    backgroundColor: '{colors.dark.sidebar-border}'
  chart-series-1:
    backgroundColor: '{colors.chart.series-1}'
  chart-series-2:
    backgroundColor: '{colors.chart.series-2}'
  chart-series-3:
    backgroundColor: '{colors.chart.series-3}'
  chart-series-4:
    backgroundColor: '{colors.chart.series-4}'
  chart-series-5:
    backgroundColor: '{colors.chart.series-5}'
  chart-trend-positive:
    backgroundColor: '{colors.chart.positive}'
  chart-trend-negative:
    backgroundColor: '{colors.chart.negative}'
---

## Overview

Sink is a fast, privacy-minded, self-hosted URL shortener with built-in analytics running across four surfaces: **Web** (`src/`), **Mobile App** (`app/`), **Browser Extension** (`extension/`), and **Documentation** (`docs/`).

The visual identity follows **Bklit UI** (`https://bklit.com`) and **shadcn Base UI**: calm, neutral monochrome architecture with hairline borders, precision typography, restrained micro-interactions, and expressive data visualizations where color is reserved strictly for metrics and semantic status.

This document is the cross-platform design contract for humans and coding agents. Authoritative CSS and theme implementations live in `@src/styles/globals.css`, `@app/src/lib/theme/tokens.ts`, `@extension/src/assets/app.css`, `@docs/src/styles/app.css`, and `@shared/config/chart-palettes.ts`.

### Brand Mark

The Sink brand mark (`@src/components/SinkLogo.tsx`, generated from `@scripts/build-icons.mjs`) is a point-symmetric, faceted lightning bolt rendered with Bklit-inspired sculptural light and shadow:

- **App & Extension Badges**: Obsidian vertical gradient (`#1B1B20` to `#060608`) with a subtle overhead diffuse glow and low-opacity indigo aura, holding the two-facet silver-white bolt with a luminous central prism bridge.
- **Platform Icon Compliance**:
  - **iOS (`1024x1024`) & Apple Touch Icon (`180x180`)**: Full-bleed opaque squares with zero alpha channel and no pre-clipped corners.
  - **Android Adaptive Icon**: Separate `foregroundImage` (bolt constrained within the 66dp circular safe zone), `backgroundImage`, and single-color `monochromeImage` for Material You themed icons.
  - **Browser Extension (`16/32/48/96/128`) & Web SVG Favicon**: Squircle obsidian badge with subtle specular rim stroke so it stays crisp on both light and dark browser toolbars; 16px and 32px sizes slightly enlarge the bolt for optical clarity.

## Colors

Sink uses an achromatic neutral surface foundation in both light and dark modes so links, slugs, and analytics charts hold primary attention.

- **Light Mode**: Pure white content surfaces (`background`, `card`, `popover`), soft `neutral-50` chrome (`sidebar`), `neutral-800` charcoal ink (`foreground`), and translucent hairline borders (`8%` black on content, `6%` on sidebar).
- **Dark Mode**: Deep neutral charcoal (`oklch(0.145 0 0)` on Web/Extension/Docs; pure OLED `#000000` canvas with `#0F0F10` cards on Mobile App) paired with `6%` white hairline borders and subtle surface stepping (`background` -> `sidebar` -> `card` -> `popover`).
- **Semantic Status**: `info`, `success`, `warning`, and `destructive` pair soft tinted backgrounds with WCAG AA compliant foreground tones.
- **Data Visualization Palettes** (`@shared/config/chart-palettes.ts`):
  - **Sink Default (`primary`)**: **Indigo** (`--chart-1`, Visits) and **Emerald** (`--chart-2`, Visitors), followed by Purple (`--chart-3`), Mist (`--chart-4`), and Amber (`--chart-5`). The visitor series uses Emerald 600 in light mode and Emerald 400 in dark mode to meet 3:1 contrast against the chart card.
  - **Optional Bklit Palettes**: `Ocean`, `Sunset`, `Grove`, `Vivid`, and `Monochrome` stay synchronized between Web, Mobile App, and Extension.
  - **Sequential Scale**: `--chart-scale-01` through `--chart-scale-05` derive dynamically from `--chart-1` in OKLab space for heatmaps, choropleth maps, and the 3D globe.

## Typography

Sink uses a lightweight system-first font stack with **zero bundled webfonts** to keep Workers assets and the browser extension fast and small:

- **Interface & Headings**: `'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` — uses locally installed Inter when present and falls back cleanly to SF Pro / Segoe UI / Roboto.
- **Technical & Numeric Data**: `'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` — used for short slugs, URLs, timestamps, HTTP status codes, and API snippets.
- **Tabular Numerals**: Always apply `tabular-nums` (`font-variant-numeric: tabular-nums`) on counters, KPI totals, percentages, table cells, and chart readouts so values never jitter during updates or hover scrubbing.

## Layout

- **Spacing Scale**: Strict 4px / 8px progression (`xs: 4px`, `sm: 8px`, `md: 12px`, `base: 16px`, `lg: 24px`, `xl: 32px`, `section: 48px`).
- **Web Marketing Home (`/`)**: Architectural Bklit layout on a `bg-sidebar` canvas bounded by vertical container rails (`1px` `bg-border/64`), horizontal full-bleed dividers with corner rivets, and `gap-px` hairline grids for stats, features, and testimonials.
- **Web Dashboard (`/dashboard/**`)**: Compact high-density card grids inside `SidebarInset` with portal-mounted header actions. Responsive chart containers adapt aspect ratio (`aspect-16/10` on narrow screens, `aspect-4/1` on desktop) so plots never collapse on phones.
- **Mobile App (`app/`)**: Native tab shell (`Links`, `Analytics`, `Settings`) with adaptive layout (`REGULAR_WIDTH_MIN = 660pt` split-view master-detail and foldable hinge awareness). Minimum touch target `44pt` (`hitSlop` applied on compact controls).
- **Browser Extension (`extension/`)**: Constrained viewports (`396px` Popup, `>=320px` Side Panel, `672px` Options) using compact control density without triggering mobile `16px` input sizing.
- **Documentation (`docs/`)**: Fumadocs `notebook` layout (sticky top bar + left navigation tree + right table of contents) bridging Sink's exact semantic tokens via `fumadocs-ui/css/shadcn.css`.

## Elevation & Depth

Hierarchy is communicated through **tonal surface stepping and hairline borders**, not heavy drop shadows:

- Resting containers rely on `1px` translucent borders (`--border`) or subtle rings (`ring-1 ring-foreground/10`).
- Floating surfaces (`Dialog`, `Popover`, `DropdownMenu`, chart tooltips, mobile `BottomSheet`) elevate onto the `popover` surface role with minimal `shadow-xs` or native iOS Liquid Glass (with automatic fallback when Reduce Transparency is enabled).

## Shapes

- **Web, Extension, and Docs**: Base radius `10px` (`0.625rem`), stepping smoothly across `sm` (`6px`), `md` (`8px`), `lg` (`10px`), `xl` (`14px`), and `full` (`9999px`). Chart bar caps match the host radius (`lineCap={4}`).
- **Mobile App**: Continuous superellipse corners (`borderCurve: 'continuous'`) with `16px–20px` cards, `12px` controls, `10px` chips, and `9999px` pills to feel native on iOS and Android while staying disciplined and tool-focused.

## Motion & Micro-interaction

Motion exists strictly to clarify state transitions and spatial continuity — never for ambient decoration:

- **Interactive Feedback (`state-change`: `150ms ease-out`)**: Hover transitions, button icon morphs (e.g., copy confirmation), legend hover dimming (`opacity: 0.5` on siblings).
- **Surface Transitions (`surface-enter`: `220ms`, `surface-exit`: `150ms`)**: Dialogs, popovers, sheets, and accordion disclosures decelerate on entry and accelerate on exit.
- **Data Visualizations (`chart-reveal`: `<= 600ms`)**: Smooth clip reveals, `NumberFlow` counter transitions, and native Bklit `status="loading"` hand-offs from skeleton to real data without layout jump.
- **Reduced Motion**: All four platforms must respect `prefers-reduced-motion` / `useReducedMotion()`, collapsing transitions and disabling pulse animations.

## Voice & Content Strategy

- **Tone of Voice**: Direct, concise, calm, and utility-first. Avoid marketing hype, exclamation marks in UI chrome, and conversational filler.
- **User-Centric Copy**: Describe what the user can do, never internal implementation details or engineering jargon.
- **Capitalization**: Sentence case for UI labels, form descriptions, error messages, and empty states; concise title case only for top-level navigation and page titles where established.
- **Terminology**: Use consistent domain nouns across all clients — **Link** (not "URL entry"), **Slug** (not "code" or "alias"), **Visits** (total clicks), **Visitors** (unique visitors), **Instance** (a self-hosted Sink server).
- **Action Labels**: Specific verb + noun phrases (`Create link`, `Copy short link`, `Delete link`) instead of ambiguous `OK` or `Submit`.
- **Empty & Error States**: Explain what is missing or what failed and provide a single direct recovery or creation action.

## Components

- **Web & Extension Primitives** -> `@src/components/ui/button.tsx`, `@src/components/ui/card.tsx`, `@src/components/ui/input.tsx`, `@src/components/ui/tabs.tsx` — shadcn (`base-vega`) on `@base-ui/react`. Never hand-edit `src/components/ui/**`; build app-owned wrappers outside it when a surface (such as the narrow extension popup) needs a recurring density adjustment.
- **Brand Emblem** -> `@src/components/SinkLogo.tsx` — crisp vector `badge` and `mark` variants; use instead of raster PNGs in web headers, sidebars, login cards, and docs navigation.
- **Bklit Data Visualizations** -> `@src/components/charts/area-chart.tsx`, `@src/components/charts/bar-chart.tsx`, `@src/components/charts/heatmap/heatmap-chart.tsx`, `@src/components/charts/choropleth/choropleth-chart.tsx`, `@src/components/charts/globe/globe-chart.tsx`, `@src/components/charts/legend/legend.tsx` (and Skia native charts in `@app/src/components/charts/index.ts`).
  - **Approved Bklit Components**: `AreaChart`, `BarChart`, `HeatmapChart`, `ChoroplethChart`, `GlobeChart`, `RingChart`, `Sparkline`, `ChartStatFlow`, `ChartBrush`, `Segment`, `Legend`, `YAxis`, `ChartCrosshair`, `ShimmeringText`, and `LiveLineChart` (App).
  - **Intentionally Excluded**: `CandlestickChart`, `BoxPlotChart`, `WaterfallChart`, `RadarChart`, `GanttChart`, `SankeyChart`, `SunburstChart`, `ParticleLine`, `ShaderReveal`, and 3D `BarDepth` (out of domain or visually noisy in dense dashboards).
- **Interactive Overlays**: Use `DropdownMenu` for action lists, `Popover` for anchored pickers/QR codes/filters, `AlertDialog` for destructive confirmations, `ResponsiveModal` (Web) / `BottomSheet` (App) for adaptive task flows, and `SidebarMenu`/`SidebarMenuItem`/`SidebarMenuButton` for dashboard navigation.

## Do's and Don'ts

- **Do** reuse semantic color tokens and verify WCAG AA (`>= 4.5:1`) contrast across both light and dark themes.
- **Do** follow Bklit Taste Rules: at most one decorative layer per chart (`Grid horizontal` or subtle gradient, never stacked textures), match bar corners (`lineCap={4}`) to `--radius`, use `status="loading"` instead of ad-hoc skeleton divs, and use `Sparkline` for dense KPI/table micro-trends.
- **Do** keep all numeric readouts in `tabular-nums` and use explicit `lucide-react` / `@icons-pack/react-simple-icons` imports.
- **Don't** invent undocumented color tokens, hardcode hex colors inside charts, introduce Radix UI primitives alongside Base UI, or hand-edit vendored files in `src/components/ui/**`, `src/components/charts/**`, or `app/src/components/charts/**`.
- **Don't** override primitive chrome (`radius`, `border`, `shadow`, `padding`, `height`) ad-hoc inside feature components; extract reusable app-owned wrappers instead.
- **Don't** add decorative UI elements, duplicate status indicators, or non-essential chart chrome without a clear user need.
