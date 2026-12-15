// Holders of an ability, on a record where one is named (part 4), from identity's holdersOf.
import { refuse } from '#kit'
import { holdersOf } from '#modules/core'
import { accountsSource } from '../../sources'

export default accountsSource({
  label: 'communications.sources.ability-holders',
  side: 'members',
  parameters: { ability: { kind: 'ability' }, recordType: { kind: 'code', optional: true }, recordId: { kind: 'code', optional: true } },
  notices: false,
  ability: 'core.role.read',
}, async (params) => {
  if ((params.recordType === undefined) !== (params.recordId === undefined)) refuse('communications.source.parameter', 'A record needs both its type and its id.', { status: 422 })
  try {
    return await holdersOf(String(params.ability), params.recordType ? [String(params.recordType), String(params.recordId)] : undefined)
  }
  catch {
    refuse('communications.source.parameter', 'There is no such ability.', { status: 422 })
  }
})
