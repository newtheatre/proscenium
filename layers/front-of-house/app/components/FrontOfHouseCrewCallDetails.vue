<!-- A crew call's Details tab: its name, days and season, and the perks rules, saved together. The
     rules are numbers left empty when the call gives none. The refusal is the page's, shown here. -->
<script setup lang="ts">
export interface CrewCallDetails { id: string, name: string, seasonId: string | null, startsOn: string, endsOn: string, tshirtMinShifts: number | null, mealMinMinutes: number | null, mealsOnRequest: boolean, state: 'draft' | 'open' | 'closed' | 'archived' }

const refusal = defineModel<Refusal | null>('refusal', { required: true })
// path: the crew call's address in the API, which saving writes to.
const props = defineProps<{ call: CrewCallDetails, path: string, seasons: { id: string, name: string }[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()

const NONE = 'none'
const seasonItems = computed(() => [{ value: NONE, label: t('front-of-house.crew-calls.no-season') }, ...props.seasons.map(s => ({ value: s.id, label: s.name }))])
const form = reactive({ name: '', seasonId: NONE, days: { start: '', end: '' }, tshirts: false, tshirtMinShifts: 3, meals: false, mealMinMinutes: 240, mealsOnRequest: true })
watch(() => props.call, (d) => {
  Object.assign(form, {
    name: d.name, seasonId: d.seasonId ?? NONE, days: { start: d.startsOn, end: d.endsOn },
    tshirts: d.tshirtMinShifts !== null, tshirtMinShifts: d.tshirtMinShifts ?? 3, // not-policy: a starting value the manager edits
    meals: d.mealMinMinutes !== null, mealMinMinutes: d.mealMinMinutes ?? 240, mealsOnRequest: d.mealsOnRequest, // not-policy: a starting value the manager edits
  })
}, { immediate: true })
const saving = ref(false)
async function save() {
  refusal.value = null
  saving.value = true
  try {
    await write(props.path, { method: 'PATCH', body: {
      name: form.name.trim(), seasonId: form.seasonId === NONE ? null : form.seasonId, startsOn: form.days.start, endsOn: form.days.end || form.days.start,
      tshirtMinShifts: form.tshirts ? form.tshirtMinShifts : null, mealMinMinutes: form.meals ? form.mealMinMinutes : null, mealsOnRequest: form.mealsOnRequest,
    } })
    toast.add({ title: t('front-of-house.crew-calls.saved'), color: 'success' })
    await props.refresh()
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
  <UForm
    class="max-w-xl space-y-4"
    :state="form"
    :validate="() => needs({ name: form.name, days: form.days.start })"
    novalidate
    :disabled="call.state === 'archived'"
    @submit="save"
  >
    <RefusalNotice :refusal="refusal" />
    <UFormField
      name="name"
      :label="t('front-of-house.crew-calls.name')"
      required
    >
      <UInput
        v-model="form.name"
        maxlength="80"
      />
    </UFormField>
    <UFormField
      name="days"
      :label="t('front-of-house.crew-calls.days')"
      required
    >
      <FieldDateRange v-model="form.days" />
    </UFormField>
    <UFormField
      :label="t('front-of-house.crew-calls.season')"
      :help="t('front-of-house.crew-calls.season-help')"
    >
      <USelectMenu
        v-model="form.seasonId"
        :items="seasonItems"
        value-key="value"
      />
    </UFormField>
    <UCheckbox
      v-model="form.tshirts"
      :label="t('front-of-house.crew-calls.tshirts')"
    />
    <UFormField
      v-if="form.tshirts"
      :label="t('front-of-house.crew-calls.tshirt-min-shifts')"
      :help="t('front-of-house.crew-calls.tshirt-min-shifts-help')"
    >
      <FieldNumber
        v-model="form.tshirtMinShifts"
        :min="1"
        :max="50"
      />
    </UFormField>
    <UCheckbox
      v-model="form.meals"
      :label="t('front-of-house.crew-calls.meals')"
    />
    <template v-if="form.meals">
      <UFormField
        :label="t('front-of-house.crew-calls.meal-min-minutes')"
        :help="t('front-of-house.crew-calls.meal-min-minutes-help')"
      >
        <FieldNumber
          v-model="form.mealMinMinutes"
          :min="30"
          :max="720"
          :step="15"
        />
      </UFormField>
      <UCheckbox
        v-model="form.mealsOnRequest"
        :label="t('front-of-house.crew-calls.meals-on-request')"
        :description="t('front-of-house.crew-calls.meals-on-request-help')"
      />
    </template>
    <UButton
      v-if="call.state !== 'archived'"
      type="submit"
      :loading="saving"
      :label="t('front-of-house.save')"
    />
  </UForm>
</template>
