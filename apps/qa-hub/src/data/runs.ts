export interface RunSummary {
  generatedAt: string
  commit: string
  runUrl: string | null
  stable: { passed: number; failed: number; total: number; reportUrl: string }
  rc: { expected: string[]; caught: string[]; missed: string[]; unexpectedFailures: string[]; reportUrl: string } | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

export function isRunSummary(value: unknown): value is RunSummary {
  if (!isRecord(value) || !isRecord(value.stable)) return false
  const rc = value.rc
  const rcOk = rc === null || (isRecord(rc) && typeof rc.reportUrl === 'string'
    && isStrings(rc.expected) && isStrings(rc.caught) && isStrings(rc.missed) && isStrings(rc.unexpectedFailures))
  return typeof value.generatedAt === 'string' && typeof value.commit === 'string'
    && (typeof value.runUrl === 'string' || value.runUrl === null)
    && isCount(value.stable.passed) && isCount(value.stable.failed) && isCount(value.stable.total)
    && typeof value.stable.reportUrl === 'string' && rcOk
}

export function resolveReportUrl(value: string | null | undefined, base: string): string | undefined {
  if (!value || !value.trim()) return undefined
  try {
    const url = new URL(value, base)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}
