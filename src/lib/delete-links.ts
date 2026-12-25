import { apiFetch } from './api'

export async function deleteLinks(
  slugs: readonly string[],
  deleteAssets: boolean,
  onProgress: (completed: number) => void,
): Promise<string[]> {
  const deleted: string[] = []
  for (const [index, slug] of slugs.entries()) {
    try {
      await apiFetch('/api/link/delete', { method: 'POST', body: { slug, deleteAssets } })
      deleted.push(slug)
    } catch {
      // Keep failed links selected for retry and finish the remaining requests.
    }
    onProgress(index + 1)
  }
  return deleted
}
