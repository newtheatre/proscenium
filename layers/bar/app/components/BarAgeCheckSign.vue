<!-- Signing the register: choose the days (and an outlet, or every outlet), see how many refusals they
     cover, confirm. -->
<script setup lang="ts">
import type { AgeCheckReview } from '../composables/useBarAgeChecks'

const signing = defineModel<{ days: { start: string, end: string }, outlet: string } | null>('signing', { required: true })
const props = defineProps<{ outlets: { id: string, name: string }[], reviews: AgeCheckReview[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { day } = useDates()
const { toRefusal } = useRefusal()
const toast = useToast()

const ALL = ALL_VALUES
const outletItems = computed(() => [{ value: ALL, label: t('bar.screens.age-checks.every-outlet') }, ...props.outlets.map(o => ({ value: o.id, label: o.name }))])
const covered = ref<number | null>(null)
// The signature that reaches latest, which the offered days follow on from.
const lastSigned = computed(() => [...props.reviews].sort((a, b) => b.toDay.localeCompare(a.toDay))[0])
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const signForm = useFormRef('signForm')
watch(signing, (s, before) => {
  if (s && s !== before) {
    covered.value = null
    refusal.value = null
  }
})
const signBody = computed(() => signing.value && signing.value.days.start && signing.value.days.end
  ? { fromDay: signing.value.days.start, toDay: signing.value.days.end, outletId: signing.value.outlet === ALL ? null : signing.value.outlet }
  : null)
watch(signBody, async (body) => {
  covered.value = null
  if (!body) return
  try {
    covered.value = (await $api<{ refusals: number }>('/api/bar/age-checks/review', { query: { fromDay: body.fromDay, toDay: body.toDay, ...(body.outletId ? { outletId: body.outletId } : {}) } })).refusals
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
})
async function sign() {
  if (!signBody.value) return
  refusal.value = null
  try {
    await $api('/api/bar/age-checks/review', { method: 'POST', body: signBody.value })
    signing.value = null
    toast.add({ title: t('bar.screens.age-checks.signed'), color: 'success' })
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    :open="!!signing"
    :title="t('bar.screens.age-checks.sign')"
    :description="t('bar.screens.age-checks.sign-help')"
    @update:open="v => { if (!v) signing = null }"
  >
    <template #body>
      <UForm
        v-if="signing"
        id="bar-sign"
        ref="signForm"
        :state="signing"
        :validate="() => needs({ days: signing?.days.start && signing?.days.end })"
        class="space-y-4"
        novalidate
        @submit="sign"
      >
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm text-muted">
          {{ lastSigned ? t('bar.screens.age-checks.last-signed', { day: day(lastSigned.toDay), name: lastSigned.by }) : t('bar.screens.age-checks.never-signed') }}
        </p>
        <UFormField
          :label="t('bar.screens.age-checks.days-filter')"
          name="days"
          required
        >
          <FieldDateRange v-model="signing.days" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.age-checks.outlet')"
          name="outlet"
        >
          <USelectMenu
            v-model="signing.outlet"
            :items="outletItems"
            value-key="value"
          />
        </UFormField>
        <p
          v-if="covered !== null"
          class="text-sm"
        >
          {{ t('bar.screens.age-checks.covers', { count: covered }) }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-sign"
        :loading="signForm?.loading"
        :label="t('bar.screens.age-checks.sign-confirm')"
      />
    </template>
  </UModal>
</template>
