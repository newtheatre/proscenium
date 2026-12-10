// A record page's tabs (UI-12): the owner's, then other modules' through `core.record-tab`, with
// those that name a group drawn as sections of it (UI-46) and one that replaces an owner's tab in
// its place (UI-47). The open tab is `?tab=` in the address.
import type { Component } from 'vue'
import { arrangeRecordTabs, tabHolding, type OwnTab } from '../../shared/record-tabs'

interface Contributed { id: string, labelKey: string, component: string, count?: number, within?: string, replaces?: string }

export async function useRecordTabs(options: { recordType: string, recordId: string, own: () => OwnTab[] }) {
  const { t } = useT()
  const route = useRoute()
  const router = useRouter()
  const { recordType, recordId } = options
  const { data } = await useAPI<{ tabs: Contributed[] }>('/api/core/record-tabs', { query: { record: recordType, id: recordId }, key: `core:record-tabs:${recordType}:${recordId}`, default: () => ({ tabs: [] }) })

  // A component no one answers to is left out rather than breaking the page.
  const contributed = computed(() => (data.value?.tabs ?? []).flatMap((c) => {
    const component = resolveComponent(c.component)
    return typeof component === 'string' ? [] : [{ id: c.id, label: t(c.labelKey), count: c.count, within: c.within, replaces: c.replaces, component: component as Component }]
  }))
  const tabs = computed(() => arrangeRecordTabs(options.own(), contributed.value))
  const items = computed(() => tabs.value.map(tab => ({ label: tab.label, value: tab.id, badge: tab.count })))
  // A link that names a tab now drawn inside a group opens that group.
  const current = computed({
    get: () => tabHolding(tabs.value, route.query.tab),
    set: (value) => { void router.replace({ query: { ...route.query, tab: value } }) },
  })
  const open = computed(() => tabs.value.find(tab => tab.id === current.value))
  return { items, current, open }
}
