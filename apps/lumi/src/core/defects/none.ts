import { correctDateRange } from '../datetime'
import type { DefectHooks } from './types'

export const none: DefectHooks = {
  keys: [],
  correctRange: correctDateRange,
  confirmationPolicy: () => ({ skip: false }),
  failureReply: (_name, _code, expected) => expected,
  retryKey: key => key,
  selectOrdinal: index => index,
  holidayYear: year => year,
}
