<!-- Adding to my own staff tab (S18, BAR-27): choose the self-service outlet (skipped when there is one,
     or the address names it), pick products with steppers, and confirm on a button naming the amount.
     Drinks that need an age check are offered only when the bar allows it, and then the holder says
     they are old enough. -->
<script setup lang="ts">
interface Item { variantId: string, product: string, variant: string, ageRestricted: boolean, amountMinor: number }
interface SelfMenu { outletId: string, priceListId: string, lists: { id: string, name: string }[], restricted: boolean, minimumAge: number, categories: { id: string, name: string, items: Item[] }[] }

const props = defineProps<{ outlets: { id: string, name: string }[], outletId?: string }>()
const emit = defineEmits<{ added: [owes: number] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()
const outlet = ref(props.outlets.some(o => o.id === props.outletId) ? props.outletId! : props.outlets.length === 1 ? props.outlets[0]!.id : undefined)
const list = ref<string | undefined>()
const menu = ref<SelfMenu | null>(null)
const counts = ref<Record<string, number>>({})
const attested = ref(false)
// Pressing Add without saying so asks for it beside the box, rather than a button that will not press.
const attestAsked = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const saving = ref(false)
let clientKey = crypto.randomUUID()

watch([outlet, list], async ([o, l]) => {
  menu.value = null
  counts.value = {}
  if (!o) return
  try {
    menu.value = await $api<SelfMenu>('/api/bar/my-tab/menu', { query: { outlet: o, list: l } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}, { immediate: true })

const items = computed(() => (menu.value?.categories ?? []).flatMap(c => c.items))
const chosen = computed(() => items.value.filter(i => (counts.value[i.variantId] ?? 0) > 0))
const total = computed(() => chosen.value.reduce((sum, i) => sum + i.amountMinor * counts.value[i.variantId]!, 0))
const needsAge = computed(() => chosen.value.some(i => i.ageRestricted))
const label = (i: Item) => i.variant === 'Each' ? i.product : `${i.product}, ${i.variant}`

async function add() {
  if (needsAge.value && !attested.value) {
    attestAsked.value = true
    return
  }
  saving.value = true
  refusal.value = null
  try {
    const basket = { outletId: outlet.value, priceListId: menu.value!.priceListId, clientKey, lines: chosen.value.map(i => ({ variantId: i.variantId, quantity: counts.value[i.variantId] })), expectedTotalMinor: total.value }
    const answer = await $api<{ totalMinor: number }>('/api/bar/my-tab/charge', { method: 'POST', body: { basket, attested: needsAge.value ? attested.value : undefined } })
    counts.value = {}
    attested.value = false
    attestAsked.value = false
    clientKey = crypto.randomUUID()
    emit('added', answer.totalMinor)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <UFormField
      v-if="outlets.length > 1"
      :label="t('bar.my-tab.outlet')"
    >
      <USelect
        v-model="outlet"
        :items="outlets.map(o => ({ value: o.id, label: o.name }))"
        :placeholder="t('bar.my-tab.choose-outlet')"
      />
    </UFormField>
    <UFormField
      v-if="menu && menu.lists.length > 1"
      :label="t('bar.my-tab.price-list')"
    >
      <USelect
        :model-value="list ?? menu.priceListId"
        :items="menu.lists.map(l => ({ value: l.id, label: l.name }))"
        @update:model-value="v => list = String(v)"
      />
    </UFormField>
    <div
      v-for="c in menu?.categories ?? []"
      :key="c.id"
      class="space-y-2"
    >
      <p class="text-sm font-medium text-muted">
        {{ c.name }}
      </p>
      <div
        v-for="i in c.items"
        :key="i.variantId"
        class="flex items-center gap-3"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate">
            {{ label(i) }}
          </p>
          <p class="text-sm text-muted tabular-nums">
            {{ money(i.amountMinor) }}
          </p>
        </div>
        <FieldNumber
          v-model="counts[i.variantId]"
          :min="0"
          :max="20"
          :aria-label="label(i)"
        />
      </div>
    </div>
    <UFormField
      v-if="needsAge"
      :error="attestAsked && !attested ? t('bar.my-tab.attest-needed') : undefined"
    >
      <UCheckbox
        v-model="attested"
        :label="t('bar.my-tab.attest', { age: menu?.minimumAge ?? 18 })"
      />
    </UFormField>
    <UButton
      v-if="menu"
      block
      size="xl"
      icon="i-lucide-notebook-pen"
      :loading="saving"
      :disabled="!total"
      :label="t('bar.my-tab.add', { total: money(total) })"
      @click="add"
    />
  </div>
</template>
