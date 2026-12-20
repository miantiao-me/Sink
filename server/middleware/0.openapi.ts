import { defineMiddleware } from 'nitro'
import { z } from 'zod'

import { ImportDataSchema } from '#shared/schemas/import'
import { CreateLinkSchema, EditLinkSchema, ExactUrlSearchSchema } from '#shared/schemas/link'

const OPENAPI_ROUTE = '/_docs/openapi.json'

// Nitro's defineRouteMeta extractor only keeps static literals, so dynamic
// JSON Schemas cannot be declared per route. This middleware generates them
// from the same zod contracts the handlers parse with and injects them into
// the OpenAPI document before it is served.
const SCHEMA_COMPONENTS: Record<string, () => z.core.JSONSchema.JSONSchema> = {
  CreateLink: () => {
    const schema = z.toJSONSchema(CreateLinkSchema, { io: 'input' })
    for (const key of ['id', 'slug', 'createdAt', 'updatedAt']) {
      const property = schema.properties?.[key]
      if (typeof property === 'object') delete property.default
    }
    return schema
  },
  EditLink: () => z.toJSONSchema(EditLinkSchema, { io: 'input' }),
  ImportData: () => z.toJSONSchema(ImportDataSchema, { io: 'input' }),
  ExactUrlSearch: () => z.toJSONSchema(ExactUrlSearchSchema, { io: 'input' }),
}

const ROUTE_BODY_COMPONENTS: Record<string, Record<string, keyof typeof SCHEMA_COMPONENTS>> = {
  '/api/link/create': { post: 'CreateLink' },
  '/api/link/upsert': { post: 'CreateLink' },
  '/api/link/edit': { put: 'EditLink' },
  '/api/link/import': { post: 'ImportData' },
  '/api/link/search': { post: 'ExactUrlSearch' },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function applyOpenAPISchemas(spec: Record<string, unknown>) {
  const paths = isRecord(spec.paths) ? spec.paths : {}
  const components = isRecord(spec.components) ? spec.components : {}
  const schemas = isRecord(components.schemas) ? components.schemas : {}
  spec.components = components
  components.schemas = schemas

  for (const [name, build] of Object.entries(SCHEMA_COMPONENTS)) {
    schemas[name] = build()
  }

  for (const [route, methods] of Object.entries(ROUTE_BODY_COMPONENTS)) {
    const pathItem = paths[route]
    if (!isRecord(pathItem)) continue
    for (const [method, component] of Object.entries(methods)) {
      const operation = pathItem[method]
      if (!isRecord(operation)) continue
      const requestBody = isRecord(operation.requestBody) ? operation.requestBody : {}
      const content = isRecord(requestBody.content) ? requestBody.content : {}
      const json = isRecord(content['application/json']) ? content['application/json'] : {}
      operation.requestBody = requestBody
      requestBody.content = content
      content['application/json'] = json
      json.schema = { $ref: `#/components/schemas/${component}` }
    }
  }
}

export default defineMiddleware(async (event, next) => {
  if (event.url.pathname !== OPENAPI_ROUTE) return

  const result = await next()
  if (result instanceof Response) {
    const spec = await result
      .clone()
      .json()
      .catch(() => null)
    if (isRecord(spec) && spec.openapi === '3.1.0' && isRecord(spec.paths)) {
      applyOpenAPISchemas(spec)
      const headers = new Headers(result.headers)
      headers.set('content-type', 'application/json; charset=utf-8')
      headers.delete('content-length')
      return new Response(JSON.stringify(spec), {
        status: result.status,
        statusText: result.statusText,
        headers,
      })
    }
    return result
  }

  if (isRecord(result) && result.openapi === '3.1.0' && isRecord(result.paths)) {
    applyOpenAPISchemas(result)
  }

  return result
})
