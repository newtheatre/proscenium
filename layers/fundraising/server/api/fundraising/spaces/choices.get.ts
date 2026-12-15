// The theatre's own spaces as values to pick from, for the community buildings setting (SD5).
import { defineRoute } from '#kit'
import { listSpaces } from '#modules/core'

export default defineRoute({ ability: 'fundraising.settings.manage', rateLimit: 'default' }, async () => {
  return { items: (await listSpaces({ managed: true })).map(s => ({ value: s.id, label: s.name })) }
})
