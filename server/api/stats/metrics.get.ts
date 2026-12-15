export default eventHandler(async (event) => {
  const query = await getValidatedQuery(event, MetricsQuerySchema.parse)
  return useWAE(event, await buildMetricsQuery(query, event))
})
