<!-- "Staff tabs" in the till's tabs sheet (part 6): open staff tabs found by the name the bar holds on
     them, never by account. With drinks in the sale, someone who may search people can start the tab
     of a holder who has none with the core's person picker; it opens on that first charge. -->
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import type { TillTab } from './BarTabRow.vue'

defineProps<{ totalMinor: number, adding: boolean, mayAdd: boolean, mayPick: boolean, busy: boolean, large?: boolean }>()
const emit = defineEmits<{ add: [tab: TillTab], settle: [tab: TillTab], start: [person: { accountId: string, name: string }] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const words = ref('')
const found = ref<TillTab[]>([])
const person = ref<string | undefined>()
watchDebounced(words, async (v) => {
  found.value = v.trim().length < 2 ? [] : (await $api<{ tabs: TillTab[] }>('/api/bar/tabs/staff', { query: { q: v.trim() } })).tabs
}, { debounce: 250 })
function start(picked: { id: string, name: string | null, label: string } | undefined) {
  if (!picked) return
  person.value = undefined
  emit('start', { accountId: picked.id, name: picked.name ?? picked.label })
}
</script>

<template>
  <div class="space-y-2">
    <p class="text-sm font-medium">
      {{ t('bar.tabs.staff.title') }}
    </p>
    <UInput
      v-model="words"
      icon="i-lucide-search"
      :placeholder="t('bar.tabs.staff.find')"
      :aria-label="t('bar.tabs.staff.find')"
    />
    <ul
      v-if="found.length"
      class="divide-y divide-default"
    >
      <BarTabRow
        v-for="tab in found"
        :key="tab.id"
        :tab="tab"
        :total-minor="totalMinor"
        :adding="adding"
        :may-add="mayAdd"
        :busy="busy"
        :large="large"
        @add="emit('add', $event)"
        @settle="emit('settle', $event)"
      />
    </ul>
    <UFormField
      v-if="adding && mayAdd && mayPick"
      :label="t('bar.tabs.staff.start')"
      :help="t('bar.tabs.staff.start-help')"
    >
      <PersonPicker
        v-model="person"
        :disabled="busy"
        @picked="start"
      />
    </UFormField>
  </div>
</template>
