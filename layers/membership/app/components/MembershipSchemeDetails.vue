<!-- A scheme's details on its page in Admin (MEM-01): one form, saved as a whole, in groups for who
     holds it, how long it lasts, the checks and tickets. Changing the length rule restates the lengths,
     so the officer sees the new dates before it is saved. -->
<script setup lang="ts">
import { convertCount, endsOnFor } from '../../shared/dates'
import type { MembershipScheme, MembershipSchemeDetail } from '../utils/membership-scheme'

const props = defineProps<{ detail: MembershipSchemeDetail }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { day, toLocal } = useDates()
const toast = useToast()
const { confirm } = useConfirm()

const scheme = computed(() => props.detail.scheme)
const details = reactive({ name: '', key: '', summary: '', side: 'members' as MembershipScheme['side'], joinMode: 'apply' as MembershipScheme['joinMode'], lengthRule: 'rolling' as MembershipScheme['lengthRule'], fixedEndMonth: 7, fixedEndDay: 31, rolloverDays: 0, renewalOpensDays: 30, graceDays: 0, voting: false, holderMayEnd: true, requiresPayment: false, needsApproval: false, acceptsReference: false, checks: 'none' as 'none' | NonNullable<MembershipScheme['verifier']>, listId: undefined as string | undefined, domains: '' })
// The windows are stored as days and edited as a number and a unit, like the module's settings.
const SECONDS_IN_DAY = 86400 // not-policy: seconds in a day
const asDuration = (field: 'rolloverDays' | 'renewalOpensDays' | 'graceDays') => computed<number | null>({
  get: () => details[field] * SECONDS_IN_DAY,
  set: (seconds) => { details[field] = Math.round((seconds ?? 0) / SECONDS_IN_DAY) },
})
const rolloverWindow = asDuration('rolloverDays')
const renewalWindow = asDuration('renewalOpensDays')
const graceWindow = asDuration('graceDays')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
// A scheme's side, asked as the one thing it decides: whether holding it makes somebody a member.
const becomesMember = computed({ get: () => details.side === 'members', set: (on: boolean) => { details.side = on ? 'members' : 'audience' } })
watch(scheme, (s) => {
  const config = s.verifierConfig ? JSON.parse(s.verifierConfig) as { listId?: string, domains?: string[] } : {}
  const { verifier: _verifier, verifierConfig: _config, ...fields } = s
  Object.assign(details, { ...fields, summary: s.summary ?? '', fixedEndMonth: s.fixedEndMonth ?? 7, fixedEndDay: s.fixedEndDay ?? 31, checks: s.verifier ?? 'none', listId: config.listId, domains: (config.domains ?? []).join(', ') })
}, { immediate: true })

async function confirmLengthRule(): Promise<boolean> {
  const s = scheme.value
  const options = props.detail.options
  if (details.lengthRule === s.lengthRule || !options.length) return true
  const rule = { lengthRule: details.lengthRule, fixedEndMonth: details.fixedEndMonth, fixedEndDay: details.fixedEndDay, rolloverDays: details.rolloverDays }
  const unitName = t(`membership.screens.units.${details.lengthRule === 'fixed' ? 'years' : 'months'}`).toLocaleLowerCase()
  const today = toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
  const lines = options.filter(o => o.state === 'offered').map((o) => {
    const count = convertCount(s.lengthRule, details.lengthRule, o.count)
    const ends = count === null ? null : endsOnFor(rule, today, count)
    return count === null || !ends ? o.name : t('membership.screens.scheme.confirm-length-line', { name: o.name, count, unit: unitName, ends: day(ends) })
  })
  return await confirm({
    verb: t('membership.screens.scheme.verb-length-rule'),
    thing: t('membership.screens.scheme.thing-length-rule', { scheme: s.name }),
    consequence: t('membership.screens.scheme.confirm-length-rule', { unit: unitName, lines: lines.join('; ') }),
    button: t('membership.screens.scheme.change-length-rule'),
  })
}
const membershipSchemeDetailsForm = useFormRef('membershipSchemeDetailsForm')
async function save() {
  refusal.value = null
  if (!(await confirmLengthRule())) return
  const fixed = details.lengthRule === 'fixed'
  const { checks, listId, domains, requiresPayment, ...rest } = details
  // While Membership fees is off the switch is locked, so the stored value is left as it is.
  const fields = props.detail.feesModuleOn ? { ...rest, requiresPayment } : rest
  const verifier = checks === 'none' ? null : checks
  try {
    await $api(`/api/membership/schemes/${scheme.value.id}` as string, {
      method: 'PATCH',
      body: { ...fields, summary: details.summary.trim() || null, fixedEndMonth: fixed ? details.fixedEndMonth : null, fixedEndDay: fixed ? details.fixedEndDay : null, verifier, ...(verifier === 'membership.list' ? { listId: listId ?? null } : {}), ...(verifier === 'membership.email-domain' ? { domains: domains.split(/[\s,]+/).filter(Boolean) } : {}) },
    })
    toast.add({ title: t('membership.screens.scheme.saved'), color: 'success' })
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    membershipSchemeDetailsForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <PageSection :title="t('membership.screens.scheme.details')">
    <UForm
      id="membership-scheme-details"
      ref="membershipSchemeDetailsForm"
      :state="details"
      :validate="() => needs({ name: details.name, key: details.key })"
      class="space-y-4"
      novalidate
      @submit="save"
    >
      <RefusalNotice :refusal="refusal" />
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          name="name"
          :label="t('membership.screens.scheme.name')"
          required
        >
          <UInput
            v-model="details.name"
            maxlength="80"
          />
        </UFormField>
        <UFormField
          name="key"
          :label="t('membership.screens.scheme.key')"
          :help="scheme.state === 'draft' ? t('membership.screens.scheme.key-help') : t('membership.screens.scheme.key-fixed')"
          required
        >
          <UInput
            v-model="details.key"
            maxlength="60"
            class="font-mono"
            :disabled="scheme.state !== 'draft'"
          />
        </UFormField>
      </div>
      <UFormField
        :label="t('membership.screens.scheme.summary')"
        :help="t('membership.screens.scheme.summary-help')"
      >
        <UTextarea
          v-model="details.summary"
          maxlength="500"
          :rows="2"
        />
      </UFormField>
      <FieldGroup :title="t('membership.screens.scheme.groups.who')">
        <USwitch
          v-model="becomesMember"
          :disabled="detail.sideLocked"
          :label="t('membership.screens.scheme.becomes-member')"
          :description="t(detail.sideLocked ? 'membership.screens.scheme.side-locked' : 'membership.screens.scheme.becomes-member-help')"
        />
        <UFormField
          name="joinMode"
          :label="t('membership.screens.scheme.join-mode')"
        >
          <URadioGroup
            v-model="details.joinMode"
            :items="(['apply', 'staff-only'] as const).map(v => ({ value: v, label: t(`membership.screens.join-modes.${v}`), description: t(`membership.screens.join-modes.${v}-help`) }))"
          />
        </UFormField>
      </FieldGroup>
      <FieldGroup :title="t('membership.screens.scheme.groups.length')">
        <MembershipLengthRule
          v-model:rule="details.lengthRule"
          v-model:month="details.fixedEndMonth"
          v-model:day="details.fixedEndDay"
        />
        <div
          v-if="details.lengthRule === 'fixed'"
          class="grid gap-4 sm:grid-cols-2"
        >
          <UFormField
            name="rolloverDays"
            :label="t('membership.screens.scheme.rollover')"
            :help="t('membership.screens.scheme.rollover-help')"
          >
            <DurationInput
              v-model="rolloverWindow"
              block
              :label="t('membership.screens.scheme.rollover')"
              min="0d"
              max="180d"
            />
          </UFormField>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="renewalOpensDays"
            :label="t('membership.screens.scheme.renewal-opens')"
            :help="t('membership.screens.scheme.renewal-opens-help')"
          >
            <DurationInput
              v-model="renewalWindow"
              block
              :label="t('membership.screens.scheme.renewal-opens')"
              min="0d"
              max="180d"
            />
          </UFormField>
          <UFormField
            name="graceDays"
            :label="t('membership.screens.scheme.grace')"
            :help="t('membership.screens.scheme.grace-help')"
          >
            <DurationInput
              v-model="graceWindow"
              block
              :label="t('membership.screens.scheme.grace')"
              min="0d"
              max="90d"
            />
          </UFormField>
        </div>
        <USwitch
          v-model="details.holderMayEnd"
          :label="t('membership.screens.scheme.holder-may-end')"
          :description="t('membership.screens.scheme.holder-may-end-help')"
        />
      </FieldGroup>
      <FieldGroup :title="t('membership.screens.scheme.groups.checks')">
        <UFormField
          name="verifier"
          :label="t('membership.screens.scheme.checks')"
          :help="t('membership.screens.scheme.checks-help')"
        >
          <URadioGroup
            v-model="details.checks"
            :items="(['none', 'membership.staff', 'membership.email-domain', 'membership.list'] as const).map(v => ({ value: v, label: t(`membership.screens.verifiers.${v}`), description: t(`membership.screens.verifiers.${v}-help`) }))"
          />
        </UFormField>
        <UFormField
          v-if="details.checks === 'membership.email-domain'"
          name="domains"
          :label="t('membership.screens.scheme.domains')"
          :help="t('membership.screens.scheme.domains-help')"
        >
          <UInput
            v-model="details.domains"
            placeholder="nottingham.ac.uk"
          />
        </UFormField>
        <UFormField
          v-if="details.checks === 'membership.list'"
          name="listId"
          :label="t('membership.screens.scheme.list')"
          :error="refusal?.fields?.listId ? refusal.reason : undefined"
        >
          <USelectMenu
            v-model="details.listId"
            value-key="value"
            :items="detail.lists.map(l => ({ value: l.id, label: l.name }))"
            :placeholder="t('membership.screens.scheme.list-choose')"
            class="sm:w-80"
          />
          <template #help>
            <ULink
              to="/admin/modules/membership/lists"
              class="underline"
            >
              {{ t('membership.screens.scheme.list-manage') }}
            </ULink>
          </template>
        </UFormField>
        <UFormField
          name="needsApproval"
          :error="refusal?.fields?.needsApproval ? refusal.reason : undefined"
        >
          <USwitch
            v-model="details.needsApproval"
            :label="t('membership.screens.scheme.needs-approval')"
            :description="t('membership.screens.scheme.needs-approval-help')"
          />
        </UFormField>
      </FieldGroup>
      <FieldGroup :title="t('membership.screens.scheme.groups.tickets')">
        <USwitch
          v-model="details.acceptsReference"
          :label="t('membership.screens.scheme.accepts-reference')"
          :description="t('membership.screens.scheme.accepts-reference-help')"
        />
        <USwitch
          :model-value="detail.feesModuleOn && details.requiresPayment"
          :disabled="!detail.feesModuleOn"
          :label="t('membership.screens.scheme.requires-payment')"
          :description="t(detail.feesModuleOn ? 'membership.screens.scheme.requires-payment-help' : 'membership.screens.scheme.requires-payment-off')"
          @update:model-value="details.requiresPayment = $event"
        />
      </FieldGroup>
    </UForm>
    <template #footer>
      <UButton
        type="submit"
        form="membership-scheme-details"
        :loading="membershipSchemeDetailsForm?.loading"
        :label="t('membership.screens.scheme.save')"
      />
    </template>
  </PageSection>
</template>
