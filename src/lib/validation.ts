import type { z } from 'zod'

export interface FieldLike {
  state: {
    meta: {
      isTouched: boolean
      isValid: boolean
    }
  }
}

export interface FieldError {
  message: string
}

export function toFieldErrors(errors: readonly unknown[]): FieldError[] {
  return errors
    .map((error) => {
      if (typeof error === 'string') return { message: error }
      if (
        error &&
        typeof error === 'object' &&
        'message' in error &&
        typeof error.message === 'string'
      )
        return { message: error.message }
      return null
    })
    .filter((error): error is FieldError => error !== null)
}

export function isInvalid(field: FieldLike): boolean {
  return field.state.meta.isTouched && !field.state.meta.isValid
}

export function getAriaInvalid(field: FieldLike): 'true' | undefined {
  return isInvalid(field) ? 'true' : undefined
}

export function makeZodValidator<TSchema extends z.ZodType>(schema: TSchema) {
  return ({ value }: { value: unknown }) => {
    const result = schema.safeParse(value)
    return result.success ? undefined : result.error.issues[0]?.message
  }
}
