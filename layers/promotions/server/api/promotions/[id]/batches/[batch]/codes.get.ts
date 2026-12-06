// A batch's codes as a CSV file, to print or merge into letters. The read is audited as an export.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { toCsv } from '#modules/core'
import { batchCodes } from '../../../../../batches'

export default defineRoute({
  ability: 'promotions.promotion.manage',
  record: event => ['promotions.promotion', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'export',
}, async (event, { unit, record }) => {
  const batchId = getRouterParam(event, 'batch', { decode: true })!
  const codes = await batchCodes(record!.id!, batchId)
  unit.audit({ action: 'export', record: ['promotions.promotion', record!.id!], detail: { batch: batchId, rows: codes.length } })
  event.res.headers.set('content-type', 'text/csv; charset=utf-8')
  event.res.headers.set('content-disposition', 'attachment; filename="promotion-codes.csv"')
  return toCsv(codes.map(code => ({ code })), [{ key: 'code', label: 'Code' }])
})
