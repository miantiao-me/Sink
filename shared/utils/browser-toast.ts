import { toast as sonner, type ExternalToast } from 'sonner'

import { FEEDBACK_DURATION } from '../config/feedback'

// Keep actionable messages available longer than passive feedback.
export const toast = {
  success: sonner.success,
  info: sonner.info,
  error(message: string, options?: ExternalToast) {
    return sonner.error(message, { duration: FEEDBACK_DURATION.error, ...options })
  },
}
