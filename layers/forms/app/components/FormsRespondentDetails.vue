<!-- Where a guest's address is asked: what it does, its own words, and the way to the setting that removes it. -->
<script setup lang="ts">
import type { Respondent } from '../../shared/engine'

defineProps<{ respondent: Respondent }>()
const { t } = useT()
const { edit } = useFormsDetails()
const openSettings = inject(FORMS_SETTINGS, undefined)
/** The respondent item's own words; left empty, the platform's stand in. */
const setWords = (key: 'label' | 'help', value: string) => edit<Respondent>((r) => {
  if (value.trim()) r[key] = value
  else Reflect.deleteProperty(r, key)
}, key)
</script>

<template>
  <UAlert
    color="info"
    variant="subtle"
    icon="i-lucide-lock"
    :title="t('forms.screens.respondent.title')"
    :description="t('forms.screens.respondent.about')"
  />
  <UFormField
    :label="t('forms.screens.details.label')"
    :hint="t('forms.screens.details.optional')"
  >
    <UTextarea
      :model-value="respondent.label ?? ''"
      :placeholder="t('forms.screens.answer.email')"
      :rows="1"
      autoresize
      @update:model-value="setWords('label', formsText($event))"
    />
  </UFormField>
  <UFormField
    :label="t('forms.screens.details.help')"
    :hint="t('forms.screens.details.optional')"
  >
    <UTextarea
      :model-value="respondent.help ?? ''"
      :placeholder="t('forms.screens.answer.email-help')"
      :rows="1"
      autoresize
      @update:model-value="setWords('help', formsText($event))"
    />
  </UFormField>
  <p class="text-sm text-muted">
    {{ t('forms.screens.respondent.remove') }}
  </p>
  <UButton
    v-if="openSettings"
    :label="t('forms.screens.respondent.settings')"
    icon="i-lucide-settings-2"
    color="neutral"
    variant="outline"
    @click="openSettings()"
  />
</template>
