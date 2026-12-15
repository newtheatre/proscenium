// Rehearsal reports (rules R1 to R3): a summary and one note per department, some of them actions.
import { z } from 'zod'
import { id, words } from './fields'

export const reportInput = z.object({
  summary: words(4000), // not-policy: part 2's bound
  notes: z.array(z.object({
    id: id.optional(),
    departmentTermId: id,
    body: z.string().trim().min(1).max(2000), // not-policy: part 2's bound
    isAction: z.boolean().default(false),
  }).strict()).max(100), // not-policy: far beyond any report
}).strict()
export type ReportInput = z.infer<typeof reportInput>

export interface ReportNote { id: string, departmentTermId: string, department: string, body: string, isAction: boolean, done: boolean, addedAfterSend: boolean }
export interface SeenReport { id: string, state: 'draft' | 'sent', summary: string | null, sentAt: number | null, notes: ReportNote[] }
/** `recipients` and `departments` (to choose a note's from) reach only the managers. */
export interface ReportAnswer { report: SeenReport | null, canManage: boolean, recipients: string[], departments: { id: string, label: string }[] }
