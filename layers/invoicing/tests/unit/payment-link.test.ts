// Copy payment link: the server's answer goes on the clipboard; a refusal or a closed clipboard is said.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useInvoicePaymentLink } from '../../app/composables/useInvoicePaymentLink'

afterEach(() => vi.unstubAllGlobals())

const clipboard = (works: boolean) => {
  const written: string[] = []
  vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => {
    if (!works) throw new Error('denied')
    written.push(text)
  } } })
  return written
}
const URL = 'https://theatre.example/invoice/abc'

describe('useInvoicePaymentLink', () => {
  it('asks the server for the link and copies it', async () => {
    const app = stubApp(null, { reply: () => ({ url: URL }) })
    const written = clipboard(true)
    await useInvoicePaymentLink('ivc_1').copy()
    expect(app.calls).toMatchObject([{ path: '/api/invoicing/invoices/ivc_1/link', options: { method: 'POST' } }])
    expect(written).toEqual([URL])
    expect(app.toasts[0]).toMatchObject({ title: 'invoicing.screens.link.copied', color: 'success' })
  })

  it('shows the link to copy by hand when the browser will not lend the clipboard', async () => {
    const app = stubApp(null, { reply: () => ({ url: URL }) })
    clipboard(false)
    await useInvoicePaymentLink('ivc_1').copy()
    expect(app.toasts[0]).toMatchObject({ title: 'invoicing.screens.link.not-copied', description: URL, color: 'warning' })
  })

  it('says why when the server refuses', async () => {
    const app = stubApp(null, { fail: () => ({ reason: 'Nothing is owed on this invoice, so it has no payment link.' }) })
    const written = clipboard(true)
    await useInvoicePaymentLink('ivc_1').copy()
    expect(written).toEqual([])
    expect(app.toasts[0]).toMatchObject({ title: 'Nothing is owed on this invoice, so it has no payment link.', color: 'error' })
  })
})
