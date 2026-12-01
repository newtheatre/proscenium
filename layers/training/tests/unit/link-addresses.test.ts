// Links a learner or an author types open from other people's screens (a verifier's queue, a course's
// steps), so each must be a web address and never run script.
import { describe, expect, it } from 'vitest'
import { evidenceInput, stepInput } from '../../server/inputs'

const UNSAFE = ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,hello', 'vbscript:msgbox', 'file:///etc/passwd']
const evidence = (linkUrl: string) => evidenceInput.safeParse({ stepId: 'step_1', linkUrl }).success
const reading = (materialUrl: string) => stepInput.safeParse({ kind: 'reading', title: 'Read the guide', materialUrl }).success

describe('a declaration\'s link', () => {
  it('takes a web address', () => {
    expect(evidence('https://example.org/certificate')).toBe(true)
    expect(evidence('http://example.org/certificate')).toBe(true)
  })

  it('refuses one that is not', () => {
    for (const url of UNSAFE) expect(evidence(url)).toBe(false)
  })
})

describe('a step\'s reading link', () => {
  it('takes a web address', () => {
    expect(reading('https://example.org/guide')).toBe(true)
  })

  it('refuses one that is not', () => {
    for (const url of UNSAFE) expect(reading(url)).toBe(false)
  })
})
