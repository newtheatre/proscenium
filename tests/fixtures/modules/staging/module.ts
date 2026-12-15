// A test fixture, not a product module: a kind of register document that attaches to a production
// and is required there, so Governance's Documents tab and readiness line (GV-15, GV-16) are tested
// before Productions declares its risk assessments.
import { defineModule } from '#kit'

export default defineModule({
  id: 'staging',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  requires: ['governance'],
  contributes: {
    'governance.document-kind': [{
      id: 'staging.risk-assessment', label: 'staging.kinds.risk-assessment', attachesTo: 'core.production', reviewEvery: null,
      signOffAbility: 'governance.document.sign-off', separateSigner: false, required: true, createAbility: 'core.production.edit', mayBePublic: false,
    }],
  },
})
