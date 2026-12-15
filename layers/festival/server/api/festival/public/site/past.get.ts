// FE-38: past festivals, newest first.
import { defineRoute } from '#kit'
import { pastFestivals } from '../../../../site'

export default defineRoute({ public: true, rateLimit: 'default' }, () => pastFestivals())
