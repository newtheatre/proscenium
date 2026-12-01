// A members export (MEM-27), on the bulk lane so a long list never holds up the prompt one.
import { defineJob } from '#kit'
import { makeExport, type ListQuery } from '../exporting'

export default defineJob<{ accountId: string, query: ListQuery }>(async ({ accountId, query }, unit) => {
  await makeExport(unit, accountId, query)
})
