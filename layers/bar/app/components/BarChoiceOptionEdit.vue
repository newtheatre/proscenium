<!-- An option of a hand-listed choice group, new or changed: what it adds to the price, whether it
     needs an age check, whether it is the usual pick, and the stock item it uses. -->
<script setup lang="ts">
import { optionInput } from '../../server/input'
import type { ChoiceGroup, ChoiceOption } from '../composables/useBarChoices'

const target = defineModel<{ group: ChoiceGroup, option?: ChoiceOption } | null>('target', { required: true })
const props = defineProps<{ canStock: boolean, stockItems: { id: string, name: string }[], stockOf: Record<string, string>, refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const option = ref<{ groupId: string, id: string | null, name: string, deltaMinor: number | null, ageRestricted: boolean, stockItemId: string, usual: boolean } | null>(null)
const stockChoices = computed(() => [{ value: 'none', label: t('bar.screens.choices.no-stock') }, ...props.stockItems.map(i => ({ value: i.id, label: i.name }))])
watch(target, (now) => {
  const g = now?.group
  const o = now?.option
  refusal.value = null
  if (!g) option.value = null
  else if (o) option.value = { groupId: g.id, id: o.optionId, name: o.label, deltaMinor: o.deltaMinor, ageRestricted: o.ageRestricted, stockItemId: props.stockOf[o.optionId!] ?? 'none', usual: g.defaultKey === o.key }
  else option.value = { groupId: g.id, id: null, name: '', deltaMinor: null, ageRestricted: false, stockItemId: 'none', usual: !g.options.length && g.required }
}, { immediate: true })
const optionBody = () => {
  const o = option.value!
  return { name: o.name, deltaMinor: o.deltaMinor ?? 0, ageRestricted: o.ageRestricted, ...(props.canStock ? { stockItemId: o.stockItemId === 'none' ? null : o.stockItemId } : {}) }
}
// The usual pick, ticked here rather than on the choice: set, or taken off this option.
async function setUsual(groupId: string, optionId: string, usual: boolean) {
  const usualNow = target.value?.group.defaultKey ?? null
  if (usual && usualNow !== optionId) await $api(`/api/bar/choices/${groupId}` as string, { method: 'PATCH', body: { defaultKey: optionId } })
  else if (!usual && usualNow === optionId) await $api(`/api/bar/choices/${groupId}` as string, { method: 'PATCH', body: { defaultKey: null } })
}
async function save() {
  const o = option.value!
  refusal.value = null
  const body = optionBody()
  try {
    let optionId = o.id
    if (optionId) await $api(`/api/bar/choice-options/${optionId}` as string, { method: 'PATCH', body })
    else optionId = (await $api<{ id: string }>(`/api/bar/choices/${o.groupId}/options` as string, { method: 'POST', body })).id
    await setUsual(o.groupId, optionId, o.usual)
    toast.add({ title: t('bar.screens.choices.option-saved'), color: 'success' })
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
    :title="option?.id ? t('bar.screens.choices.edit-option') : t('bar.screens.choices.add-option')"
    @update:open="v => { if (!v) target = null }"
  >
    <template #body>
      <UForm
        v-if="option"
        id="bar-choice-option"
        ref="formEl"
        novalidate
        :state="option"
        :validate="() => bodyErrors(optionInput, optionBody())"
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.choices.option-name')"
          name="name"
          required
        >
          <UInput v-model="option.name" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.choices.delta')"
          :help="t('bar.screens.choices.delta-help')"
          name="deltaMinor"
        >
          <FieldMoney v-model="option.deltaMinor" />
        </UFormField>
        <UCheckbox
          v-model="option.ageRestricted"
          :label="t('bar.screens.products.age-check')"
          :description="t('bar.screens.choices.option-age-help')"
        />
        <UCheckbox
          v-model="option.usual"
          :label="t('bar.screens.choices.usual-tick')"
          :description="t('bar.screens.choices.usual-tick-help')"
        />
        <UFormField
          v-if="canStock"
          :label="t('bar.screens.choices.stock-item')"
          :help="t('bar.screens.choices.stock-item-help')"
          name="stockItemId"
        >
          <USelectMenu
            v-model="option.stockItemId"
            :items="stockChoices"
            value-key="value"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-choice-option"
        :loading="formEl?.loading"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
