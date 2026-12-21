/**
 * Shared chart color palettes across Web, Mobile App, and Browser Extension.
 *
 * The default `primary` palette pairs Indigo (`chart-1`) with Emerald
 * (`chart-2`). Emerald 600 gives the visitor series at least 3:1 contrast
 * on white cards. The remaining five presets match Bklit UI's official palettes.
 */

export const CHART_PALETTE_IDS = [
  'primary',
  'ocean',
  'sunset',
  'grove',
  'vivid',
  'monochrome',
] as const

export type ChartPaletteId = (typeof CHART_PALETTE_IDS)[number]

export interface ChartPaletteColors {
  chart1: string
  chart2: string
  chart3: string
  chart4: string
  chart5: string
  positive: string
  negative: string
}

export interface ChartPaletteDefinition {
  id: ChartPaletteId
  name: string
  light: ChartPaletteColors
  dark: ChartPaletteColors
}

const TREND_LIGHT = {
  positive: 'oklch(0.696 0.17 162.48)', // emerald-500
  negative: 'oklch(0.637 0.237 25.331)', // red-500
} as const

const TREND_DARK = {
  positive: 'oklch(0.765 0.177 163.223)', // emerald-400
  negative: 'oklch(0.704 0.191 22.216)', // red-400
} as const

export const CHART_PALETTES: readonly ChartPaletteDefinition[] = [
  {
    id: 'primary',
    name: 'Sink Default',
    light: {
      chart1: 'oklch(0.585 0.233 277.117)', // indigo-500
      chart2: 'oklch(0.596 0.145 163.225)', // emerald-600
      chart3: 'oklch(0.459 0.156 302.679)', // purple
      chart4: 'oklch(0.56 0.021 213.5)', // mist-500
      chart5: 'oklch(0.769 0.188 70.08)', // amber-500
      ...TREND_LIGHT,
    },
    dark: {
      chart1: 'oklch(0.585 0.233 277.117)', // indigo-500
      chart2: 'oklch(0.765 0.177 163.223)', // emerald-400
      chart3: 'oklch(0.459 0.156 302.679)', // purple
      chart4: 'oklch(0.56 0.021 213.5)', // mist-500
      chart5: 'oklch(0.828 0.189 84.429)', // amber-400
      ...TREND_DARK,
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    light: {
      chart1: 'oklch(0.546 0.245 262.881)', // blue-600
      chart2: 'oklch(0.715 0.143 215.221)', // cyan-500
      chart3: 'oklch(0.777 0.152 181.912)', // teal-400
      chart4: 'oklch(0.673 0.182 276.935)', // indigo-400
      chart5: 'oklch(0.828 0.111 230.318)', // sky-300
      ...TREND_LIGHT,
    },
    dark: {
      chart1: 'oklch(0.623 0.214 259.815)', // blue-500
      chart2: 'oklch(0.789 0.154 211.53)', // cyan-400
      chart3: 'oklch(0.855 0.138 181.071)', // teal-300
      chart4: 'oklch(0.785 0.115 274.713)', // indigo-300
      chart5: 'oklch(0.901 0.058 230.902)', // sky-200
      ...TREND_DARK,
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    light: {
      chart1: 'oklch(0.705 0.213 47.604)', // orange-500
      chart2: 'oklch(0.645 0.246 16.439)', // rose-500
      chart3: 'oklch(0.828 0.189 84.429)', // amber-400
      chart4: 'oklch(0.627 0.265 303.9)', // purple-500
      chart5: 'oklch(0.823 0.12 346.018)', // pink-300
      ...TREND_LIGHT,
    },
    dark: {
      chart1: 'oklch(0.75 0.183 55.934)', // orange-400
      chart2: 'oklch(0.712 0.194 13.428)', // rose-400
      chart3: 'oklch(0.879 0.169 91.605)', // amber-300
      chart4: 'oklch(0.714 0.203 305.504)', // purple-400
      chart5: 'oklch(0.899 0.061 343.231)', // pink-200
      ...TREND_DARK,
    },
  },
  {
    id: 'grove',
    name: 'Grove',
    light: {
      chart1: 'oklch(0.596 0.145 163.225)', // emerald-600
      chart2: 'oklch(0.768 0.233 130.85)', // lime-500
      chart3: 'oklch(0.511 0.096 186.391)', // teal-700
      chart4: 'oklch(0.769 0.188 70.08)', // amber-500
      chart5: 'oklch(0.709 0.01 56.259)', // stone-400
      ...TREND_LIGHT,
    },
    dark: {
      chart1: 'oklch(0.765 0.177 163.223)', // emerald-400
      chart2: 'oklch(0.841 0.238 128.85)', // lime-400
      chart3: 'oklch(0.6 0.118 184.704)', // teal-600
      chart4: 'oklch(0.828 0.189 84.429)', // amber-400
      chart5: 'oklch(0.709 0.01 56.259)', // stone-400
      ...TREND_DARK,
    },
  },
  {
    id: 'vivid',
    name: 'Vivid',
    light: {
      chart1: 'oklch(0.606 0.25 292.717)', // violet-500
      chart2: 'oklch(0.656 0.241 354.308)', // pink-500
      chart3: 'oklch(0.715 0.143 215.221)', // cyan-500
      chart4: 'oklch(0.768 0.233 130.85)', // lime-500
      chart5: 'oklch(0.705 0.213 47.604)', // orange-500
      ...TREND_LIGHT,
    },
    dark: {
      chart1: 'oklch(0.702 0.183 293.541)', // violet-400
      chart2: 'oklch(0.718 0.202 349.761)', // pink-400
      chart3: 'oklch(0.865 0.127 207.078)', // cyan-300
      chart4: 'oklch(0.897 0.196 126.665)', // lime-300
      chart5: 'oklch(0.75 0.183 55.934)', // orange-400
      ...TREND_DARK,
    },
  },
  {
    id: 'monochrome',
    name: 'Monochrome',
    light: {
      chart1: 'oklch(0.268 0.007 34.298)', // stone-800
      chart2: 'oklch(0.444 0.011 73.639)', // stone-600
      chart3: 'oklch(0.709 0.01 56.259)', // stone-400
      chart4: 'oklch(0.869 0.005 56.366)', // stone-300
      chart5: 'oklch(0.923 0.003 48.717)', // stone-200
      ...TREND_LIGHT,
    },
    dark: {
      chart1: 'oklch(0.967 0.001 286.375)', // zinc-100
      chart2: 'oklch(0.871 0.006 286.286)', // zinc-300
      chart3: 'oklch(0.705 0.015 286.067)', // zinc-400
      chart4: 'oklch(0.552 0.016 285.938)', // zinc-500
      chart5: 'oklch(0.442 0.017 285.786)', // zinc-600
      ...TREND_DARK,
    },
  },
] as const

export const DEFAULT_CHART_PALETTE_ID: ChartPaletteId = 'primary'

export function isChartPaletteId(value: string): value is ChartPaletteId {
  return (CHART_PALETTE_IDS as readonly string[]).includes(value)
}

export function getChartPalette(id: string): ChartPaletteDefinition {
  return CHART_PALETTES.find((item) => item.id === id) ?? CHART_PALETTES[0]!
}
