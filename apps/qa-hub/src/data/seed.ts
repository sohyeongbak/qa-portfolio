import source from './seed.json'

export type CheckResult = 'pass' | 'fail' | 'carryover' | 'in_progress'
export interface Sprint {
  title: string
  owner: string
  contributors: string[]
  period: string
  status: string
}
export interface Requirement { title: string; order: number; sprintId: string }
export interface Check {
  requirementId: string
  order: number
  content: string
  result: CheckResult
  defectKey?: string
  note?: string
}
export interface TestCase {
  title: string
  preconditions: string[]
  steps: string[]
  expectedResult: string
  requirementId: string
  defectKeys: string[]
}
export interface Draft {
  version: number
  title: string
  body: string
  review: { reviewer: string; verdict: 'rejected' | 'approved'; comment: string }
}
export interface Defect { title: string; status: string; requirementId: string; drafts: Draft[] }
export interface Spec {
  title: string
  requirements: string[]
  constraints: string[]
  exceptions: string[]
  decisions: string[]
  openQuestions: string[]
  changes: string[]
}
export interface RiskArea { order: number; area: string; history: string; strategy: string }
export interface CollectionData {
  sprints: Sprint
  requirements: Requirement
  checks: Check
  testCases: TestCase
  defects: Defect
  specs: Spec
  riskAreas: RiskArea
}
export type Seed = { [K in keyof CollectionData]: Record<string, CollectionData[K]> }
export type FirestoreSeedDocument = { path: string; data: CollectionData[keyof CollectionData] }

export const seed: Seed = {
  ...source,
  checks: source.checks as Record<string, Check>,
  defects: source.defects as Record<string, Defect>,
}

export function toFirestoreDocs(): FirestoreSeedDocument[] {
  return Object.entries(seed).flatMap(([collection, documents]) =>
    Object.entries(documents).map(([id, data]) => ({ path: `${collection}/${id}`, data })))
}
