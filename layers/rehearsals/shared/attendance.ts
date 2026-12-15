// Attendance (rules A3 to A5): what a schedule manager marks for each person called, after the call starts.
import { z } from 'zod'
import { id, words } from './fields'
import { ATTENDANCE } from './states'

export const attendanceInput = z.object({
  marks: z.array(z.object({ accountId: id, attendance: z.enum(ATTENDANCE), note: words(200) }).strict()).min(1).max(300), // not-policy: part 2's bounds
}).strict()
export type AttendanceInput = z.infer<typeof attendanceInput>
