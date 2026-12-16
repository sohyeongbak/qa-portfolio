import type { CalendarEvent, ToolName, ToolResult, WriteArgs, WriteName } from './calendar'
import type { ParsedDateTime } from './datetime'

export interface Confirmation {
  name: WriteName
  args: WriteArgs
}
export interface PendingAction extends Confirmation {
  requestId: string
  needsDate: boolean
  needsTime: boolean
  date?: string
  time?: string
  confirmationShown?: Confirmation
  expectedTargetId?: string
}
export interface ToolCall {
  name: ToolName
  args: WriteArgs | { date?: string }
  idempotencyKey?: string
  result: ToolResult
}
export interface TraceFlags {
  requestId?: string
  ambiguousReference?: boolean
  calendarSnapshot?: CalendarEvent[]
  listedIds?: string[]
  ordinalIndex?: number
  expectedTargetId?: string
  reportedTitles?: string[]
  defectKeys?: readonly string[]
}
export type Intent = 'create' | 'update' | 'delete' | 'list' | 'confirm' | 'correct' | 'holiday' | 'unsupported'
export interface Trace {
  turn: number
  utterance: string
  intent: Intent
  parsed: ParsedDateTime | null
  pending: PendingAction | null
  confirmationShown?: Confirmation
  userConsent: boolean
  toolCalls: ToolCall[]
  reply: string
  flags: TraceFlags
}

// 후속 턴이 이전 확인값과 호출 인자를 바꾸지 못하도록 복사한다.
export function snapshotTrace(trace: Trace): Trace {
  return structuredClone(trace)
}
