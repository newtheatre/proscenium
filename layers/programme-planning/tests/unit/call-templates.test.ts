// PP-08: both call templates pass forms' own checks, so New form offers them.
import { describe, expect, it } from 'vitest'
import { templateFaults } from '../../../forms/shared/templates'
import call from '../../server/contributions/forms.template/call'
import festival from '../../server/contributions/forms.template/festival-call'

describe('the call templates', () => {
  it.each([call, festival])('$key passes forms\' checks', (template) => {
    expect(templateFaults(template, 'programme-planning')).toEqual([])
  })
})
