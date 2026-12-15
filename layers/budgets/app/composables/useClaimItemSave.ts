// Saving an item from the item form (BC-19). A new claim's first item makes the claim with it, in one
// request; any other item is added to or changed on its claim. The line charged is remembered in this
// browser, never on the server, so the next item starts on it while it is still offered.
const LAST_LINE = 'budgets:last-line'

export interface ItemBody {
  spentOn: string
  description: string
  supplier: string | null
  amountMinor: number | null
  lineId: string | null
  categoryId: string | null
  noReceiptReason: string | null
  taxCode?: string
  taxMinor?: number | null
}
export interface ItemTarget { claimId: string | null, itemId?: string, requestId?: string | null, key: string, remember: boolean }

/** The line this browser last charged, if it is among those offered now. */
export function lastLine(offered: readonly { id: string }[]): string | undefined {
  try {
    const kept = localStorage.getItem(LAST_LINE)
    return offered.find(l => l.id === kept)?.id
  }
  catch {
    return undefined
  }
}

function rememberLine(lineId: string | null) {
  try {
    if (lineId) localStorage.setItem(LAST_LINE, lineId)
  }
  catch { /* A browser that keeps nothing simply starts the next item with no line. */ }
}

export function useClaimItemSave() {
  const { $api } = useNuxtApp()
  return async function saveItem(to: ItemTarget, body: ItemBody): Promise<{ claimId: string, itemId: string }> {
    let saved: { claimId: string, itemId: string }
    if (!to.claimId) {
      saved = await $api<{ claimId: string, itemId: string }>('/api/budgets/claims', { method: 'POST', headers: { 'idempotency-key': to.key }, body: { requestId: to.requestId ?? null, item: body } })
    }
    else if (to.itemId) {
      await $api(`/api/budgets/claims/${to.claimId}/items/${to.itemId}` as string, { method: 'PATCH', body })
      saved = { claimId: to.claimId, itemId: to.itemId }
    }
    else {
      saved = { claimId: to.claimId, itemId: (await $api<{ itemId: string }>(`/api/budgets/claims/${to.claimId}/items` as string, { method: 'POST', body })).itemId }
    }
    if (to.remember) rememberLine(body.lineId)
    return saved
  }
}
