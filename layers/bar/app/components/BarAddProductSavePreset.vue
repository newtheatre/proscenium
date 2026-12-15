<!-- Saving the add-product form's rows, choices and overrides as a preset: never the name or the prices.
     The same window renames one of the theatre's own (id set). -->
<script setup lang="ts">
import type { AddForm, Preset } from '../composables/useBarAddProduct'
import { presetInput, presetPatch } from '../../server/input'

const saving = defineModel<{ id: string | null, name: string } | null>('saving', { required: true })
// preset: the one the form started from, whose sizes' measures carry over. reload: fetch the presets again.
const props = defineProps<{ form: AddForm, preset: Preset | null, presets: Preset[], reload: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const { offer } = useUndo()

const saveRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const saveEl = useFormRef('saveEl')
watch(saving, (s, before) => {
  if (s && s !== before) saveRefusal.value = null
})
const measureOf = (name: string) => props.preset?.sizes.find(s => s.name === name)?.measure ?? null
const presetBody = () => {
  const f = props.form
  return { name: saving.value!.name, sizes: f.sizes.map(s => ({ name: s.name, measure: measureOf(s.name) })), groupIds: f.groupIds, ageRestricted: ageRestrictedOf(f.age), mixer: f.mixer }
}
// The sizes' problems belong to the rows behind this window: one line here says what to fix there.
function validatePreset(): FieldError[] {
  if (saving.value?.id) return bodyErrors(presetPatch, { name: saving.value.name })
  const errors = bodyErrors(presetInput, presetBody())
  const rows = errors.filter(e => e.name.startsWith('sizes'))
  return [...errors.filter(e => !e.name.startsWith('sizes')), ...(rows.length ? [{ name: 'sizes', message: t('bar.screens.add-product.preset-sizes-invalid') }] : [])]
}
async function savePreset() {
  const s = saving.value!
  saveRefusal.value = null
  try {
    if (s.id) {
      const id = s.id
      const before = props.presets.find(p => p.id === id)?.name ?? ''
      await $api(`/api/bar/presets/${id}` as string, { method: 'PATCH', body: { name: s.name } })
      offer(t('bar.screens.add-product.preset-renamed', { name: s.name }), async () => {
        await $api(`/api/bar/presets/${id}` as string, { method: 'PATCH', body: { name: before } })
        await props.reload()
      })
    }
    else {
      await $api('/api/bar/presets', { method: 'POST', body: presetBody() })
      toast.add({ title: t('bar.screens.add-product.preset-saved'), color: 'success' })
    }
    saving.value = null
    await props.reload()
  }
  catch (e) {
    saveRefusal.value = toRefusal(e)
    saveEl.value?.setErrors(fieldErrors(saveRefusal.value))
  }
}
</script>

<template>
  <UModal
    :open="!!saving"
    :title="saving?.id ? t('bar.screens.add-product.rename-preset') : t('bar.screens.add-product.save-preset')"
    :description="saving?.id ? undefined : t('bar.screens.add-product.save-preset-help')"
    @update:open="v => { if (!v) saving = null }"
  >
    <template #body>
      <UForm
        v-if="saving"
        id="bar-save-preset"
        ref="saveEl"
        :state="saving"
        :validate="validatePreset"
        class="space-y-4"
        novalidate
        @submit="savePreset"
      >
        <RefusalNotice :refusal="saveRefusal" />
        <UFormField
          :label="t('bar.screens.add-product.preset-name')"
          name="name"
          required
        >
          <UInput
            v-model="saving.name"
            maxlength="80"
            :placeholder="t('bar.screens.add-product.preset-name-placeholder')"
          />
        </UFormField>
        <UFormField name="sizes" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-save-preset"
        :loading="saveEl?.loading"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
