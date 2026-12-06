// K6: a person's training on the console's account page, for those who may see others' training. The read is audited.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { personTraining } from '../../../../console-people'

export default defineRoute({ ability: 'training.record.view', rateLimit: 'default' }, async (event, { actor, unit }) => {
  const accountId = getRouterParam(event, 'id', { decode: true })!
  const training = await personTraining(actor, accountId)
  unit.audit({ action: 'read', record: ['core.account', accountId], detail: { trainingRecords: training.records.length } })
  return training
})
