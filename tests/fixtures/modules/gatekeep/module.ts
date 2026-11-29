// A test fixture, not a product module: a stand-in guard on publishing, so core's publish is tested
// against a module that refuses before any real module does.
import { defineModule } from '#kit'

export default defineModule({
  id: 'gatekeep',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  contributes: {
    'core.change-guard': [{ id: 'unlicensed' }],
  },
})
