<!-- The terms a form is offered on, as fields inside a UForm: who may answer, when it opens, how
     many responses it takes and whether each person may answer once. In a place on another module's
     record (`place`) it also has a closing date and a switch for taking responses. Sharing, attaching
     and a first publish in a place all use these fields. -->
<script setup lang="ts">
import type { FormsTerms } from '../utils/forms-terms'

defineProps<{ anonymous: boolean, place?: boolean }>()
const terms = defineModel<FormsTerms>({ required: true })
const { t } = useT()
const audiences = computed(() => (['anyone', 'signed_in'] as const).map(value => ({ value, label: t(`forms.screens.link.audience-${value}`) })))
</script>

<template>
  <UFormField
    name="audience"
    :label="t('forms.screens.link.audience')"
  >
    <USelect
      v-model="terms.audience"
      :items="audiences"
      class="min-w-56"
    />
  </UFormField>
  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField
      name="opensAt"
      :label="t('forms.screens.link.opens')"
      :hint="t('forms.screens.details.optional')"
    >
      <FieldDateTime v-model="terms.opensAt" />
    </UFormField>
    <UFormField
      v-if="place"
      name="closesAt"
      :label="t('forms.screens.link.closes')"
      :hint="t('forms.screens.details.optional')"
    >
      <FieldDateTime v-model="terms.closesAt" />
    </UFormField>
  </div>
  <UFormField
    name="responseCap"
    :label="t('forms.screens.link.cap')"
    :hint="t('forms.screens.details.optional')"
    :help="t('forms.screens.link.cap-help')"
  >
    <FieldNumber
      v-model="terms.responseCap"
      :min="1"
    />
  </UFormField>
  <UFormField
    name="onePerPerson"
    :help="anonymous ? t('forms.screens.link.once-anonymous') : t('forms.screens.link.once-help')"
  >
    <USwitch
      v-model="terms.onePerPerson"
      :disabled="anonymous"
      :label="t('forms.screens.link.once')"
    />
  </UFormField>
  <UFormField
    v-if="place"
    name="status"
    :help="t('forms.screens.link.taking-help')"
  >
    <USwitch
      v-model="terms.taking"
      :label="t('forms.screens.link.taking')"
    />
  </UFormField>
</template>
