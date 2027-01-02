export function resolveDeployBindings(
  rawEnv: Record<string, string | undefined>,
  isPreview: boolean,
) {
  const workerName = readOptional(rawEnv, 'DEPLOY_WORKER_NAME') ?? 'sink'
  const d1Id = readOptional(rawEnv, 'DEPLOY_D1_DATABASE_ID') ?? LOCAL_DEFAULT_D1_ID
  const d1Name = readOptional(rawEnv, 'DEPLOY_D1_DATABASE_NAME') ?? 'sink-db'
  const kvProdId = readOptional(rawEnv, 'DEPLOY_KV_NAMESPACE_ID') ?? LOCAL_DEFAULT_KV_ID
  const kvId = isPreview
    ? (readOptional(rawEnv, 'DEPLOY_KV_PREVIEW_NAMESPACE_ID') ?? kvProdId)
    : kvProdId
  const analyticsDataset = readOptional(rawEnv, 'DEPLOY_ANALYTICS_DATASET') ?? 'sink'
  const r2ProdBucket = readOptional(rawEnv, 'DEPLOY_R2_BUCKET_NAME')
  const r2Bucket = r2ProdBucket
    ? isPreview
      ? (readOptional(rawEnv, 'DEPLOY_R2_PREVIEW_BUCKET_NAME') ?? r2ProdBucket)
      : r2ProdBucket
    : undefined

  return {
    workerName,
    d1Id,
    d1Name,
    kvId,
    analyticsDataset,
    r2Bucket,
  }
}
