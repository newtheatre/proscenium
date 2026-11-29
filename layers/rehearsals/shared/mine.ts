// What a person sends about a call they are called to (rule A1): seen, or cannot come with a note.
import { z } from 'zod'
import { words } from './fields'

export const responseInput = z.object({
  response: z.enum(['seen', 'cannot']),
  note: words(300), // not-policy: part 2's bound
}).strict()
export type ResponseInput = z.infer<typeof responseInput>
