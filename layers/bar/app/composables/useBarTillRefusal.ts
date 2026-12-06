// A refusal at the bar till: from the age question (the product that raised it) or from the toolbar,
// with or without anything in the sale. The reason pressed records it at once (BarTillRefusal).
import type { Refused } from './useBarTillBasket'
import type { Entry, Item, Menu } from './useBarTillCatalogue'
import type { BarTillSale } from './useBarTillSale'

export interface Refusing { entry: Entry | null, scope: 'restricted' | 'all', description: string, from: 'prompt' | 'panel', pending: { entry: Entry | null, quantity: number } | null }

interface RefusalOptions {
  menu: Ref<Menu | null>
  sale: BarTillSale
  // A refusal stands for the customer until the seller starts a new one (or their sale is paid): while it
  // does, nothing age-restricted can be added, so the question cannot be answered the other way a moment later.
  refused: Ref<Refused | null>
  reasons: Ref<{ value: string, label: string }[]>
  label: (i: Item) => string
}

export function useBarTillRefusal({ menu, sale, refused, reasons, label }: RefusalOptions) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const { lines, restricted, prompt } = sale
  const refusing = ref<Refusing | null>(null)
  const problem = ref<ReturnType<typeof toRefusal> | null>(null)
  const saving = ref(false)
  const describe = (text: string) => menu.value?.ageCheck.description && text.trim() ? text.trim() : null
  const restrictedNames = computed(() => [...new Set([refusing.value?.entry, ...lines.value].flatMap(e => e?.restricted ? [label(e.item)] : []))].join(', '))
  // The choice of what is refused is offered when the sale holds something that would carry on.
  const scoped = computed(() => lines.value.length > 0 && (restricted.value || !!refusing.value?.entry?.restricted))

  function refuseFromPrompt() {
    const p = prompt.value
    prompt.value = null
    refusing.value = { entry: p?.entry ?? lines.value.find(l => l.restricted) ?? null, scope: 'restricted', description: '', from: 'prompt', pending: p }
    problem.value = null
  }
  function refuseFromPanel() {
    // Only an age-restricted line is recorded as the product refused: a sale of soft drinks refused
    // whole names no product.
    const first = lines.value.find(l => l.restricted) ?? null
    refusing.value = { entry: first, scope: first ? 'restricted' : 'all', description: '', from: 'panel', pending: null }
    problem.value = null
  }
  function backToPrompt() {
    const r = refusing.value
    refusing.value = null
    if (r?.pending) prompt.value = r.pending
  }
  // Only the restricted lines: the rest of the sale carries on, and the register ties the refusal to
  // it by the basket's key. The whole sale: nothing carries on, so there is nothing to tie it to.
  function recorded(carriesOn: boolean) {
    if (carriesOn) {
      sale.basket.value = new Map([...sale.basket.value].filter(([, e]) => !e.restricted))
      sale.forgetAnswer()
      sale.send()
    }
    else if (lines.value.length) {
      // Refusing the whole sale empties it, and the next basket is a new one.
      sale.clear()
      sale.clientKey.value = crypto.randomUUID()
    }
  }
  async function refuse(reasonTermId: string) {
    const r = refusing.value
    if (!r || !menu.value) return
    const carriesOn = scoped.value && r.scope === 'restricted'
    saving.value = true
    problem.value = null
    try {
      await $api('/api/bar/age-checks/refusals', {
        method: 'POST',
        body: {
          outletId: menu.value.outletId,
          variantId: r.entry?.restricted ? r.entry.item.variantId : null,
          reasonTermId,
          description: describe(r.description),
          ...(carriesOn ? { basketKey: sale.clientKey.value } : {}),
          ...(menu.value.ageCheck.refusalScope && lines.value.length ? { scope: carriesOn ? 'restricted' : 'all' } : {}),
        },
      })
      refusing.value = null
      sale.last.value = null
      refused.value = { at: Date.now(), reason: reasons.value.find(x => x.value === reasonTermId)?.label ?? '' }
      recorded(carriesOn)
      toast.add({ id: 'bar-till', title: t('bar.desk.refusal-recorded'), description: carriesOn ? t('bar.desk.refusal-carries-on') : undefined, color: 'success' })
    }
    catch (e) {
      problem.value = toRefusal(e)
    }
    finally {
      saving.value = false
    }
  }
  return { refusing, problem, saving, restrictedNames, scoped, refuseFromPrompt, refuseFromPanel, backToPrompt, refuse }
}
