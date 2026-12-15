// A candidate photo (EL-15): the nominee and officials, and everyone signed in once the nomination
// is valid and nominations have closed (N8).
import type { FileAccess } from '#modules/core'
import { mayReadPhoto } from '../../photos'

export default {
  canRead: (actor, record) => mayReadPhoto(actor, record.id),
} satisfies FileAccess
