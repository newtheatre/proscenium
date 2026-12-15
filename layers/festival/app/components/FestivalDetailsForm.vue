<!-- C2's Opening, Wording and Visitors sections, one form for each `part`, each saving only its own
     fields. Words left blank take the settings' words, shown as placeholders and in the preview. -->
<script setup lang="ts">
import { LIMITS, OPENS } from '../../shared/festival'
import type { FestivalDetails, FestivalView } from '../../shared/festival'

const props = defineProps<{ festival: FestivalView, part: 'opening' | 'wording' | 'visitors', disabled?: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { refusal, send } = useFestivalSave(() => props.festival.id, () => emit('saved'))
const detailsForm = useFormRef('detailsForm')

const PARTS: Record<typeof props.part, (keyof FestivalDetails)[]> = {
  opening: ['opens', 'opensAt'],
  wording: ['wordEvent', 'wordEvents', 'wordFestival'],
  visitors: ['info', 'travelMinutes'],
}
type Words = 'wordEvent' | 'wordEvents' | 'wordFestival' | 'info'
type Editing = Omit<FestivalDetails, Words> & Record<Words, string>
const editing = (f: FestivalDetails): Editing => ({ ...f, wordEvent: f.wordEvent ?? '', wordEvents: f.wordEvents ?? '', wordFestival: f.wordFestival ?? '', info: f.info ?? '' })
const state = ref<Editing>(editing(props.festival))
watch(() => props.festival, (f) => { state.value = editing(f) })

const opensItems = OPENS.map(value => ({ value, label: t(`festival.opens.${value}`) }))
const words = computed(() => ({
  event: state.value.wordEvent || props.festival.defaults.event,
  events: state.value.wordEvents || props.festival.defaults.events,
  festival: state.value.wordFestival || props.festival.defaults.festival,
}))

function validate() {
  return props.part === 'opening' && state.value.opens === 'at-time' && !state.value.opensAt ? [{ name: 'opensAt', message: t('festival.opens.at-needed') }] : []
}

async function submit() {
  const body = Object.fromEntries(PARTS[props.part].map(k => [k, state.value[k] === '' ? null : state.value[k]]))
  await send('', 'PATCH', body, t('festival.details.saved'))
}
</script>

<template>
  <UForm
    ref="detailsForm"
    class="space-y-4"
    :state="state"
    :validate="validate"
    novalidate
    @submit="submit"
  >
    <RefusalNotice :refusal="refusal" />
    <template v-if="part === 'opening'">
      <UFormField
        name="opens"
        :label="t('festival.opens.label')"
        :help="t('festival.opens.help')"
      >
        <USelect
          v-model="state.opens"
          :items="opensItems"
          :disabled="disabled"
        />
      </UFormField>
      <UFormField
        v-if="state.opens === 'at-time'"
        name="opensAt"
        :label="t('festival.opens.at')"
        required
      >
        <FieldDateTime
          v-model="state.opensAt"
          :disabled="disabled"
        />
      </UFormField>
    </template>
    <template v-else-if="part === 'wording'">
      <div class="grid gap-3 sm:grid-cols-3">
        <UFormField
          name="wordEvent"
          :label="t('festival.wording.event')"
        >
          <UInput
            v-model="state.wordEvent"
            :maxlength="LIMITS.word"
            :placeholder="festival.defaults.event"
            :disabled="disabled"
          />
        </UFormField>
        <UFormField
          name="wordEvents"
          :label="t('festival.wording.events')"
        >
          <UInput
            v-model="state.wordEvents"
            :maxlength="LIMITS.word"
            :placeholder="festival.defaults.events"
            :disabled="disabled"
          />
        </UFormField>
        <UFormField
          name="wordFestival"
          :label="t('festival.wording.festival')"
        >
          <UInput
            v-model="state.wordFestival"
            :maxlength="LIMITS.word"
            :placeholder="festival.defaults.festival"
            :disabled="disabled"
          />
        </UFormField>
      </div>
      <p class="text-sm text-muted">
        {{ t('festival.wording.preview', { count: 12, events: words.events, event: words.event, days: festival.days.length || 4, festival: words.festival }) }}
      </p>
    </template>
    <template v-else>
      <UFormField
        name="info"
        :label="t('festival.visitors.info')"
        :help="t('festival.visitors.info-help')"
      >
        <UTextarea
          v-model="state.info"
          :maxlength="LIMITS.info"
          :rows="6"
          autoresize
          :disabled="disabled"
        />
      </UFormField>
      <UFormField
        name="travelMinutes"
        :label="t('festival.visitors.travel')"
        :help="t('festival.visitors.travel-help')"
      >
        <FieldNumber
          v-model="state.travelMinutes"
          :min="0"
          :max="LIMITS.travel"
          :disabled="disabled"
        />
      </UFormField>
    </template>
    <UButton
      v-if="!disabled"
      type="submit"
      :loading="detailsForm?.loading"
      :label="t('festival.details.save')"
      color="neutral"
      variant="outline"
    />
  </UForm>
</template>
