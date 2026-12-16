import type { WriteName } from '../calendar'
import type { RangeCorrection } from '../datetime'

export interface ConfirmationPolicy { skip: boolean; defaultTime?: string }

export interface DefectHooks {
  readonly keys: readonly string[]
  correctRange: RangeCorrection
  confirmationPolicy(name: WriteName, missingTime: boolean): ConfirmationPolicy
  failureReply(name: WriteName, code: string, expected: string): string
  retryKey(requestKey: string, attempt: number): string
  selectOrdinal(index: number, count: number): number
  holidayYear(year: number): number
}
