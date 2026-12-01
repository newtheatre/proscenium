// C-31: a theatre's wording may use only the variables its type fills in, and core's own.
import { describe, expect, it } from 'vitest'
import { undeclared } from '../../server/notifications/templates'

describe('undeclared variables', () => {
  const declared = { order: 'text' as const, link: 'url' as const }

  it('allows the type\'s variables and the theatre\'s name', () => {
    expect(undeclared({ subject: 'Order {{ order }} at {{ theatre }}', body: '[See it]({{ link }})' }, declared)).toEqual([])
  })

  it('names each variable the type does not declare, once, wherever it is used', () => {
    expect(undeclared({ subject: 'Your seat {{ seat }}', body: '{{ seat }} for {{ show }}', action: 'Open {{ order }}' }, declared)).toEqual(['seat', 'show'])
  })
})
