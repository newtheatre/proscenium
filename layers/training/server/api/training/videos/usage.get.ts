// VD9: the minutes the theatre's Stream stores, shown beside the upload settings.
import { defineRoute } from '#kit'
import { videoUsage } from '../../../videos'

export default defineRoute({
  ability: 'training.settings.manage',
  rateLimit: 'default',
}, () => videoUsage())
