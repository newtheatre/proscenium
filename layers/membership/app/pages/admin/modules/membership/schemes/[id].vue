<!-- One membership scheme (MEM-01, 02, 24, 56): what opening it still needs, its details, the
     lengths it can be held for with the dates a membership taken today would run to, and its fee
     where Membership fees is on. Members are added from Console > Members. -->
<script setup lang="ts">
import { z } from 'zod'
import { convertCount, endsOnFor } from '../../../../../../shared/dates'

interface Scheme {
  id: string
  key: string
  name: string
  summary: string | null
  side: 'members' | 'audience'
  state: 'draft' | 'open' | 'closed' | 'archived'
  joinMode: 'apply' | 'staff-only'
  lengthRule: 'fixed' | 'rolling' | 'indefinite'
  fixedEndMonth: number | null
  fixedEndDay: number | null
  rolloverDays: number
  renewalOpensDays: number
  graceDays: number
  voting: boolean
  holderMayEnd: boolean
  acceptsReference: boolean
  verifier: 'membership.staff' | 'membership.email-domain' | 'membership.list' | null
  verifierConfig: string | null
  requiresPayment: boolean
  needsApproval: boolean
}
interface Option { id: string, name: string, count: number, state: 'offered' | 'withdrawn' }
interface Detail { scheme: Scheme, options: Option[], checklist: { code: string, done: boolean }[], sideLocked: boolean, endsByList: boolean, example: { lengthOptionId: string | null, endsOn: string | null }[], lists: { id: string, name: string }[], feesOn: boolean, feesModuleOn: boolean, canImport: boolean }

const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day, toLocal } = useDates()
const toast = useToast()
const { confirm } = useConfirm()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<Detail>(() => `/api/membership/schemes/${id.value}`, { key: `membership:scheme:${id.value}` })

const TONE = { draft: 'neutral', open: 'success', closed: 'warning', archived: 'neutral' } as const
const scheme = computed(() => data.value?.scheme)
const missing = computed(() => (data.value?.checklist ?? []).filter(i => !i.done))
const unit = computed(() => t(`membership.screens.units.${scheme.value?.lengthRule === 'fixed' ? 'years' : 'months'}`))

// Details: one form, saved as a whole.
const details = reactive({ name: '', key: '', summary: '', side: 'members' as Scheme['side'], joinMode: 'apply' as Scheme['joinMode'], lengthRule: 'rolling' as 'fixed' | 'rolling' | 'indefinite', fixedEndMonth: 7, fixedEndDay: 31, rolloverDays: 0, renewalOpensDays: 30, graceDays: 0, voting: false, holderMayEnd: true, requiresPayment: false, needsApproval: false, acceptsReference: false, checks: 'none' as 'none' | NonNullable<Scheme['verifier']>, listId: undefined as string | undefined, domains: '' })
// The windows are stored as days and edited as a number and a unit, like the module's settings.
const SECONDS_IN_DAY = 86400 // not-policy: seconds in a day
const asDuration = (field: 'rolloverDays' | 'renewalOpensDays' | 'graceDays') => computed<number | null>({
  get: () => details[field] * SECONDS_IN_DAY,
  set: (seconds) => { details[field] = Math.round((seconds ?? 0) / SECONDS_IN_DAY) },
})
const rolloverWindow = asDuration('rolloverDays')
const renewalWindow = asDuration('renewalOpensDays')
const graceWindow = asDuration('graceDays')
const detailsRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
// A scheme's side, asked as the one thing it decides: whether holding it makes somebody a member.
const becomesMember = computed({ get: () => details.side === 'members', set: (on: boolean) => { details.side = on ? 'members' : 'audience' } })
watch(scheme, (s) => {
  if (!s) return
  const config = s.verifierConfig ? JSON.parse(s.verifierConfig) as { listId?: string, domains?: string[] } : {}
  const { verifier: _verifier, verifierConfig: _config, ...fields } = s
  Object.assign(details, { ...fields, summary: s.summary ?? '', fixedEndMonth: s.fixedEndMonth ?? 7, fixedEndDay: s.fixedEndDay ?? 31, checks: s.verifier ?? 'none', listId: config.listId, domains: (config.domains ?? []).join(', ') })
}, { immediate: true })
// Lengths are a bare count in the rule's unit, so changing the rule restates them; the officer sees the new dates first.
async function confirmLengthRule(): Promise<boolean> {
  const s = scheme.value!
  const options = data.value?.options ?? []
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
async function saveDetails() {
  detailsRefusal.value = null
  if (!(await confirmLengthRule())) return
  const fixed = details.lengthRule === 'fixed'
  const { checks, listId, domains, requiresPayment, ...rest } = details
  // While Membership fees is off the switch is locked, so the stored value is left as it is.
  const fields = data.value?.feesModuleOn ? { ...rest, requiresPayment } : rest
  const verifier = checks === 'none' ? null : checks
  try {
    await $api(`/api/membership/schemes/${id.value}` as string, {
      method: 'PATCH',
      body: { ...fields, summary: details.summary.trim() || null, fixedEndMonth: fixed ? details.fixedEndMonth : null, fixedEndDay: fixed ? details.fixedEndDay : null, verifier, ...(verifier === 'membership.list' ? { listId: listId ?? null } : {}), ...(verifier === 'membership.email-domain' ? { domains: domains.split(/[\s,]+/).filter(Boolean) } : {}) },
    })
    toast.add({ title: t('membership.screens.scheme.saved'), color: 'success' })
    await refresh()
  }
  catch (e) {
    detailsRefusal.value = toRefusal(e)
  }
}

// Pressed before the scheme is ready, Open scheme leads to the list of what it still needs.
const notReady = useTemplateRef<{ $el: HTMLElement }>('notReady')
/** MEM-02: closing or archiving says, before it is confirmed, who holds the scheme and what waits on it. */
async function confirmMove(to: 'closed' | 'archived'): Promise<boolean> {
  const affected = await $api<{ holders: number, pending: number }>(`/api/membership/schemes/${id.value}/affected` as string)
  const counts = [t('membership.screens.scheme.affected', { count: affected.holders }), ...(affected.pending ? [t('membership.screens.scheme.affected-pending', { count: affected.pending })] : [])]
  return await confirm({ verb: t(`membership.screens.scheme.verb-${to}`), thing: scheme.value!.name, consequence: [t(`membership.screens.scheme.confirm-${to}`), ...counts].join(' '), button: t(`membership.screens.scheme.to-${to}`) })
}
async function move(to: 'open' | 'closed' | 'archived') {
  if (to === 'open' && missing.value.length) {
    notReady.value?.$el.scrollIntoView({ block: 'center' })
    notReady.value?.$el.focus()
    return
  }
  if (to !== 'open' && !(await confirmMove(to))) return
  try {
    await $api(`/api/membership/schemes/${id.value}/state` as string, { method: 'POST', body: { to } })
    toast.add({ title: t(`membership.screens.scheme.moved-${to}`), color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
async function remove() {
  if (!(await confirm({ verb: t('membership.screens.scheme.verb-delete'), thing: scheme.value!.name, consequence: t('membership.screens.scheme.confirm-delete'), button: t('membership.screens.scheme.delete') }))) return
  try {
    await $api(`/api/membership/schemes/${id.value}` as string, { method: 'DELETE', body: {} })
    await navigateTo('/admin/modules/membership/schemes')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
const actions = computed(() => {
  const s = scheme.value
  if (!s) return []
  const out = []
  if (s.state === 'closed') out.push({ label: t('membership.screens.scheme.to-archived'), icon: 'i-lucide-archive', onSelect: () => move('archived') })
  if (s.state === 'archived') out.push({ label: t('membership.screens.scheme.to-closed'), icon: 'i-lucide-archive-restore', onSelect: () => move('closed') })
  if (s.state === 'draft') out.push({ label: t('membership.screens.scheme.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: remove })
  return out
})

// The join page (MEM-10): its address to copy, and a poster with a QR code of it to print.
const { data: brand } = await useBrand()
const joinLink = computed(() => scheme.value ? `${useRequestURL().origin}/join/${scheme.value.key}` : '')
const copiedLink = ref(false)
async function copyJoinLink() {
  await navigator.clipboard.writeText(joinLink.value)
  copiedLink.value = true
  setTimeout(() => { copiedLink.value = false }, 2000) // not-policy: how long the button says it copied
}
async function downloadPoster() {
  const s = scheme.value!
  try {
    const logo = await posterLogo(brand.value?.logo?.url)
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--brand-ink').trim() || null
    await downloadMembershipPoster(membershipPosterSvg({ theatre: brand.value?.name ?? t('core.public.default-name'), title: t('membership.join.title', { scheme: s.name }), summary: s.summary, url: joinLink.value, scan: t('membership.join.poster-scan'), logo, ink }), `${s.key}-join-poster.png`)
  }
  catch (e) {
    toast.add({ title: t('membership.join.poster-failed'), description: (e as Error).message, color: 'error' })
  }
}

// Console > Members offers this scheme's lengths, and the fee section lists them.
const refreshAll = () => Promise.all([refresh(), refreshNuxtData(['membership:members:schemes', 'membership-fees:schemes'])])

// Lengths: added from a window, withdrawn or offered again from the row's menu with an Undo.
const option = reactive({ name: '', count: 12, idempotency: '' })
const optionRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const addingOption = ref(false)
const optionSchema = z.object({ name: z.string().trim().min(1).max(40), count: z.number().int().min(1).max(120) }) // not-policy: the route's bounds
function resetOption() {
  Object.assign(option, { name: '', count: scheme.value?.lengthRule === 'fixed' ? 1 : 12, idempotency: crypto.randomUUID() })
}
watch(scheme, resetOption, { immediate: true })
function openOption() {
  resetOption()
  optionRefusal.value = null
  addingOption.value = true
}
async function addOption() {
  optionRefusal.value = null
  try {
    await $api(`/api/membership/schemes/${id.value}/options` as string, { method: 'POST', headers: { 'idempotency-key': option.idempotency }, body: { name: option.name, count: option.count } })
    toast.add({ title: t('membership.screens.lengths.added', { name: option.name.trim() }), color: 'success' })
    addingOption.value = false
    await refreshAll()
  }
  catch (e) {
    optionRefusal.value = toRefusal(e)
  }
}
const setOption = (o: Option, state: Option['state']) => $api(`/api/membership/schemes/${id.value}/options/${o.id}` as string, { method: 'PATCH', body: { state } })
async function toggleOption(o: Option) {
  const to = o.state === 'offered' ? 'withdrawn' : 'offered'
  await setOption(o, to)
  await refreshAll()
  offer(t(`membership.screens.lengths.${to}-done`, { name: o.name }), async () => {
    await setOption(o, o.state)
    await refreshAll()
  })
}
const optionActions = (o: Option) => [[o.state === 'offered'
  ? { label: t('membership.screens.lengths.withdraw'), icon: 'i-lucide-archive', onSelect: () => toggleOption(o) }
  : { label: t('membership.screens.lengths.offer'), icon: 'i-lucide-archive-restore', onSelect: () => toggleOption(o) }]]
const offeredOptions = computed(() => (data.value?.options ?? []).filter(o => o.state === 'offered'))
const withdrawnOptions = computed(() => (data.value?.options ?? []).filter(o => o.state === 'withdrawn'))
const showWithdrawn = ref(false)
const exampleFor = (optionId: string) => data.value?.example.find(e => e.lengthOptionId === optionId)?.endsOn
// Draft and archived are the catalogue's shared words; open and closed are a scheme's own.
const schemeStateLabel = (state: string) => state === 'draft' || state === 'archived' ? t(`core.states.${state}`) : t(`membership.screens.states.${state}`)
const membershipSchemeDetailsForm = useFormRef('membershipSchemeDetailsForm')
const membershipLengthForm = useFormRef('membershipLengthForm')
</script>

<template>
  <PageFrame
    :title="scheme?.name ?? t('membership.navigation.schemes.label')"
    :trail="[{ label: t('membership.navigation.schemes.label'), to: '/admin/modules/membership/schemes' }]"
  >
    <template
      v-if="scheme"
      #status
    >
      <StatusBadge
        :tone="TONE[scheme.state]"
        :label="schemeStateLabel(scheme.state)"
      />
    </template>
    <template
      v-if="scheme"
      #primary
    >
      <div class="flex gap-2">
        <UButton
          v-if="scheme.state === 'draft' || scheme.state === 'closed'"
          :label="t('membership.screens.scheme.to-open')"
          :color="scheme.state === 'draft' ? 'primary' : 'neutral'"
          :variant="scheme.state === 'draft' ? 'solid' : 'outline'"
          loading-auto
          @click="move('open')"
        />
        <UButton
          v-if="scheme.state === 'open'"
          :label="t('membership.screens.scheme.to-closed')"
          color="neutral"
          variant="outline"
          @click="move('closed')"
        />
        <RowActions
          :items="actions"
          :label="t('membership.screens.scheme.actions', { scheme: scheme.name })"
        />
      </div>
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data && scheme"
        class="space-y-6"
      >
        <UAlert
          v-if="(scheme.state === 'draft' || scheme.state === 'closed') && missing.length"
          ref="notReady"
          tabindex="-1"
          color="warning"
          variant="subtle"
          icon="i-lucide-list-checks"
          :title="t('membership.screens.scheme.not-ready')"
        >
          <template #description>
            <ul class="list-disc ps-5">
              <li
                v-for="item in missing"
                :key="item.code"
              >
                {{ t(`membership.screens.checklist.${item.code}`) }}
                <ULink
                  v-if="item.code === 'verifier'"
                  to="/admin/modules/membership/lists"
                  class="font-medium underline"
                >
                  {{ t('membership.screens.scheme.list-manage') }}
                </ULink>
              </li>
            </ul>
          </template>
        </UAlert>

        <PageSection
          v-if="scheme.lengthRule !== 'indefinite'"
          :title="t('membership.screens.lengths.title')"
          :description="t('membership.screens.lengths.help', { unit: unit.toLocaleLowerCase() })"
        >
          <template
            v-if="data.options.length"
            #actions
          >
            <UButton
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              :label="t('membership.screens.lengths.add')"
              @click="openOption"
            />
          </template>
          <EmptyState
            v-if="!data.options.length"
            :title="t('membership.screens.lengths.empty')"
            :description="t('membership.screens.lengths.empty-help')"
            icon="i-lucide-calendar-range"
            :action="{ icon: 'i-lucide-plus', label: t('membership.screens.lengths.add'), onClick: openOption }"
          />
          <template v-else>
            <RecordList
              v-if="offeredOptions.length"
              :label="t('membership.screens.lengths.title')"
            >
              <RecordListItem
                v-for="o in offeredOptions"
                :key="o.id"
                :name="o.name"
                :description="data?.endsByList ? t('membership.screens.lengths.ends-by-list') : exampleFor(o.id) ? t('membership.screens.lengths.example', { date: day(exampleFor(o.id)!) }) : undefined"
              >
                <RowActions
                  :items="optionActions(o)"
                  :label="t('membership.screens.lengths.actions', { name: o.name })"
                />
              </RecordListItem>
            </RecordList>
            <CollapsibleDivider
              v-model:open="showWithdrawn"
              :label="t('membership.screens.lengths.withdrawn-heading')"
              :count="withdrawnOptions.length"
            >
              <RecordList :label="t('membership.screens.lengths.withdrawn-heading')">
                <RecordListItem
                  v-for="o in withdrawnOptions"
                  :key="o.id"
                  :name="o.name"
                  :description="t('membership.screens.lengths.withdrawn')"
                  muted
                >
                  <RowActions
                    :items="optionActions(o)"
                    :label="t('membership.screens.lengths.actions', { name: o.name })"
                  />
                </RecordListItem>
              </RecordList>
            </CollapsibleDivider>
          </template>
        </PageSection>
        <PageSection
          v-else
          :title="t('membership.screens.lengths.title')"
          :description="t('membership.screens.lengths.indefinite')"
        />

        <MembershipFeesSchemePrices
          v-if="data.feesModuleOn && scheme.state !== 'archived'"
          :scheme-id="scheme.id"
          @saved="refresh()"
        />

        <PageSection
          v-if="scheme.joinMode === 'apply' && scheme.state !== 'archived'"
          :title="t('membership.join.admin-title')"
          :description="t(scheme.state === 'open' ? 'membership.join.admin-help' : 'membership.join.admin-help-not-open')"
        >
          <UFormField :label="t('membership.join.admin-link')">
            <UFieldGroup class="flex">
              <UInput
                :model-value="joinLink"
                readonly
                class="min-w-0 flex-1 font-mono"
              />
              <UButton
                color="neutral"
                variant="outline"
                :icon="copiedLink ? 'i-lucide-check' : 'i-lucide-copy'"
                :label="copiedLink ? t('membership.join.copied') : t('membership.join.copy')"
                @click="copyJoinLink"
              />
            </UFieldGroup>
          </UFormField>
          <template #actions>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-qr-code"
              :label="t('membership.join.poster')"
              loading-auto
              @click="downloadPoster"
            />
          </template>
        </PageSection>

        <PageSection
          v-if="scheme.joinMode === 'apply' && scheme.state !== 'archived'"
          :title="t('membership.screens.scheme.application-form')"
          :description="t(scheme.needsApproval ? 'membership.screens.scheme.application-form-approval' : 'membership.screens.scheme.application-form-help')"
        >
          <FormsSlotForms
            slot-id="membership.application"
            :subject="scheme.id"
          />
        </PageSection>

        <PageSection
          :title="t('membership.screens.scheme.details')"
        >
          <UForm
            id="membership-scheme-details"
            ref="membershipSchemeDetailsForm"
            :state="details"
            class="space-y-4"
            novalidate
            @submit="saveDetails"
          >
            <RefusalNotice :refusal="detailsRefusal" />
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField
                :label="t('membership.screens.scheme.name')"
                required
              >
                <UInput
                  v-model="details.name"
                  maxlength="80"
                />
              </UFormField>
              <UFormField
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
            <USeparator :label="t('membership.screens.scheme.groups.who')" />
            <USwitch
              v-model="becomesMember"
              :disabled="data.sideLocked"
              :label="t('membership.screens.scheme.becomes-member')"
              :description="t(data.sideLocked ? 'membership.screens.scheme.side-locked' : 'membership.screens.scheme.becomes-member-help')"
            />
            <UFormField :label="t('membership.screens.scheme.join-mode')">
              <URadioGroup
                v-model="details.joinMode"
                :items="(['apply', 'staff-only'] as const).map(v => ({ value: v, label: t(`membership.screens.join-modes.${v}`), description: t(`membership.screens.join-modes.${v}-help`) }))"
              />
            </UFormField>
            <USeparator :label="t('membership.screens.scheme.groups.length')" />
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
            <USeparator :label="t('membership.screens.scheme.groups.checks')" />
            <UFormField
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
              :label="t('membership.screens.scheme.list')"
              :error="detailsRefusal?.fields?.listId ? detailsRefusal.reason : undefined"
            >
              <USelectMenu
                v-model="details.listId"
                value-key="value"
                :items="data.lists.map(l => ({ value: l.id, label: l.name }))"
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
              :error="detailsRefusal?.fields?.needsApproval ? detailsRefusal.reason : undefined"
            >
              <USwitch
                v-model="details.needsApproval"
                :label="t('membership.screens.scheme.needs-approval')"
                :description="t('membership.screens.scheme.needs-approval-help')"
              />
            </UFormField>
            <USeparator :label="t('membership.screens.scheme.groups.tickets')" />
            <USwitch
              v-model="details.acceptsReference"
              :label="t('membership.screens.scheme.accepts-reference')"
              :description="t('membership.screens.scheme.accepts-reference-help')"
            />
            <USwitch
              :model-value="data.feesModuleOn && details.requiresPayment"
              :disabled="!data.feesModuleOn"
              :label="t('membership.screens.scheme.requires-payment')"
              :description="t(data.feesModuleOn ? 'membership.screens.scheme.requires-payment-help' : 'membership.screens.scheme.requires-payment-off')"
              @update:model-value="details.requiresPayment = $event"
            />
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
      </div>
    </DataBoundary>

    <UModal
      v-model:open="addingOption"
      :title="t('membership.screens.lengths.add')"
    >
      <template #body>
        <UForm
          id="membership-length-form"
          ref="membershipLengthForm"
          :state="option"
          :schema="optionSchema"
          class="grid gap-4 sm:grid-cols-2"
          novalidate
          @submit="addOption"
        >
          <RefusalNotice
            :refusal="optionRefusal"
            class="sm:col-span-2"
          />
          <UFormField
            name="name"
            :label="t('membership.screens.lengths.name')"
            required
          >
            <UInput
              v-model="option.name"
              maxlength="40"
              :placeholder="t('membership.screens.lengths.name-placeholder')"
            />
          </UFormField>
          <UFormField
            name="count"
            :label="unit"
            required
          >
            <FieldNumber
              v-model="option.count"
              :min="1"
              :max="120"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="membership-length-form"
          :loading="membershipLengthForm?.loading"
          :label="t('membership.screens.lengths.add')"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
