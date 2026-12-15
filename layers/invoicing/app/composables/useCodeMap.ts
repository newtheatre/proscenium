// An export profile's code map (E-06, E-14): every ledger account by module, those with entries and no
// code first; a draft code per account and kind of posting, each saved on its own and audited.
export interface ProfileCode { postingKind: string | null, code: string | null, codeName: string }
export interface ProfileAccount { id: string, code: string, name: string, kind: string, module: string, used: boolean, money: boolean, codes: ProfileCode[] }
export const POSTING_KINDS = ['sale', 'refund', 'fee', 'payout', 'recognition', 'transfer', 'cash_variance', 'unfulfilled', 'correction', 'opening'] as const

const codeOf = (a: ProfileAccount) => a.codes.find(c => c.postingKind === null)
/** Accounts that have entries and no code, which an export files under the unmapped code. */
export const unmappedOf = (accounts: ProfileAccount[]) => accounts.filter(a => a.used && !codeOf(a)?.code)

export function useCodeMap(profileId: () => string, accounts: () => ProfileAccount[], saved: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()

  const groups = computed(() => {
    const by = new Map<string, ProfileAccount[]>()
    for (const a of accounts()) by.set(a.module, [...(by.get(a.module) ?? []), a])
    for (const list of by.values()) list.sort((x, y) => Number(!!codeOf(x)?.code || !x.used) - Number(!!codeOf(y)?.code || !y.used) || x.code.localeCompare(y.code))
    return [...by].map(([module, list]) => ({ module, accounts: list }))
  })
  const drafts = reactive<Record<string, { code: string, codeName: string }>>({})
  function draftOf(accountId: string, kind: string | null) {
    const key = `${accountId}|${kind ?? ''}`
    if (!drafts[key]) {
      const c = accounts().find(a => a.id === accountId)?.codes.find(x => x.postingKind === kind)
      drafts[key] = { code: c?.code ?? '', codeName: c?.codeName ?? '' }
    }
    return drafts[key]
  }
  watch(accounts, () => {
    for (const k of Object.keys(drafts)) Reflect.deleteProperty(drafts, k)
  })
  const codeError = ref<Record<string, string>>({})
  async function saveCode(a: ProfileAccount, kind: string | null, remove = false) {
    const key = `${a.id}|${kind ?? ''}`
    const draft = draftOf(a.id, kind)
    codeError.value = { ...codeError.value, [key]: '' }
    try {
      await $api(`/api/invoicing/exports/profiles/${profileId()}/codes`, { method: 'PUT', body: { accountId: a.id, postingKind: kind, code: draft.code.trim() || null, codeName: draft.codeName.trim(), remove } })
      toast.add({ title: t(remove ? 'invoicing.screens.profile.code-removed' : 'invoicing.screens.profile.code-saved', { account: a.name }), color: 'success' })
      await saved()
    }
    catch (e) {
      codeError.value = { ...codeError.value, [key]: toRefusal(e).reason }
    }
  }
  /** Gives an account a row for one kind of posting, to be coded apart from its other entries. */
  function addKind(a: ProfileAccount, kind: string | undefined) {
    if (!kind) return
    draftOf(a.id, kind)
    a.codes.push({ postingKind: kind, code: null, codeName: '' })
  }
  const kindsLeft = (a: ProfileAccount) => POSTING_KINDS.filter(k => !a.codes.some(c => c.postingKind === k))
  return { groups, codeOf, draftOf, codeError, saveCode, addKind, kindsLeft }
}
