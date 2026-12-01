<!-- Bar tabs in the till's bar panel (BAR-24, BAR-25): the tabs open at this outlet, each with what it
     owes. With drinks in the sale, "Add to tab" instead of taking payment, and a tab can be opened under
     a name and charged at once; with none, "Settle", which puts the tab on the till's receipt to pay
     whole. Shown while tabs are on, to anyone who may sell here; adding and opening need bar.tab.open. -->
<script setup lang="ts">
import { openTabInput } from '../../server/input'

interface Tab { id: string, name: string | null, state: string, totalMinor: number, limitMinor: number | null, sales: number }
interface Tabs { enabled: boolean, mayOpen: boolean, tabs: Tab[] }

const props = defineProps<{ outletId: string, basket: Record<string, unknown> | null, totalMinor: number, locked: boolean, needsAge: boolean, large?: boolean }>()
const emit = defineEmits<{
  /** The basket went on a tab: the panel starts a new one. */
  charged: []
  /** The basket needs its age check answered before it can go on a tab. */
  askAge: []
  /** Pay this tab: the panel puts it on the till's receipt instead of a basket. */
  settle: [{ id: string, name: string | null, totalMinor: number }]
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

const shown = computed(() => !!data.value?.enabled && (data.value.mayOpen || data.value.tabs.length > 0))
const adding = computed(() => !!props.basket && props.totalMinor > 0)
const owes = (tab: Tab) => tab.limitMinor ? t('bar.tabs.owes', { total: money(tab.totalMinor), limit: money(tab.limitMinor) }) : money(tab.totalMinor)
const full = (tab: Tab) => tab.state !== 'open' || (tab.limitMinor !== null && tab.totalMinor + props.totalMinor > tab.limitMinor)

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
function settle(tab: Tab) {
  open.value = false
  emit('settle', { id: tab.id, name: tab.name, totalMinor: tab.totalMinor })
}
const openTab = () => run(async () => {
  const typed = name.value.trim()
  const made = await $api<{ id: string }>('/api/bar/tabs', { method: 'POST', body: { outletId: props.outletId, name: typed } })
  name.value = ''
  if (adding.value) return await charge({ id: made.id, name: typed })
  toast.add({ title: t('bar.tabs.opened', { name: typed }), color: 'success', icon: 'i-lucide-notebook-pen' })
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
    :description="adding ? t('bar.tabs.add-help', { total: money(totalMinor) }) : t('bar.tabs.browse-help')"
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
          <li
            v-for="tab in data.tabs"
            :key="tab.id"
            class="flex items-center gap-3 py-2"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">
                {{ tab.name }}
              </p>
              <p class="text-sm text-muted tabular-nums">
                {{ owes(tab) }}
              </p>
            </div>
            <UButton
              v-if="adding && data.mayOpen"
              :label="t('bar.tabs.add-to', { total: money(totalMinor) })"
              :size="large ? 'xl' : 'md'"
              :disabled="busy || full(tab)"
              @click="chargeTo(tab)"
            />
            <UButton
              v-else-if="!adding"
              color="neutral"
              variant="outline"
              :label="tab.state === 'open' ? t('bar.tabs.settle', { total: money(tab.totalMinor) }) : t('bar.tabs.being-paid')"
              :size="large ? 'xl' : 'md'"
              :disabled="tab.state !== 'open' || tab.totalMinor === 0"
              @click="settle(tab)"
            />
          </li>
        </ul>
        <UForm
          v-if="data?.mayOpen"
          novalidate
          :state="{ name }"
          :validate="() => bodyErrors(openTabInput, { outletId, name })"
          class="flex items-end gap-2"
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
          <UButton
            type="submit"
            color="neutral"
            variant="outline"
            :loading="busy"
            :disabled="!name.trim()"
            :label="adding ? t('bar.tabs.new.open-and-add', { total: money(totalMinor) }) : t('bar.tabs.new.open')"
          />
        </UForm>
      </div>
    </template>
  </UModal>
</template>
