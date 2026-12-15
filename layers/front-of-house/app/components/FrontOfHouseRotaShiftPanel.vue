<!-- Changing one shift on a performance's rota (Front of house specification, part 5, "Performance
     rota"): its times, briefing and places, or cancelling it with a reason. The page opens it by
     setting `shift`. -->
<script setup lang="ts">
import { rotaShiftName, rotaShiftPath, type RotaShift } from '../utils/rota'

const shift = defineModel<RotaShift | null>('shift', { required: true })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()

const form = ref({ callAt: null as number | null, endsAt: null as number | null, briefing: '', places: 1 })
const cancelReason = ref('')
const reasonError = ref<string | undefined>()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(shift, (s) => {
  if (!s) return
  form.value = { callAt: s.callAt, endsAt: s.endsAt, briefing: s.briefing ?? '', places: s.places }
  cancelReason.value = ''
  reasonError.value = undefined
  refusal.value = null
}, { immediate: true })

function validate() {
  const errors: { name: string, message: string }[] = []
  if (!form.value.callAt) errors.push({ name: 'callAt', message: t('front-of-house.rota.edit.call-needed') })
  if (!form.value.endsAt) errors.push({ name: 'endsAt', message: t('front-of-house.rota.edit.end-needed') })
  else if (form.value.callAt && form.value.endsAt <= form.value.callAt) errors.push({ name: 'endsAt', message: t('front-of-house.rota.edit.end-after') })
  return errors
}
async function save() {
  const s = shift.value!
  const f = form.value
  const body: Record<string, unknown> = {}
  if (f.callAt !== s.callAt) body.callAt = f.callAt
  if (f.endsAt !== s.endsAt) body.endsAt = f.endsAt
  if ((f.briefing.trim() || null) !== s.briefing) body.briefing = f.briefing.trim() || null
  if (f.places !== s.places) body.places = f.places
  if (!Object.keys(body).length) {
    shift.value = null
    return
  }
  refusal.value = null
  try {
    await write(rotaShiftPath(s), { method: 'PATCH', body })
    toast.add({ title: t('front-of-house.rota.edit.saved', { duty: rotaShiftName(s) }), color: 'success' })
    shift.value = null
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
async function cancelShift() {
  const s = shift.value!
  reasonError.value = cancelReason.value.trim() ? undefined : t('front-of-house.rota.edit.reason-needed')
  if (reasonError.value) return
  if (!await confirm({ verb: t('front-of-house.rota.edit.cancel-verb'), thing: t('front-of-house.rota.edit.cancel-thing', { duty: rotaShiftName(s) }), consequence: t('front-of-house.rota.edit.cancel-consequence', { count: s.placesTaken }), button: t('front-of-house.rota.edit.cancel-button') })) return
  refusal.value = null
  try {
    await write(rotaShiftPath(s, '/cancel'), { method: 'POST', body: { reason: cancelReason.value.trim() } })
    toast.add({ title: t('front-of-house.rota.edit.cancelled', { duty: rotaShiftName(s) }), color: 'success' })
    shift.value = null
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <USlideover
    :open="shift !== null"
    :title="shift ? t('front-of-house.rota.edit.title', { duty: rotaShiftName(shift) }) : ''"
    @update:open="v => { if (!v) shift = null }"
  >
    <template #body>
      <div
        v-if="shift"
        class="space-y-8"
      >
        <RefusalNotice :refusal="refusal" />
        <UForm
          class="space-y-4"
          :state="form"
          :validate="validate"
          novalidate
          @submit="save"
        >
          <UFormField
            name="callAt"
            :label="t('front-of-house.rota.edit.call-at')"
            :help="t('front-of-house.rota.edit.call-at-help')"
            required
          >
            <FieldDateTime v-model="form.callAt" />
          </UFormField>
          <UFormField
            name="endsAt"
            :label="t('front-of-house.rota.edit.ends-at')"
            required
          >
            <FieldDateTime v-model="form.endsAt" />
          </UFormField>
          <UFormField
            name="places"
            :label="t('front-of-house.templates.places')"
            :help="t('front-of-house.rota.edit.places-help', { count: shift.placesTaken })"
          >
            <FieldNumber
              v-model="form.places"
              :min="Math.max(1, shift.placesTaken)"
              :max="50"
            />
          </UFormField>
          <UFormField
            name="briefing"
            :label="t('front-of-house.rota.edit.briefing')"
            :help="t('front-of-house.rota.edit.briefing-help')"
          >
            <UTextarea
              v-model="form.briefing"
              maxlength="1000"
              :rows="4"
            />
          </UFormField>
          <UButton
            type="submit"
            :label="t('front-of-house.save')"
            loading-auto
          />
        </UForm>
        <FieldGroup
          :title="t('front-of-house.rota.edit.cancel-title')"
          :description="t('front-of-house.rota.edit.cancel-description')"
        >
          <UFormField
            :label="t('front-of-house.rota.edit.reason')"
            :error="reasonError"
            required
          >
            <UInput
              v-model="cancelReason"
              maxlength="200"
              @update:model-value="reasonError = undefined"
            />
          </UFormField>
          <UButton
            color="error"
            variant="outline"
            icon="i-lucide-calendar-x"
            :label="t('front-of-house.rota.edit.cancel-button')"
            loading-auto
            @click="cancelShift"
          />
        </FieldGroup>
      </div>
    </template>
  </USlideover>
</template>
