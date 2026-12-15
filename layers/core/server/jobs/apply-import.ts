// One chunk of a programme import applied (C-63), then the next queued. Safe to repeat.
import { defineJob, useContext } from '#kit'
import { applyChunk } from '../programme/import/apply'

export default defineJob<{ importId: string, from: number }>(async ({ importId, from }, unit) => {
  await applyChunk(unit, importId, from, useContext().actor)
})
