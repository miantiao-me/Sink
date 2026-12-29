function positiveInteger(value: number) {
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1
}

export function resolveImportBatchSize(limit: number, requestLimit: number, override?: number) {
  const size = override ?? Math.floor(Math.min(limit, 100) / 2)
  return Math.min(positiveInteger(size), positiveInteger(requestLimit), 100)
}
