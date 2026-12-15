// Daily: issued invoices and bills past invoicing.records.keep-for lose their party's details (part 2, Erasure).
import { defineTask } from '#kit'
import { sweepRecords } from '../retention'

export default defineTask(async (unit) => {
  await sweepRecords(unit)
})
