import type { H3Event } from 'nitro/h3'
import { createError, readBody } from 'nitro/h3'
import type { z } from 'zod'

const MAX_VALIDATION_ISSUES = 5
const MAX_ISSUE_PATH_LENGTH = 128
const MAX_ISSUE_MESSAGE_LENGTH = 256

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1)}…`
}

/**
 * Summarizes only the first few top-level zod issues without reading
 * `error.message` or nested union errors, keeping 400 responses bounded even
 * when a large request triggers thousands of validation failures.
 */
function formatValidationError(error: z.ZodError) {
  const issues = error.issues.slice(0, MAX_VALIDATION_ISSUES).map((issue) => ({
    path: truncate(issue.path.map(String).join('.'), MAX_ISSUE_PATH_LENGTH),
    message: truncate(issue.message, MAX_ISSUE_MESSAGE_LENGTH),
  }))

  const summary =
    issues
      .map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message))
      .join('; ') || 'Validation Error'
  const remaining = error.issues.length - issues.length

  return {
    message: remaining > 0 ? `${summary} (and ${remaining} more)` : summary,
    issues,
  }
}

export function parseValidated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input)
  if (result.success) return result.data

  const data = formatValidationError(result.error)
  throw createError({
    status: 400,
    statusMessage: 'Validation Error',
    message: data.message,
    data,
  })
}

export async function parseValidatedBody<S extends z.ZodType>(
  event: H3Event,
  schema: S,
): Promise<z.output<S>> {
  const body = await readBody(event)
  return parseValidated(schema, body)
}
