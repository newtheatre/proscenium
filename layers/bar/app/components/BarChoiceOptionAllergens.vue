<!-- An option's allergens, from its label: what it brings to the drink it is picked for. Open while
     `option` is set. -->
<script setup lang="ts">
import type { ChoiceAllergens, ChoiceOption } from '../composables/useBarChoices'

const option = defineModel<ChoiceOption | null>('option', { required: true })
const props = defineProps<{ allergens: Record<string, ChoiceAllergens>, refresh: () => Promise<unknown> }>()

const ALLERGENS = ['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soya', 'milk', 'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs'] as const
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const allergenItems = computed(() => ALLERGENS.map(k => ({ value: k as string, label: t(`bar.allergen.${k}`) })))
const sourceOfCheck = computed(() => (['label', 'supplier', 'other'] as const).map(s => ({ value: s, label: t(s === 'label' ? 'bar.screens.product.sources.label-option' : `bar.screens.product.sources.${s}`) })))
const label = ref<{ optionId: string, name: string, contains: string[], mayContain: string[], source: 'label' | 'supplier' | 'other' } | null>(null)
watch(option, (o) => {
  const a = o ? props.allergens[o.optionId!] : undefined
  refusal.value = null
  label.value = o ? { optionId: o.optionId!, name: o.label, contains: [...a?.contains ?? []], mayContain: [...a?.mayContain ?? []], source: 'label' } : null
}, { immediate: true })
async function save() {
  const l = label.value!
  refusal.value = null
  try {
    await $api(`/api/bar/choice-options/${l.optionId}/allergens` as string, { method: 'POST', body: { contains: l.contains, mayContain: l.mayContain.filter(k => !l.contains.includes(k)), source: l.source } })
    toast.add({ title: t('bar.screens.product.allergens-saved'), color: 'success' })
    option.value = null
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
    :open="!!option"
    :title="label ? t('bar.screens.choices.allergens-of', { name: label.name }) : ''"
    @update:open="v => { if (!v) option = null }"
  >
    <template #body>
      <UForm
        v-if="label"
        id="bar-option-allergens"
        ref="formEl"
        novalidate
        :state="label"
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm text-muted">
          {{ t('bar.screens.choices.allergens-help') }}
        </p>
        <UFormField name="contains">
          <UCheckboxGroup
            v-model="label.contains"
            :legend="t('bar.screens.product.contains')"
            :items="allergenItems"
            class="columns-2"
          />
        </UFormField>
        <UFormField
          :help="t('bar.screens.product.may-contain-help')"
          name="mayContain"
        >
          <UCheckboxGroup
            v-model="label.mayContain"
            :legend="t('bar.screens.product.may-contain')"
            :items="allergenItems.filter(i => !label!.contains.includes(i.value))"
            class="columns-2"
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.product.source')"
          name="source"
        >
          <USelect
            v-model="label.source"
            :items="sourceOfCheck"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-option-allergens"
        :loading="formEl?.loading"
        :label="t('bar.screens.product.allergens-record')"
      />
    </template>
  </UModal>
</template>
