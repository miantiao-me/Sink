import { apiFetch } from '../../src/lib/api'
import { deleteLinks } from '../../src/lib/delete-links'

vi.mock('../../src/lib/api', () => ({ apiFetch: vi.fn() }))

it('counts each attempt and reports only links that were actually deleted', async () => {
  const progress = vi.fn()
  vi.mocked(apiFetch)
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('denied'))
    .mockResolvedValueOnce(undefined)
  const deleted = await deleteLinks(['a', 'b', 'c'], false, progress)
  expect(deleted).toEqual(['a', 'c'])
  expect(progress.mock.calls).toEqual([[1], [2], [3]])
  expect(apiFetch).toHaveBeenLastCalledWith('/api/link/delete', {
    method: 'POST',
    body: { slug: 'c', deleteAssets: false },
  })
})
