// A production's team (part 4): accounts credited on it, from core's fact core.production-team.
import { factHolders } from '#kit'
import { accountsSource } from '../../sources'

export default accountsSource({
  label: 'communications.sources.production-team',
  side: 'members',
  parameters: { production: { kind: 'record', type: 'core.production' } },
  notices: true,
  ability: 'core.production.view',
  abilityOn: 'production',
}, async params => await factHolders('core.production-team', ['core.production', String(params.production)]) ?? [])
