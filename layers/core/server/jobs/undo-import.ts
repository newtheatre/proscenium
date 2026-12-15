// One chunk of a programme import undone (C-63), then the next queued. Safe to repeat.
import { defineJob } from '#kit'
import { undoChunk } from '../programme/import/apply'

export default defineJob<{ importId: string }>(async ({ importId }, unit) => {
  await undoChunk(unit, importId)
})
