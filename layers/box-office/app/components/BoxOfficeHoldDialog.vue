<!-- Placing a staff hold, or changing one (BO-36): the part of the house, how many places, a label and
     an optional time they go back on sale by themselves. Changing a hold can give places back, never
     take more: a second hold takes more. -->
<script setup lang="ts">
import { z } from 'zod'
import type { HoldBand, HoldForm, StaffHold } from '../composables/useStaffHolds'

const props = defineProps<{ bands: HoldBand[], hold: StaffHold | null, save: (form: HoldForm) => Promise<void> }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = ref<HoldForm>({ bandId: '', places: 1, label: '', endsAt: null })
const ends = ref(false)
const holdForm = useFormRef('holdForm')

watch(open, (v) => {
  if (!v) return
  refusal.value = null
  const h = props.hold
  form.value = h ? { bandId: h.bandId, places: h.held, label: h.label ?? '', endsAt: h.endsAt } : { bandId: props.bands[0]?.bandId ?? '', places: 1, label: '', endsAt: null }
  ends.value = !!h?.endsAt
}, { immediate: true })

const most = computed(() => props.hold ? props.hold.held : props.bands.find(b => b.bandId === form.value.bandId)?.free ?? 0)
const bandItems = computed(() => props.bands.map(b => ({ value: b.bandId, label: t('box-office.holds.dialog.band-free', { band: b.name, count: b.free }) })))
const schema = computed(() => z.object({
  places: z.number().int().min(1, t('box-office.holds.dialog.places-needed')).max(most.value, t('box-office.holds.dialog.too-many', { count: most.value })),
  label: z.string().trim().min(1, t('box-office.holds.dialog.label-needed')).max(80), // not-policy: box_office_holds.label's longest
  endsAt: ends.value ? z.number({ error: t('box-office.holds.dialog.ends-needed') }) : z.null().or(z.number()),
}))

async function submit() {
  refusal.value = null
  try {
    await props.save({ ...form.value, endsAt: ends.value ? form.value.endsAt : null })
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(hold ? 'box-office.holds.dialog.change-title' : 'box-office.holds.dialog.title')"
    :description="t(hold ? 'box-office.holds.dialog.change-description' : 'box-office.holds.dialog.description')"
  >
    <template #body>
      <UForm
        id="box-office-hold"
        ref="holdForm"
        class="space-y-4"
        :state="form"
        :schema="schema"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!hold && bands.length > 1"
          name="bandId"
          :label="t('box-office.holds.dialog.band')"
        >
          <USelect
            v-model="form.bandId"
            :items="bandItems"
            class="sm:w-80"
          />
        </UFormField>
        <UFormField
          name="places"
          :label="t('box-office.holds.dialog.places')"
          :help="hold ? t('box-office.holds.dialog.places-help') : undefined"
        >
          <FieldNumber
            v-model="form.places"
            :min="1"
            :max="most"
          />
        </UFormField>
        <UFormField
          name="label"
          :label="t('box-office.holds.dialog.label')"
          :help="t('box-office.holds.dialog.label-help')"
        >
          <UInput
            v-model="form.label"
            :maxlength="80"
            class="sm:w-80"
          />
        </UFormField>
        <UCheckbox
          v-model="ends"
          :label="t('box-office.holds.dialog.ends')"
          :description="t('box-office.holds.dialog.ends-help')"
        />
        <UFormField
          v-if="ends"
          name="endsAt"
          :label="t('box-office.holds.dialog.ends-at')"
        >
          <FieldDateTime
            v-model="form.endsAt"
            :min="Date.now()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="box-office-hold"
        :loading="holdForm?.loading"
        :label="t(hold ? 'box-office.holds.dialog.change-button' : 'box-office.holds.dialog.button')"
      />
    </template>
  </UModal>
</template>
