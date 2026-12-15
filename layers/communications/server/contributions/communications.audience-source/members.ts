// Everyone who is a member (part 4): accounts for whom core's fact core.member is true.
import { factHolders } from '#kit'
import { accountsSource } from '../../sources'

export default accountsSource({
  label: 'communications.sources.members',
  side: 'members',
  parameters: {},
  notices: false,
  ability: 'core.account.find',
}, async () => await factHolders('core.member') ?? [])
