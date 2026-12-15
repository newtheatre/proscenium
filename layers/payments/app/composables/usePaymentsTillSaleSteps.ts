// The steps that move a sale being taken on: paying it a way, cancelling it or giving back what was
// taken, and sharing it between linked tills. Part of usePaymentsTillSale, which alone offers them.
import type { Offer, ReceiptGroup } from '../../shared/till'
import { TILL_TOAST, type TillEnds, type TillNext, type TillPaySaid, type TillSaleOptions } from './usePaymentsTillSaleState'

interface PayingParts { ends: TillEnds, check: () => Promise<void>, poll: () => void }
/** Paying the way picked: an attested way (cash, or one the seller vouches for) or one a provider takes. */
export function useTillPaying(o: TillSaleOptions, parts: PayingParts) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { sale, taking, result, changeMinor, choice } = o.state
  const tapped = (m: Offer, said: TillPaySaid, succeeded: boolean) => (m.askContactless && succeeded && said.contactless ? { contactless: true } : {})
  async function attest(m: Offer, said: TillPaySaid, sent: { yes: boolean }) {
    const answer = await $api<{ settled: boolean, unfulfilled: boolean, changeMinor: number }>(`/api/payments/intents/${sale.value!.intentId}/attest` as string, {
      method: 'POST',
      body: { providerAccountId: m.providerAccountId, method: m.method, ...o.split.splitOf(), tenderedMinor: m.method === 'cash' ? said.tenderedMinor : undefined, note: m.method === 'other_attested' ? said.note : undefined, succeeded: m.method === 'cash' ? undefined : said.succeeded, ...tapped(m, said, said.succeeded) },
      headers: { 'idempotency-key': sale.value!.key },
    })
    sale.value!.key = crypto.randomUUID()
    sent.yes = true
    changeMinor.value = answer.changeMinor
    if (answer.unfulfilled) return parts.ends.undone()
    if (!said.succeeded) result.value = { kind: 'declined' }
    await parts.check()
  }
  /** Starts a provider's payment; 'settled' when it settled at once, for the caller to ask after. */
  async function start(m: Offer, said: TillPaySaid, sent: { yes: boolean }): Promise<'settled' | undefined> {
    const started = await $api<{ next: TillNext, state: string, settled: boolean, unfulfilled: boolean }>(`/api/payments/intents/${sale.value!.intentId}/start` as string, {
      method: 'POST',
      // The SumUp app sends the seller back to this screen, which picks the sale up again (resume).
      body: { providerAccountId: m.providerAccountId, method: m.method, readerId: said.readerId, ...o.split.splitOf(), returnTo: said.returnTo, ...tapped(m, said, true) },
      headers: { 'idempotency-key': sale.value!.key },
    })
    sale.value!.key = crypto.randomUUID()
    sent.yes = true
    if (started.unfulfilled) {
      parts.ends.undone()
      return
    }
    if (started.settled) return 'settled'
    if (started.state === 'failed') {
      result.value = { kind: 'declined' }
      return
    }
    if (started.next.kind === 'handoff' || started.next.kind === 'redirect') {
      result.value = { kind: 'handoff', url: started.next.url }
      // Straight into the SumUp app; the Open button stays for a browser that holds the switch back.
      if (started.next.kind === 'handoff') window.location.assign(started.next.url)
    }
    else result.value = { kind: 'waiting' }
    parts.poll()
  }
  /** Pays the sale being taken this way. True once the server has the payment, whatever came of it. */
  async function pay(m: Offer, said: TillPaySaid): Promise<boolean> {
    if (!sale.value) return false
    const sent = { yes: false }
    let asking: Promise<void> | undefined
    taking.value = true
    o.refusal.value = null
    result.value = null
    try {
      if (said.attested) await attest(m, said, sent)
      // Asked after without waiting, so the button stops spinning while the answer comes.
      else if (await start(m, said, sent) === 'settled') asking = parts.check()
    }
    catch (e) {
      sale.value!.key = crypto.randomUUID()
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
    await asking
    return sent.yes
  }
  /** The way to pay picked, by its key; none goes back to the ways. */
  const pick = (way: string | undefined) => { choice.value = way }
  return { pay, pick }
}

/** Ending a sale before it is paid: cancelled, or, once part is paid, what was taken given back. */
export function useTillStopping(o: TillSaleOptions, ends: TillEnds) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { sale, taking } = o.state
  const { money } = o.money
  /** Cancels the sale being taken; `empty` takes what was in the panels away with it. */
  async function cancel(empty: boolean) {
    if (!sale.value) return
    taking.value = true
    try {
      await $api(`/api/payments/intents/${sale.value.intentId}/cancel` as string, { method: 'POST', body: {} })
      if (empty) o.basket.emptyPanels()
      ends.ended()
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
  }
  // Paid in part, then the customer left (BO-35): each payment goes back the way it came. The seller
  // hands back cash and refunds on a standalone machine before confirming; a card the site took goes back by itself.
  async function giveBack() {
    if (!sale.value) return
    taking.value = true
    try {
      const out = await $api<{ handedBack: { amountMinor: number }[], sent: { amountMinor: number }[], unconfirmed: number }>(`/api/payments/intents/${sale.value.intentId}/give-back` as string, { method: 'POST', body: {} })
      const sum = (list: { amountMinor: number }[]) => list.reduce((total, l) => total + l.amountMinor, 0)
      const said = [
        out.handedBack.length ? t('payments.screens.till.given-back-by-hand', { amount: money(sum(out.handedBack)) }) : '',
        out.sent.length ? t('payments.screens.till.given-back-to-card', { amount: money(sum(out.sent)) }) : '',
        out.unconfirmed ? t('payments.screens.till.given-back-unconfirmed') : '',
      ].filter(Boolean).join(' ')
      ends.reset()
      ends.afterSale()
      o.basket.emptyPanels()
      toast.add({ id: TILL_TOAST, title: t('payments.screens.till.given-back'), description: said || undefined, color: 'success' })
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
  }
  return { cancel, giveBack }
}

/** A sale shared between linked tills: taken up from the device taking it, or left to that device. */
export function useTillShared(o: TillSaleOptions, ends: TillEnds, resume: (intentId: string, said: string) => Promise<void>) {
  const { sale, saleBy } = o.state
  /** Takes up a sale another device is taking, with its lines as they were; `by` is null for this device's own. */
  async function takeUp(theirs: { intentId: string, by: string | null, held: ReceiptGroup[], splitting: boolean }) {
    saleBy.value = theirs.by
    o.basket.held.value = theirs.held
    o.split.splitting.value = theirs.splitting
    await resume(theirs.intentId, 'linked')
  }
  /** Lets go of the sale here without ending it: it stays with the till that is taking it. */
  const letGo = () => { if (sale.value) ends.reset() }
  return { takeUp, letGo }
}
