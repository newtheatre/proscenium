<!-- The two ends of a form: the introduction before the first page; the Send label, thanks and marking after the last. -->
<script setup lang="ts">
import type { Marking } from '../../shared/engine'
import { MARKING_SHOWS, totalPoints } from '../../shared/engine'

defineProps<{ end: 'start' | 'end' }>()
const { t } = useT()
const { builder, def } = useFormsDetails()
const shown = computed(() => def.value.presentation ?? {})
/** What is read before and after is part of the draft: saved like any other edit, published with the form. */
function setShown(key: 'introduction' | 'confirmation' | 'submitLabel', value: string) {
  const presentation = { ...shown.value, [key]: value }
  if (!value.trim()) Reflect.deleteProperty(presentation, key)
  const { presentation: _was, ...rest } = def.value
  builder.apply(Object.keys(presentation).length ? { ...rest, presentation } : rest, `form:${key}`)
}
const total = computed(() => totalPoints(def.value))
const shows = computed(() => MARKING_SHOWS.map(s => ({ value: s, label: t(`forms.screens.marking.show.${s}`) })))
/** Switching marking off keeps the correct answers in the draft, so switching it back on loses nothing. */
function setMarking(marking: Marking | undefined, field?: string) {
  const { marking: _was, ...rest } = def.value
  builder.apply(marking ? { ...rest, marking } : rest, field ? `form:marking-${field}` : 'form:marking')
}
function setPassMark(value: number | null | undefined) {
  if (!def.value.marking) return
  const { passMark: _was, ...rest } = def.value.marking
  setMarking(value === null || value === undefined || Number.isNaN(value) ? rest : { ...rest, passMark: value }, 'pass')
}
</script>

<template>
  <UFormField
    v-if="end === 'start'"
    :label="t('forms.screens.settings.introduction')"
    :help="t('forms.screens.settings.introduction-help')"
    :hint="t('forms.screens.details.optional')"
  >
    <UTextarea
      :model-value="shown.introduction ?? ''"
      :rows="4"
      autoresize
      @update:model-value="setShown('introduction', formsText($event))"
    />
  </UFormField>
  <template v-else>
    <UFormField
      :label="t('forms.screens.settings.submit-label')"
      :hint="t('forms.screens.details.optional')"
    >
      <UInput
        :model-value="shown.submitLabel ?? ''"
        maxlength="60"
        :placeholder="t('forms.screens.fill.send')"
        @update:model-value="setShown('submitLabel', formsText($event))"
      />
    </UFormField>
    <UFormField
      :label="t('forms.screens.settings.confirmation')"
      :help="t('forms.screens.settings.confirmation-help')"
      :hint="t('forms.screens.details.optional')"
    >
      <UTextarea
        :model-value="shown.confirmation ?? ''"
        :rows="3"
        autoresize
        @update:model-value="setShown('confirmation', formsText($event))"
      />
    </UFormField>
    <FieldGroup
      v-if="builder.canMark && !builder.record"
      :title="t('forms.screens.marking.title')"
    >
      <USwitch
        :model-value="!!def.marking"
        :label="t('forms.screens.marking.on')"
        :description="t('forms.screens.marking.on-help')"
        @update:model-value="setMarking($event ? { show: 'score' } : undefined)"
      />
      <template v-if="def.marking">
        <UFormField
          :label="t('forms.screens.marking.pass-mark')"
          :help="t('forms.screens.marking.pass-mark-help', { total })"
          :hint="t('forms.screens.details.optional')"
        >
          <FieldNumber
            :model-value="def.marking.passMark"
            :min="0"
            :max="total"
            :step="1"
            @update:model-value="setPassMark($event)"
          />
        </UFormField>
        <UFormField :label="t('forms.screens.marking.show-label')">
          <USelect
            :model-value="def.marking.show"
            :items="shows"
            @update:model-value="setMarking({ ...def.marking!, show: $event as Marking['show'] }, 'show')"
          />
        </UFormField>
      </template>
    </FieldGroup>
  </template>
</template>
