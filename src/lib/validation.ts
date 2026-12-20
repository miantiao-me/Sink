import type { z } from 'zod'

export interface FieldLike {
  state: {
    meta: {
      isTouched: boolean
      isValid: boolean
    }
  }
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
