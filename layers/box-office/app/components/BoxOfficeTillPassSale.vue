<!-- Selling a new pass at the till (BO-64): which pass and price, who holds it, and whether its first
     entry is tonight. A price only some people may have asks there and then who qualifies (Matt,
     19 November): the person found and checked, or their reference typed. Tickets the holder already
     has for shows it covers are offered for it to cover. Add to sale says what is missing. -->
<script setup lang="ts">
import type { Buyer } from './BoxOfficeBuyerPicker.vue'
import type { Holder } from './BoxOfficeHolderPicker.vue'
import type { CoverChoice } from './BoxOfficePassCoverList.vue'
import type { TillOnSale, TillPassBuy } from './BoxOfficeTillPasses.vue'

const props = defineProps<{
  performanceId: string
  locked: boolean
  onSale: TillOnSale[]
  refusal: ReturnType<typeof toRefusal> | null
  /** Sold on its own to a booking's buyer, whose tickets it then covers. */
  upgrading: boolean
  /** The pass and price to start with (`${typeId} ${priceId}`), as for a swap. */
  initial?: string
  /** The holder to start with, as for an upgrade. */
  initialHolder?: Buyer
  /** Amounts in the theatre's currency, from the panel (this part opens after the page has loaded). */
  money: (minor: number) => string
}>()
/** The pass to add to the sale; Cancel closes this without one. */
const emit = defineEmits<{ add: [buy: TillPassBuy], close: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()

const chosen = ref<string | undefined>(undefined)
const holder = ref<Buyer | undefined>(props.initialHolder)
// For a price only some people may have: the holder found and checked, or their reference typed.
const qualified = ref<Holder | undefined>(undefined)
const reference = ref('')
const entry = ref(!props.upgrading)
const options = computed(() => props.onSale.flatMap(type => type.prices.map(price => ({
  value: `${type.id} ${price.id}`,
  label: t('box-office.screens.panel.pass.option', { name: type.name, price: price.name, amount: props.money(price.amountMinor) }),
  description: price.restricted ? price.proofNote ?? undefined : undefined,
}))))
watch(options, (now) => {
  if (chosen.value) return
  if (props.initial) chosen.value = props.initial
  else if (now.length === 1) chosen.value = now[0]!.value
}, { immediate: true })
const choice = computed(() => {
  const [typeId, priceId] = (chosen.value ?? '').split(' ')
  const type = props.onSale.find(x => x.id === typeId)
  const price = type?.prices.find(p => p.id === priceId)
  return type && price ? { type, price } : null
})
// A pass in one person's name needs them named; an open one may be anyone's.
const needsHolder = computed(() => !!choice.value && (choice.value.type.holder === 'named' || (choice.value.type.holder === 'auto' && choice.value.price.restricted)))
// An upgrade is sold on its own: tonight's ticket is already theirs, and becomes one of its entries.
watch(choice, (c) => {
  entry.value = !props.upgrading && !!c?.type.covers
  qualified.value = undefined
  reference.value = ''
})
const restricted = computed(() => !!choice.value?.price.restricted)
// A price only some people may have needs someone who qualifies, or their reference; a pass in one
// person's name needs them named; an open one may be anyone's.
const ready = computed(() => !!choice.value && (restricted.value ? !!qualified.value || !!reference.value.trim() : !needsHolder.value || !!holder.value))
// What Add to sale still needs, said beside each field rather than by greying the button out.
const missing = () => needs({
  pass: choice.value,
  qualified: restricted.value ? qualified.value ?? reference.value : true,
  holder: !restricted.value && needsHolder.value ? holder.value : true,
})
// Tickets the person found already has for other shows this pass covers, ticked to begin with (Matt, 19 November).
const holderAccount = computed(() => restricted.value ? qualified.value?.accountId : holder.value && 'accountId' in holder.value ? holder.value.accountId : undefined)
const coverChoices = ref<{ choices: CoverChoice[], others: number }>({ choices: [], others: 0 })
const cover = ref<string[]>([])
watch([choice, holderAccount, entry], async () => {
  const c = choice.value
  const accountId = holderAccount.value
  coverChoices.value = { choices: [], others: 0 }
  cover.value = []
  if (!c || !accountId) return
  const found = await $api<{ choices: CoverChoice[], others: number }>('/api/box-office/desk/covers', { query: { performanceId: props.performanceId, passTypeId: c.type.id, passPriceId: c.price.id, accountId, entry: String(entry.value && c.type.covers) } }).catch(() => ({ choices: [], others: 0 }))
  if (choice.value !== c || holderAccount.value !== accountId) return
  coverChoices.value = found
  cover.value = found.choices.filter(x => !x.ask).map(x => x.lineId)
})
function addSale() {
  const c = choice.value
  if (!c || !ready.value) return
  const typed = restricted.value && !qualified.value ? reference.value.trim() : ''
  const who: Buyer | undefined = restricted.value ? (qualified.value ? { accountId: qualified.value.accountId, label: qualified.value.label } : holder.value) : holder.value
  const covered = coverChoices.value.choices.filter(x => x.paid && cover.value.includes(x.lineId)).reduce((sum, x) => sum + x.amountMinor, 0)
  emit('add', { passTypeId: c.type.id, passPriceId: c.price.id, name: c.type.name, priceName: c.price.name, amountMinor: c.price.amountMinor - covered, entry: entry.value && c.type.covers, ...(who ? { holder: who } : {}), ...(typed ? { reference: typed } : {}), ...(cover.value.length ? { cover: cover.value } : {}) })
}
const buyerLabel = (b: Buyer | undefined) => (!b ? t('box-office.screens.panel.pass.no-holder') : 'email' in b ? b.email : b.label)
</script>

<template>
  <UForm
    class="space-y-3 rounded-lg border border-default p-3"
    :validate="missing"
    novalidate
    @submit="addSale"
  >
    <h4 class="text-sm font-medium">
      {{ t(upgrading ? 'box-office.screens.panel.upgrade' : 'box-office.screens.panel.pass.sell') }}
    </h4>
    <p
      v-if="upgrading"
      class="text-sm text-muted"
    >
      {{ t('box-office.screens.panel.upgrade-help') }}
    </p>
    <RefusalNotice :refusal="refusal" />
    <p
      v-if="!refusal && !options.length"
      class="text-sm text-muted"
    >
      {{ t('box-office.screens.panel.pass.none-on-sale') }}
    </p>
    <template v-else-if="options.length">
      <UFormField
        name="pass"
        :label="t('box-office.screens.panel.pass.which')"
      >
        <USelect
          v-model="chosen"
          :items="options"
          :placeholder="t('box-office.screens.panel.pass.which-placeholder')"
          class="min-w-64"
        />
      </UFormField>
      <UFormField
        v-if="choice && restricted"
        name="qualified"
      >
        <BoxOfficeHolderPicker
          v-if="!reference.trim()"
          v-model="qualified"
          :performance-id="performanceId"
          :pass-price-id="choice.price.id"
          :label="t('box-office.screens.panel.pass.qualifies', { price: choice.price.name })"
          :disabled="locked"
        />
        <UInput
          v-if="choice.price.reference && !qualified"
          v-model="reference"
          :aria-label="choice.price.reference.field ?? choice.price.reference.label"
          :placeholder="t('box-office.screens.panel.holder.or-reference', { label: choice.price.reference.field ?? choice.price.reference.label })"
          :disabled="locked"
          autocomplete="off"
          maxlength="64"
          class="mt-2 block w-64"
        />
      </UFormField>
      <UFormField
        v-if="choice && restricted && !qualified && reference.trim()"
        :label="t('box-office.screens.panel.pass.holder')"
        :help="t('box-office.screens.panel.pass.holder-reference')"
      >
        <BoxOfficeBuyerPicker
          v-model="holder"
          :domains="[]"
          :placeholder="t('box-office.screens.panel.pass.holder-placeholder')"
        />
      </UFormField>
      <UFormField
        v-else-if="!restricted"
        name="holder"
        :label="t('box-office.screens.panel.pass.holder')"
        :help="needsHolder ? t('box-office.screens.panel.pass.holder-needed') : t('box-office.screens.panel.pass.holder-help')"
      >
        <BoxOfficeBuyerPicker
          v-model="holder"
          :domains="[]"
          :placeholder="t('box-office.screens.panel.pass.holder-placeholder')"
        />
      </UFormField>
      <div
        v-if="coverChoices.choices.length"
        class="space-y-2"
      >
        <p class="text-sm font-medium">
          {{ t('box-office.covers.till.sell-title', { holder: buyerLabel(restricted ? (qualified ? { accountId: qualified.accountId, label: qualified.label } : holder) : holder) }) }}
        </p>
        <BoxOfficePassCoverList
          v-model="cover"
          :choices="coverChoices.choices"
          :others="coverChoices.others"
          staff
        />
      </div>
      <UCheckbox
        v-model="entry"
        :disabled="!choice?.type.covers"
        :label="t('box-office.screens.panel.pass.entry-tonight')"
        :description="choice && !choice.type.covers ? t('box-office.screens.panel.pass.not-tonight') : undefined"
      />
    </template>
    <div class="flex flex-wrap gap-2">
      <UButton
        type="submit"
        :label="t('box-office.screens.panel.pass.add-sale')"
        :disabled="!options.length"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('core.form.cancel')"
        @click="emit('close')"
      />
    </div>
  </UForm>
</template>
