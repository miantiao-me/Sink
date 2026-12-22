---
version: alpha
name: Sink
description: Semantic design tokens and component guidance for the Sink interface, aligned with Bklit UI and shadcn Base UI.
colors:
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
  muted-foreground: 'oklch(0.5 0 0)'
  accent: 'oklch(0.96 0 0)'
  accent-foreground: 'oklch(0.269 0 0)'
  info: 'oklch(0.623 0.214 259.815)'
  info-foreground: 'oklch(0.488 0.243 264.376)'
  success: 'oklch(0.696 0.17 162.48)'
  success-foreground: 'oklch(0.508 0.118 165.612)'
  warning: 'oklch(0.769 0.188 70.08)'
  warning-foreground: 'oklch(0.555 0.163 48.998)'
  destructive: 'oklch(0.637 0.237 25.331)'
  destructive-foreground: 'oklch(0.505 0.213 27.518)'
  border: 'oklch(0.92 0 0)'
  input: 'oklch(0.9 0 0)'
  ring: 'oklch(0.708 0 0)'
  chart-1: 'oklch(0.585 0.233 277.117)'
  chart-2: 'oklch(0.696 0.17 162.48)'
  chart-3: 'oklch(0.459 0.156 302.679)'
  chart-4: 'oklch(0.56 0.021 213.5)'
  chart-5: 'oklch(0.769 0.188 70.08)'
  sidebar: 'oklch(0.985 0 0)'
  sidebar-foreground: 'oklch(0.42 0 0)'
  sidebar-primary: 'oklch(0.269 0 0)'
  sidebar-primary-foreground: 'oklch(0.985 0 0)'
  sidebar-accent: 'oklch(0.96 0 0)'
  sidebar-accent-foreground: 'oklch(0.269 0 0)'
  sidebar-border: 'oklch(0.94 0 0)'
  sidebar-ring: 'oklch(0.708 0 0)'
  dark-background: 'oklch(0.145 0 0)'
  dark-foreground: 'oklch(0.97 0 0)'
  dark-card: 'oklch(0.165 0 0)'
  dark-card-foreground: 'oklch(0.97 0 0)'
  dark-popover: 'oklch(0.18 0 0)'
  dark-popover-foreground: 'oklch(0.97 0 0)'
  dark-primary: 'oklch(0.97 0 0)'
  dark-primary-foreground: 'oklch(0.269 0 0)'
  dark-secondary: 'oklch(0.22 0 0)'
  dark-secondary-foreground: 'oklch(0.97 0 0)'
  dark-muted: 'oklch(0.22 0 0)'
  dark-muted-foreground: 'oklch(0.6 0 0)'
  dark-accent: 'oklch(0.22 0 0)'
  dark-accent-foreground: 'oklch(0.97 0 0)'
  dark-info: 'oklch(0.623 0.214 259.815)'
  dark-info-foreground: 'oklch(0.707 0.165 254.624)'
  dark-success: 'oklch(0.696 0.17 162.48)'
  dark-success-foreground: 'oklch(0.765 0.177 163.223)'
  dark-warning: 'oklch(0.769 0.188 70.08)'
  dark-warning-foreground: 'oklch(0.828 0.189 84.429)'
  dark-destructive: 'oklch(0.67 0.21 25)'
  dark-destructive-foreground: 'oklch(0.704 0.191 22.216)'
  dark-border: 'oklch(1 0 0 / 6%)'
  dark-input: 'oklch(1 0 0 / 8%)'
  dark-ring: 'oklch(0.556 0 0)'
  dark-chart-1: 'oklch(0.585 0.233 277.117)'
  dark-chart-2: 'oklch(0.765 0.177 163.223)'
  dark-chart-3: 'oklch(0.459 0.156 302.679)'
  dark-chart-4: 'oklch(0.56 0.021 213.5)'
  dark-chart-5: 'oklch(0.828 0.189 84.429)'
  dark-sidebar: 'oklch(0.155 0 0)'
  dark-sidebar-foreground: 'oklch(0.72 0 0)'
  dark-sidebar-primary: 'oklch(0.97 0 0)'
  dark-sidebar-primary-foreground: 'oklch(0.269 0 0)'
  dark-sidebar-accent: 'oklch(0.22 0 0)'
  dark-sidebar-accent-foreground: 'oklch(0.97 0 0)'
  dark-sidebar-border: 'oklch(1 0 0 / 5%)'
  dark-sidebar-ring: 'oklch(0.708 0 0)'
typography:
  sans:
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
  heading:
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
  mono:
    fontFamily: 'Geist Mono, ui-monospace, monospace'
rounded:
  base: 0.625rem
  lg: 0.625rem
components:
  button-default:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.primary-foreground}'
  button-secondary:
    backgroundColor: '{colors.secondary}'
    textColor: '{colors.secondary-foreground}'
  card:
    backgroundColor: '{colors.card}'
    textColor: '{colors.card-foreground}'
  popover:
    backgroundColor: '{colors.popover}'
    textColor: '{colors.popover-foreground}'
  sidebar:
    backgroundColor: '{colors.sidebar}'
    textColor: '{colors.sidebar-foreground}'
---

## Overview

This file is a derived summary for design-aware agents. If it conflicts with `src/styles/globals.css`, `src/components/ui/**`, or `src/components/charts/**`, the CSS and component implementations are authoritative.

## Colors

Sink follows the Bklit UI neutral surface system with light and dark modes. Neutral translucent borders (`--border`, `--input`) separate elevated panels without heavy chrome. Data visualizations consume `--chart-1` through `--chart-5`, semantic trend roles (`--chart-positive`, `--chart-negative`), and the palette-derived sequential scale (`--chart-scale-01` through `--chart-scale-05`) used by heatmaps, choropleths, and the globe chart.

## Typography

Use Inter for interface text and Geist Mono for slugs, hashes, timestamps, and technical labels. Apply `tabular-nums` on counters, tables, and chart readouts so values do not jitter while updating.

## Layout

Dashboard screens use compact, high-density card grids inside `SidebarInset`. Compose layout spacing locally; sidebar dimensions and responsive collapse behavior belong to the `Sidebar` primitive.

## Elevation & Depth

Surfaces rely on hairline borders, subtle tint shifts, and semantic roles (`background`, `card`, `popover`). Floating panels (`Dialog`, `Popover`, `DropdownMenu`, chart tooltips) use the `popover` role.

## Shapes

The base radius is `0.625rem`, with derived CSS steps `sm` (`-4px`), `md` (`-2px`), `lg` (`base`), and `xl` (`+4px`).

## Components

- UI primitives in `src/components/ui/**` are generated by shadcn (`base-vega`) on top of `@base-ui/react`. Do not hand-edit generated files in `src/components/ui/**`.
- Chart primitives in `src/components/charts/**` are installed from the `@bklit` registry (`AreaChart`, `BarChart`, `HeatmapChart`, `ChoroplethChart`, `GlobeChart`, `Legend`).
- Use `DropdownMenu` for compact contextual action lists, `Popover` for anchored pickers and filters, `AlertDialog` for destructive confirmations, and `ResponsiveModal` for task forms.
- Compose dashboard navigation with `SidebarMenu`, `SidebarMenuItem`, and `SidebarMenuButton`.

## Do's and Don'ts

**Do** reuse semantic color tokens, pair backgrounds with matching foregrounds in both themes, keep numeric readouts in `tabular-nums`, and rely on Base UI and Bklit chart primitives.

**Don't** invent undocumented tokens, introduce Radix UI primitives alongside Base UI, or hand-edit `src/components/ui/**`.
