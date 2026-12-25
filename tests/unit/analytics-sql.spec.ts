import { sql } from 'kysely'
import type { H3Event } from 'nitro/h3'

import { buildAnalyticsFilter } from '../../server/services/analytics/filters'
import { compileAnalyticsQuery, createAnalyticsQuery } from '../../server/services/analytics/sql'
import type { FilterQuery } from '../../shared/schemas/query'

async function filteredQuery(query: FilterQuery) {
  const event = { context: { authMethod: 'site-token' } } as H3Event
  return createAnalyticsQuery('sink')
    .selectAll()
    .where(await buildAnalyticsFilter(query, event))
}

describe('analytics SQL compiler', () => {
  it.each(['sink', 'sink-site-a'])(
    'qualifies the dataset %s and keeps the limit literal',
    (dataset) => {
      const query = createAnalyticsQuery(dataset)
        .selectAll()
        .where('index1', '=', '0')
        .orderBy('timestamp', 'desc')
        .limit(sql.lit(10))

      expect(compileAnalyticsQuery(query)).toEqual({
        query: `select * from events.analyticsEngine."${dataset}" where index1 = $1 order by timestamp desc limit 10`,
        params: ['0'],
      })
    },
  )

  it('keeps filter values out of the SQL text', async () => {
    const payload = String.raw`it's \'; DROP TABLE sink; --`
    const query = await filteredQuery({ slug: payload })
    expect(compileAnalyticsQuery(query)).toEqual({
      query: expect.stringContaining('blob1 in ($1)'),
      params: [payload],
    })
  })

  it('rejects oversized SQL without truncating the filters', async () => {
    const query = await filteredQuery({ slug: Array.from({ length: 2000 }, (_, i) => i).join(',') })
    expect(() => compileAnalyticsQuery(query)).toThrow(
      expect.objectContaining({
        statusCode: 400,
        statusMessage: expect.stringContaining('Analytics query too long'),
      }),
    )
  })

  it.each(['sink.events', '"sink"', 'sink as analytics', 'sink;drop', '`sink`', '0sink'])(
    'rejects invalid dataset identifier %s',
    (dataset) => {
      expect(() => createAnalyticsQuery(dataset)).toThrow('Invalid Analytics dataset')
    },
  )

  it('rejects invalid column identifiers while compiling', () => {
    const query = createAnalyticsQuery('sink').select(sql.ref('invalid-column').as('name'))

    expect(() => compileAnalyticsQuery(query)).toThrow(
      'Invalid Analytics identifier: invalid-column',
    )
  })

  it('rejects invalid result aliases while compiling', () => {
    const query = createAnalyticsQuery('sink').select(sql.ref('blob1').as('invalid-alias'))

    expect(() => compileAnalyticsQuery(query)).toThrow(
      'Invalid Analytics identifier: invalid-alias',
    )
  })

  it('compiles valid bare column identifiers', () => {
    const query = createAnalyticsQuery('sink').select(sql.ref('blob1').as('dynamic_column'))

    expect(compileAnalyticsQuery(query).query).toBe(
      'select blob1 as dynamic_column from events.analyticsEngine."sink"',
    )
  })
})

describe('analytics filters', () => {
  it('combines ordinary, time, and IN-list filters', async () => {
    const query = await filteredQuery({
      id: 'first,second',
      slug: 'alpha,beta',
      domain: 'go.example.com,s.example.com',
      country: 'US',
      startAt: 100.9,
      endAt: 200.9,
    })
    const compiled = compileAnalyticsQuery(query)

    expect(compiled.query).toContain(
      'index1 in ($1, $2) and blob1 in ($3, $4) and blob6 in ($5) and blob17 in ($6, $7) and timestamp >= $8 and timestamp <= $9',
    )
    expect(compiled.params).toEqual([
      'first',
      'second',
      'alpha',
      'beta',
      'US',
      'go.example.com',
      's.example.com',
      '1970-01-01T00:01:40.000Z',
      '1970-01-01T00:03:20.000Z',
    ])
  })

  it.each([{ slug: 'safe\nunsafe' }, { id: 'safe\u007Funsafe' }])(
    'rejects control characters in %j',
    async (query) => {
      await expect(filteredQuery(query)).rejects.toThrow(
        'Analytics filters must not contain control characters',
      )
    },
  )
})
