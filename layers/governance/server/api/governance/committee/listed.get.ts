// The public committee page and ::committee, :post{key} (GV-05): listed bodies, their listed posts,
// each post's address, and holders named only with their agreement.
import { defineRoute } from '#kit'
import { publicCommittee } from '../../../public'

export default defineRoute({ public: true, rateLimit: 'default' }, async () => publicCommittee())
