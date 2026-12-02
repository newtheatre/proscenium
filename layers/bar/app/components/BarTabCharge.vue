<!-- Bar tabs in the till's bar panel (BAR-24, BAR-25): the tabs open at this outlet, each with what it
     owes. With drinks in the sale, "Add to tab" instead of taking payment, and a tab can be opened under
     a name and charged at once; with none, "Settle", which puts the tab on the till's receipt to pay
     whole. Shown while tabs are on, to anyone who may sell here; adding and opening need bar.tab.open.
     With tabs switched off, shown to settle the tabs still open while the sale is empty (ruling 15). -->
<script setup lang="ts">
import { openTabInput } from '../../server/input'
import type { TillTab as Tab } from './BarTabRow.vue'

interface Tabs { enabled: boolean, settleOnly: boolean, mayOpen: boolean, mayPick: boolean, tabs: Tab[] }

const props = defineProps<{ outletId: string, basket: Record<string, unknown> | null, totalMinor: number, locked: boolean, needsAge: boolean, large?: boolean }>()
const emit = defineEmits<{
  /** The basket went on a tab: the panel starts a new one. */
  charged: []
  /** The basket needs its age check answered before it can go on a tab. */
  askAge: []
  /** Pay this tab: the panel puts it on the till's receipt instead of a basket. */
  settle: [{ id: string, kind: 'staff' | 'floating', name: string | null, totalMinor: number }]
}>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()
const toast = useToast()

const open = ref(false)
const data = ref<Tabs | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const name = ref('')
// Where the tab's receipt goes once it is paid (BAR-28); optional.
const email = ref('')
const typedEmail = () => email.value.trim() || undefined

async function load() {
  try {
    data.value = await $api<Tabs>('/api/bar/tabs', { query: { outlet: props.outletId } })
  }
  catch (e) {
    data.value = null
    refusal.value = toRefusal(e)
  }
}
watch(() => props.outletId, load, { immediate: true })
watch(open, (v) => {
  refusal.value = null
  if (v) void load()
})

const adding = computed(() => !!props.basket && props.totalMinor > 0)
const shown = computed(() => !!data.value?.enabled || (!!data.value?.settleOnly && !adding.value))

async function charge(tab: { id: string, name: string | null }) {
  if (props.needsAge) {
    open.value = false
    return emit('askAge')
  }
  const answer = await $api<{ totalMinor: number }>(`/api/bar/tabs/${tab.id}/charge`, { method: 'POST', body: props.basket })
  toast.add({ title: t('bar.tabs.added', { name: tab.name ?? '', total: money(answer.totalMinor) }), color: 'success', icon: 'i-lucide-notebook-pen' })
  open.value = false
  emit('charged')
}

async function run(work: () => Promise<void>) {
  busy.value = true
  refusal.value = null
  try {
    await work()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    await load()
  }
  finally {
    busy.value = false
  }
}

const chargeTo = (tab: Tab) => run(() => charge(tab))
const startFor = (person: { accountId: string, name: string }) => run(async () => {
  const made = await $api<{ id: string }>('/api/bar/tabs/staff', { method: 'POST', body: { accountId: person.accountId } })
  await charge({ id: made.id, name: person.name })
})
function settle(tab: Tab) {
  open.value = false
  emit('settle', { id: tab.id, kind: tab.kind, name: tab.name, totalMinor: tab.totalMinor })
}
// "Open and add" is one request, so a refused charge opens no tab (ruling 16).
const openTab = () => run(async () => {
  if (adding.value && props.needsAge) {
    open.value = false
    return emit('askAge')
  }
  const typed = name.value.trim()
  const made = await $api<{ id: string, totalMinor?: number }>('/api/bar/tabs', { method: 'POST', body: { outletId: props.outletId, name: typed, email: typedEmail(), ...(adding.value ? { basket: props.basket } : {}) } })
  name.value = ''
  email.value = ''
  if (made.totalMinor !== undefined) {
    toast.add({ title: t('bar.tabs.added', { name: typed, total: money(made.totalMinor) }), color: 'success', icon: 'i-lucide-notebook-pen' })
    open.value = false
    return emit('charged')
  }
  toast.add({ title: t('bar.tabs.opened', { name: typed }), color: 'success', icon: 'i-lucide-notebook-pen' })
  await load()
})
const closeEmpty = (tab: Tab) => run(async () => {
  await $api(`/api/bar/tabs/${tab.id}/close`, { method: 'POST', body: {} })
  toast.add({ title: t('bar.tabs.closed', { name: tab.name ?? '' }), color: 'success', icon: 'i-lucide-notebook-pen' })
  await load()
})
</script>

<template>
  <UButton
    v-if="shown"
    color="neutral"
    variant="ghost"
    icon="i-lucide-notebook-pen"
    :ui="{ label: 'max-sm:sr-only' }"
    :label="adding ? t('bar.tabs.add-button') : t('bar.tabs.button')"
    :disabled="locked"
    @click="open = true"
  />
  <UModal
    v-model:open="open"
    :title="t('bar.tabs.title')"
    :description="data?.settleOnly ? t('bar.tabs.settle-only-help') : adding ? t('bar.tabs.add-help', { total: money(totalMinor) }) : t('bar.tabs.browse-help')"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="!data?.tabs.length"
          class="text-sm text-muted"
        >
          {{ t('bar.tabs.empty') }}
        </p>
        <ul
          v-else
          class="divide-y divide-default"
        >
          <BarTabRow
            v-for="tab in data.tabs"
            :key="tab.id"
            :tab="tab"
            :total-minor="totalMinor"
            :adding="adding"
            :may-add="data.mayOpen"
            :busy="busy"
            :large="large"
            @add="chargeTo"
            @settle="settle"
            @close="closeEmpty"
          />
        </ul>
        <UForm
          v-if="data?.mayOpen"
          novalidate
          :state="{ name, email }"
          :validate="() => bodyErrors(openTabInput, { outletId, name, email: typedEmail() })"
          class="flex flex-wrap items-end gap-2"
          @submit="openTab"
        >
          <UFormField
            :label="t('bar.tabs.new.label')"
            name="name"
            class="min-w-0 flex-1"
          >
            <UInput
              v-model="name"
              :placeholder="t('bar.tabs.new.placeholder')"
            />
          </UFormField>
          <UFormField
            :label="t('bar.tabs.receipt.label')"
            name="email"
            class="min-w-0 flex-1"
          >
            <UInput
              v-model="email"
              type="email"
              autocomplete="off"
              :placeholder="t('bar.tabs.receipt.placeholder')"
            />
          </UFormField>
          <UButton
            type="submit"
            color="neutral"
            variant="outline"
            :loading="busy"
            :disabled="!name.trim()"
            :label="adding ? t('bar.tabs.new.open-and-add', { total: money(totalMinor) }) : t('bar.tabs.new.open')"
          />
        </UForm>
        <BarStaffTabs
          v-if="data"
          :total-minor="totalMinor"
          :adding="adding"
          :may-add="data.mayOpen"
          :may-pick="data.mayPick"
          :busy="busy"
          :large="large"
          @add="chargeTo"
          @settle="settle"
          @start="startFor"
        />
      </div>
    </template>
  </UModal>
</template>
