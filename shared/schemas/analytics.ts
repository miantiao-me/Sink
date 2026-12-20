import { z } from 'zod'

export const UTM_MAX_LENGTH = 128
export const UtmValueSchema = z
  .string()
  .max(UTM_MAX_LENGTH)
  .regex(/^\P{Cc}*$/u)
