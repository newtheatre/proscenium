// Complimentary tickets (Box office specification, part 6): requests to decide, the person's own,
// those they decided, every comp given that they may see, and the performances they may ask for.
// Anyone signed in may open it; what it holds depends on their grants.
import { defineRoute } from '#kit'
import { compsScreen } from '../../../comps-screen'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => compsScreen(actor))
