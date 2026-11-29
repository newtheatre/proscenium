// The handover-section contract (sections-hold-no-person, failing-section-does-not-block): blocks
// carrying a person are refused, and a section that throws reads as not available.
import { describe, expect, it } from 'vitest'
import { checkBlocks } from '../../server/handover/blocks'
import { committeeYear, renderSection } from '../../server/handover/sections'

const pack = { postId: 'gvp_x', yearFrom: '2027-08-01' }

describe('handover section blocks', () => {
  it('keeps aggregates and links', () => {
    const blocks = [{ kind: 'figures', rows: [{ label: 'Shows', value: 12 }] }, { kind: 'links', rows: [{ label: 'Accounts', href: '/console/finance' }] }]
    expect(checkBlocks(blocks)).toEqual(blocks)
  })

  it('refuses an account id or an email address anywhere in a block', () => {
    expect(() => checkBlocks([{ kind: 'text', text: 'Ask acc_01jabcdefghjkmnpqrstvwxyz0 first' }])).toThrow(/account id or an email/)
    expect(() => checkBlocks([{ kind: 'figures', rows: [{ label: 'Contact', value: 'sam@example.org' }] }])).toThrow(/account id or an email/)
  })

  it('refuses a link off the site', () => {
    expect(() => checkBlocks([{ kind: 'links', rows: [{ label: 'Elsewhere', href: 'https://example.org' }] }])).toThrow()
  })

  it('reads a section that throws, or breaks the contract, as not available', async () => {
    expect(await renderSection({ label: 'x', order: 1, render: async () => { throw new Error('down') } }, pack)).toBeNull()
    expect(await renderSection({ label: 'x', order: 1, render: async () => ({ blocks: [{ kind: 'text', text: 'me@example.org' }] }) }, pack)).toBeNull()
    expect(await renderSection({ label: 'x', order: 1, render: async () => null }, pack)).toBeUndefined()
  })

  it('hands over from the committee year before the pack\'s', () => {
    expect(committeeYear('2027-08-01')).toEqual({ from: '2026-08-01', to: '2027-07-31' })
  })
})
