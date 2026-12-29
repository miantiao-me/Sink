import { invert, mapValues } from 'es-toolkit/object'

import { trafficTypes } from './traffic'

// Analytics Engine stores fields by position. Keep existing positions stable and append new ones.
export const blobsMap = {
  blob1: 'slug',
  blob2: 'url',
  blob3: 'ua',
  blob4: 'ip',
  blob5: 'referer',
  blob6: 'country',
  blob7: 'region',
  blob8: 'city',
  blob9: 'timezone',
  blob10: 'language',
  blob11: 'os',
  blob12: 'browser',
  blob13: 'browserType',
  blob14: 'device',
  blob15: 'deviceType',
  blob16: 'COLO',
  blob17: 'domain',
  blob18: 'utm_source',
  blob19: 'utm_campaign',
} as const

const doublesMap = {
  double1: 'latitude',
  double2: 'longitude',
} as const

export const blobFields = Object.values(blobsMap)
export const doubleFields = Object.values(doublesMap)

const blobColumns = invert(blobsMap)
const doubleColumns = invert(doublesMap)
export const logsMap = { ...blobColumns, ...doubleColumns }

export type AccessLogFields = { trafficCode?: number } & Partial<
  Record<keyof typeof blobColumns, string> & Record<keyof typeof doubleColumns, number>
>

export interface AnalyticsRow {
  index1: string
  timestamp: string
  [column: `blob${number}`]: string
  [column: `double${number}`]: number
}

export function readAccessLog(row: AnalyticsRow) {
  return {
    trafficType: trafficTypes[row.double3] ?? 'regular',
    ...mapValues(blobColumns, (column) => row[column] ?? ''),
    ...mapValues(doubleColumns, (column) => Number(row[column] ?? 0)),
  }
}
