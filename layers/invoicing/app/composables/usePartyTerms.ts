// A party's standing terms on its own page (IE-29): loaded for the tab, edited in place and saved whole.
export interface PartyTermsForm { termsDays: number | null, standingReference: string, defaultTaxCode: string | null, defaultAccountId: string | null, sendReminders: boolean, address: string, note: string }
export interface PartyScreen { terms: PartyTermsForm, person: boolean, theatreTermsDays: number, taxCodes: { code: string, label: string, rateBp: number }[], expenseAccounts: { id: string, code: string | null, name: string }[], canChange: boolean }

export async function usePartyTerms(module: 'companies' | 'core', id: () => string) {
  const { $api } = useNuxtApp()
  const path = () => `/api/invoicing/parties/${module}/${id()}`
  const loaded = await useAPI<PartyScreen>(path, { key: `invoicing:party:${module}:${id()}` })
  const form = reactive<PartyTermsForm>({ termsDays: null, standingReference: '', defaultTaxCode: null, defaultAccountId: null, sendReminders: true, address: '', note: '' })
  watch(() => loaded.data.value?.terms, (terms) => {
    if (terms) Object.assign(form, terms)
  }, { immediate: true })
  async function save() {
    await $api(path(), { method: 'PUT', body: { ...form, address: loaded.data.value?.person ? form.address : '' } })
    await loaded.refresh()
  }
  return { ...loaded, form, save }
}
