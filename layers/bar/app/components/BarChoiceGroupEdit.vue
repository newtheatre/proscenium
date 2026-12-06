<!-- A choice group, new or changed. The kind of list is fixed once made; saving a change offers Undo,
     which puts back what it was. Open while `target` is set; its `group` is absent for a new one. -->
<script setup lang="ts">
import { groupInput, groupPatch } from '../../server/input'
import type { ChoiceGroup, ChoiceOption, ChoiceSource, MixerPricing } from '../composables/useBarChoices'

const target = defineModel<{ group?: ChoiceGroup } | null>('target', { required: true })
const props = defineProps<{ mixers: { key: string, label: string }[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const sourceItems = computed(() => (['options', 'mixers'] as const).map(s => ({ value: s, label: t(`bar.screens.choices.sources.${s}`), description: t(`bar.screens.choices.sources.${s}-help`) })))
const pricingItems = computed(() => (['included', 'fixed', 'own_price'] as const).map(p => ({ value: p, label: t(`bar.screens.choices.pricing.${p}`) })))
const group = ref<{ id: string | null, name: string, source: ChoiceSource, required: boolean, maxPicks: number, defaultKey: string, mixerPricing: MixerPricing, mixerFixedMinor: number | null, options: ChoiceOption[] } | null>(null)
watch(target, (now) => {
  const g = now?.group
  refusal.value = null
  if (!now) group.value = null
  else if (g) group.value = { id: g.id, name: g.name, source: g.source, required: g.required, maxPicks: g.maxPicks, defaultKey: g.defaultKey ?? 'none', mixerPricing: g.mixerPricing ?? 'included', mixerFixedMinor: g.mixerFixedMinor, options: g.options }
  else group.value = { id: null, name: '', source: 'options', required: true, maxPicks: 1, defaultKey: 'none', mixerPricing: 'included', mixerFixedMinor: null, options: [] }
}, { immediate: true })
// The usual pick: one of its options, or for a new Mixer choice one of the drinks that can be mixers.
const defaultItems = computed(() => {
  const g = group.value
  const options = g?.id ? g.options : g?.source === 'mixers' ? props.mixers : []
  return [{ value: 'none', label: t('bar.screens.choices.no-usual') }, ...options.map(o => ({ value: o.key, label: o.label }))]
})
const groupBody = () => {
  const g = group.value!
  const mixer = g.source === 'mixers' ? { mixerPricing: g.mixerPricing, mixerFixedMinor: g.mixerPricing === 'fixed' ? g.mixerFixedMinor : null } : {}
  const body = { name: g.name, required: g.required, maxPicks: g.maxPicks, ...mixer }
  const defaultKey = g.defaultKey === 'none' ? null : g.defaultKey
  return g.id ? { ...body, defaultKey } : { ...body, source: g.source, ...(g.source === 'mixers' ? { defaultKey } : {}) }
}
// A fixed mixer price needs its amount, which the schema cannot say on its own.
function validate(): FieldError[] {
  const g = group.value!
  return [
    ...bodyErrors(g.id ? groupPatch : groupInput, groupBody()),
    ...needs({ mixerFixedMinor: g.source === 'mixers' && g.mixerPricing === 'fixed' ? g.mixerFixedMinor : true }),
  ]
}
async function changed(id: string, was: ChoiceGroup | undefined) {
  await $api(`/api/bar/choices/${id}` as string, { method: 'PATCH', body: groupBody() })
  offer(t('bar.screens.choices.saved'), was && (async () => {
    await $api(`/api/bar/choices/${id}` as string, { method: 'PATCH', body: { name: was.name, required: was.required, maxPicks: was.maxPicks, defaultKey: was.defaultKey, ...(was.source === 'mixers' ? { mixerPricing: was.mixerPricing, mixerFixedMinor: was.mixerFixedMinor } : {}) } })
    await props.refresh()
  }))
}
async function save() {
  const g = group.value!
  refusal.value = null
  try {
    if (g.id) await changed(g.id, target.value?.group)
    else {
      await $api('/api/bar/choices', { method: 'POST', body: groupBody() })
      toast.add({ title: t('bar.screens.choices.saved'), color: 'success' })
    }
    target.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    :open="!!target"
    :title="group?.id ? t('bar.screens.choices.edit') : t('bar.screens.choices.new')"
    @update:open="v => { if (!v) target = null }"
  >
    <template #body>
      <UForm
        v-if="group"
        id="bar-choice"
        ref="formEl"
        novalidate
        :state="group"
        :validate="validate"
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.choices.name')"
          :help="t('bar.screens.choices.name-help')"
          name="name"
          required
        >
          <UInput v-model="group.name" />
        </UFormField>
        <UFormField
          v-if="!group.id"
          :label="t('bar.screens.choices.source')"
          name="source"
        >
          <URadioGroup
            v-model="group.source"
            :items="sourceItems"
          />
        </UFormField>
        <UCheckbox
          v-model="group.required"
          :label="t('bar.screens.choices.required-tick')"
          :description="t('bar.screens.choices.required-help')"
        />
        <UFormField
          :label="t('bar.screens.choices.max-picks')"
          :help="t('bar.screens.choices.max-picks-help')"
          name="maxPicks"
        >
          <FieldNumber
            v-model="group.maxPicks"
            :min="1"
            :max="10"
          />
        </UFormField>
        <UFormField
          v-if="defaultItems.length > 1"
          :label="t('bar.screens.choices.default')"
          :help="t('bar.screens.choices.default-help')"
          name="defaultKey"
        >
          <USelectMenu
            v-model="group.defaultKey"
            :items="defaultItems"
            value-key="value"
          />
        </UFormField>
        <template v-if="group.source === 'mixers'">
          <UFormField
            :label="t('bar.screens.choices.mixer-price')"
            name="mixerPricing"
          >
            <USelect
              v-model="group.mixerPricing"
              :items="pricingItems"
            />
          </UFormField>
          <UFormField
            v-if="group.mixerPricing === 'fixed'"
            :label="t('bar.screens.choices.fixed-amount')"
            name="mixerFixedMinor"
            required
          >
            <FieldMoney v-model="group.mixerFixedMinor" />
          </UFormField>
        </template>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-choice"
        :loading="formEl?.loading"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
