// Holders of a role (part 4): accounts with a live grant of it, from identity's holdersOfRole.
import { holdersOfRole } from '#modules/core'
import { accountsSource } from '../../sources'

export default accountsSource({
  label: 'communications.sources.role-holders',
  side: 'members',
  parameters: { role: { kind: 'record', type: 'core.role' } },
  notices: false,
  ability: 'core.role.read',
}, params => holdersOfRole(String(params.role)))
