// TT-10: the site's shape and which festival is current.
import { defineRoute } from '#kit'
import { siteCurrent } from '../../../../site'

export default defineRoute({ public: true, rateLimit: 'default' }, () => siteCurrent())
