// The lines an invoice editor holds: a blank line, one restored from a save, the sums and the body sent.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { needs } from '../../../core/app/utils/needs'
import { useDraftEditor, useDraftLines, useLineList, type LineForm } from '../../app/composables/useDraftLines'

afterEach(() => vi.unstubAllGlobals())

const vat = { accounts: [{ id: 'sales', code: '4000', name: 'Sales' }], registered: true, defaultTaxCode: 'S', taxCodes: [{ code: 'S', label: 'Standard', rateBp: 2000 }, { code: 'Z', label: 'Zero', rateBp: 0 }] }
const line = (over: Partial<LineForm> = {}): LineForm => ({ key: 'k', description: ' Hire ', quantity: 1.5, unitMinor: 1000, accountId: 'sales', taxCode: 'S', ...over })

describe('useDraftLines', () => {
  it('starts a line with the only account and the default tax code', () => {
    vi.stubGlobal('needs', needs)
    const lines = useDraftLines(ref(vat))
    const blank = lines.blank()
    expect(blank).toMatchObject({ description: '', quantity: 1, unitMinor: null, accountId: 'sales', taxCode: 'S' })
    expect(lines.blank().key).not.toBe(blank.key)
  })

  it('leaves the account and tax code open when there is a choice or no VAT', () => {
    const many = useDraftLines(ref({ ...vat, registered: false, accounts: [...vat.accounts, { id: 'other', code: '4100', name: 'Other' }] }))
    expect(many.blank()).toMatchObject({ accountId: undefined, taxCode: undefined })
    expect(useDraftLines(ref(null)).blank()).toMatchObject({ accountId: undefined, taxCode: undefined })
  })

  it('restores a saved line, with quantity back from thousandths and tax only when registered', () => {
    const saved = { description: 'Hire', quantityMilli: 2500, unitMinor: 400, accountId: null, taxCode: 'Z' }
    expect(useDraftLines(ref(vat)).fromSaved(saved)).toMatchObject({ quantity: 2.5, unitMinor: 400, accountId: undefined, taxCode: 'Z' })
    expect(useDraftLines(ref({ ...vat, registered: false })).fromSaved(saved).taxCode).toBeUndefined()
  })

  it('reads a rate, defaulting to nought, and works a net from quantity and price', () => {
    const lines = useDraftLines(ref(vat))
    expect(lines.rateOf('S')).toBe(2000)
    expect(lines.rateOf('nope')).toBe(0)
    expect(lines.rateOf(undefined)).toBe(0)
    expect(lines.netOf(line())).toBe(1500)
    expect(lines.netOf(line({ unitMinor: null }))).toBe(0)
  })

  it('sums nets, tax and the total', () => {
    expect(useDraftLines(ref(vat)).sum([{ netMinor: 1000, taxMinor: 200 }, { netMinor: 500, taxMinor: 0 }])).toEqual({ netMinor: 1500, taxMinor: 200, totalMinor: 1700 })
    expect(useDraftLines(ref(vat)).sum([])).toEqual({ netMinor: 0, taxMinor: 0, totalMinor: 0 })
  })

  it('sends a line trimmed, in thousandths, with empty choices as blanks', () => {
    const lines = useDraftLines(ref(vat))
    expect(lines.lineBody(line())).toEqual({ description: 'Hire', quantityMilli: 1500, unitMinor: 1000, accountId: 'sales' })
    expect(lines.lineBody(line({ unitMinor: null, accountId: undefined }))).toMatchObject({ unitMinor: 0, accountId: '' })
  })

  it('names each empty required box of each line', () => {
    vi.stubGlobal('needs', needs)
    vi.stubGlobal('translate', (key: string) => key)
    const lines = useDraftLines(ref(vat))
    expect(lines.lineNeeds([line(), line({ description: '  ', unitMinor: null })]).map(n => n.name)).toEqual(['lines.1.description', 'lines.1.unitMinor'])
  })
})

describe('useLineList', () => {
  it('adds and removes lines, and restores at least one', () => {
    const form = { lines: [line({ key: 'a' }), line({ key: 'b' })] }
    const list = useLineList(form, () => line({ key: 'new' }))
    list.addLine()
    expect(form.lines.map(l => l.key)).toEqual(['a', 'b', 'new'])
    list.removeLine('b')
    expect(form.lines.map(l => l.key)).toEqual(['a', 'new'])
    expect(list.restore([1, 2], n => line({ key: `s${n}` })).map(l => l.key)).toEqual(['s1', 's2'])
    expect(list.restore([], () => line()).map(l => l.key)).toEqual(['new'])
  })
})

describe('useDraftEditor', () => {
  function editor(registered: boolean, submit: (body: unknown) => Promise<void>) {
    stubApp(null)
    const setErrors = vi.fn()
    vi.stubGlobal('useInvoiceText', () => ({ money: (minor: number, currency: string) => `${currency}${minor}` }))
    vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e, fieldErrors: () => [{ name: 'x', message: 'bad' }] }))
    const totals = ref({ netMinor: 1000, taxMinor: 200, totalMinor: 1200 })
    const e = useDraftEditor({ choices: { ...vat, registered }, currency: 'GBP', submit }, totals, () => ({ a: 1 }), ref({ setErrors }) as never)
    return { e, setErrors }
  }

  it('lists accounts and tax codes for the pickers, and the figures beside the lines', () => {
    const { e } = editor(true, async () => {})
    expect(e.accountItems.value).toEqual([{ value: 'sales', label: 'Sales', description: '4000' }])
    expect(e.taxItems.value).toEqual([{ value: 'S', label: 'Standard' }, { value: 'Z', label: 'Zero' }])
    expect(e.facts.value.map(f => f.value)).toEqual(['GBP1000', 'GBP200', 'GBP1200'])
    expect(editor(false, async () => {}).e.facts.value).toEqual([{ label: 'invoicing.screens.invoices.total', value: 'GBP1200' }])
  })

  it('submits the body, and keeps a refusal with its field problems', async () => {
    const submit = vi.fn(async () => {})
    const ok = editor(true, submit)
    await ok.e.save()
    expect(submit).toHaveBeenCalledWith({ a: 1 })
    expect(ok.e.refusal.value).toBeNull()
    const refusal = { reason: 'no' }
    const bad = editor(true, async () => { throw refusal })
    await bad.e.save()
    expect(bad.e.refusal.value).toEqual(refusal)
    expect(bad.setErrors).toHaveBeenCalledWith([{ name: 'x', message: 'bad' }])
  })
})
