// C1: the call kinds and the Spaces purpose each books its rooms for.
import { defineRoute } from '#kit'
import { kindsWithPurposes } from '../../../kinds'

export default defineRoute({ ability: 'rehearsals.settings.manage', rateLimit: 'default' }, () => kindsWithPurposes())
