<!-- An area's tabs (UI-42): the console entries that share one sidebar entry, as links in a bar
     under the page's navbar, each with its count. On a phone the bar scrolls sideways. A page below
     a tab (a record) draws no bar: its trail leads back. -->
<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import type { NavArea, NavItem } from '../../shared/navigation'

const props = defineProps<{ area: NavArea, tabs: NavItem[], current?: string }>()
const { t } = useT()

const items = computed<NavigationMenuItem[]>(() => props.tabs.map(tab => ({
  label: t(tab.label),
  to: tab.to,
  active: tab.id === props.current,
  badge: tab.count || undefined,
})))
</script>

<template>
  <UDashboardToolbar :ui="{ root: 'overflow-x-auto py-0 print:hidden' }">
    <UNavigationMenu
      :items="items"
      orientation="horizontal"
      highlight
      :aria-label="t(area.label)"
      class="-mx-2.5 min-w-max flex-1"
    />
  </UDashboardToolbar>
</template>
