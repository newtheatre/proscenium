// GV-21: the site's policy pages a policy document may follow, for the document form.
import { defineRoute } from '#kit'
import { policyPages } from '../../../register/policies'

export default defineRoute({ ability: 'governance.document.manage', rateLimit: 'default' }, async () => ({ policies: await policyPages() }))
