<!-- Applications waiting on staff, the Waiting view under Members (tab 5; V2, V3, AP2): who applied,
     for which scheme and what it waits for. A check is passed or declined here; approval is
     decided on the application form's response, which its row opens beside the queue. Passing may choose another of
     the scheme's lengths (D10), or an end date, never both. With nothing waiting it says so. -->
<script setup lang="ts">
import { addDays } from '../../shared/dates'

interface Application { id: string, accountId: string, accountName: string | null, schemeId: string, schemeName: string, appliedAt: number, reason: string | null, reference: string | null, listName: string | null, claimedBy: { membershipId: string, name: string | null } | null, startsNow: boolean, endsOn: string | null, waitsFor: 'check' | 'approval', response: { formId: string, id: string } | null, lengthOptionId: string | null, lengths: { id: string, name: string }[] }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day } = useDates()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ today: string, applications: Application[] }>('/api/membership/applications', { key: 'membership:applications' })

const deciding = ref<{ application: Application, outcome: 'pass' | 'decline' } | null>(null)
const note = ref('')
// Passing an ID the list does not hold adds it to the list unless unticked.
const addToList = ref(true)
// Passing that starts the membership may end it on another day than its length gives.
const endsOn = ref('')
const tomorrow = computed(() => data.value ? addDays(data.value.today, 1) : undefined)
// D10: another length, where the scheme offers more than one and charges no fee for it.
const length = ref<string | undefined>()
const choosingLength = computed(() => deciding.value?.outcome === 'pass' && deciding.value.application.lengths.length > 1)
const lengthChanged = computed(() => choosingLength.value && !!length.value && length.value !== deciding.value!.application.lengthOptionId)
const settingEnd = computed(() => deciding.value?.outcome === 'pass' && deciding.value.application.startsNow && !lengthChanged.value)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
function open(application: Application, outcome: 'pass' | 'decline') {
  deciding.value = { application, outcome }
  note.value = ''
  addToList.value = true
  endsOn.value = application.endsOn ?? ''
  length.value = application.lengthOptionId ?? undefined
  refusal.value = null
}
async function decide() {
  const { application, outcome } = deciding.value!
  refusal.value = null
  try {
    await $api(`/api/membership/applications/${application.id}/decide` as string, { method: 'POST', body: { outcome, note: note.value.trim() || null, ...(outcome === 'pass' && application.reason === 'not-on-list' ? { addToList: addToList.value } : {}), ...(settingEnd.value && endsOn.value && endsOn.value !== application.endsOn ? { endsOn: endsOn.value } : {}), ...(lengthChanged.value ? { lengthOptionId: length.value } : {}) } })
    toast.add({ title: t(`membership.screens.applications.done-${outcome}`, { name: application.accountName ?? '' }), color: 'success' })
    deciding.value = null
    // The sidebar's count, the home card and the members list follow the decision.
    await Promise.all([refresh(), refreshNuxtData(['core:navigation:console', 'core:home:console', 'core:list:/api/membership/members'])])
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
// Which scheme and when, then why it waits: the second line is what staff act on.
const describe = (a: Application) => [
  a.schemeName,
  t('membership.screens.applications.applied', { date: day(a.appliedAt) }),
].join(' · ')
const waitsFor = (a: Application) => a.waitsFor === 'approval'
  ? t('membership.screens.applications.reasons.approval')
  : [
      t(`membership.screens.applications.reasons.${a.reason ?? 'staff-check'}`),
      ...(a.reason === 'not-on-list' && a.reference ? [t('membership.screens.applications.reference', { reference: a.reference })] : []),
      ...(a.listName ? [t('membership.screens.applications.list-name', { name: a.listName })] : []),
      ...(a.claimedBy ? [t('membership.screens.applications.claimed-by', { name: a.claimedBy.name ?? t('membership.screens.applications.no-name') })] : []),
    ].join(' · ')
const membershipDecideForm = useFormRef('membershipDecideForm')

// The application's response, read and decided beside the queue with forms' own panel; once decided it leaves the queue.
const reading = ref<{ formId: string, from: string | undefined }>()
const readingId = ref<string>()
function read(a: Application) {
  if (!a.response) return
  reading.value = { formId: a.response.formId, from: a.accountName ?? undefined }
  readingId.value = a.response.id
}
async function decided() {
  await Promise.all([refresh(), refreshNuxtData(['core:navigation:console', 'core:home:console', 'core:list:/api/membership/members'])])
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="data && !data.applications.length"
      icon="i-lucide-inbox"
      :title="t('membership.screens.applications.empty.title')"
      :description="t('membership.screens.applications.empty.description')"
      :action="{ label: t('membership.screens.applications.back'), to: '/console/membership', color: 'neutral', variant: 'outline' }"
    />
    <PageSection
      v-else-if="data"
      :title="t('membership.screens.applications.title', { count: data.applications.length })"
      :description="t('membership.screens.applications.help')"
    >
      <RecordList :label="t('membership.screens.applications.title', { count: data.applications.length })">
        <RecordListItem
          v-for="a in data.applications"
          :key="a.id"
          :name="a.accountName ?? t('membership.screens.applications.no-name')"
        >
          <template #description>
            <span class="block">{{ describe(a) }}</span>
            <span class="block text-default">{{ waitsFor(a) }}</span>
          </template>
          <div
            v-if="a.waitsFor === 'check'"
            class="flex gap-2"
          >
            <UButton
              size="sm"
              variant="soft"
              :label="t('membership.screens.applications.pass')"
              @click="open(a, 'pass')"
            />
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              :label="t('membership.screens.applications.decline')"
              @click="open(a, 'decline')"
            />
          </div>
          <UButton
            v-else-if="a.response"
            size="sm"
            color="neutral"
            variant="outline"
            :label="t('membership.screens.applications.read')"
            :aria-label="t('membership.screens.applications.read-n', { name: a.accountName ?? t('membership.screens.applications.no-name') })"
            @click="read(a)"
          />
        </RecordListItem>
      </RecordList>
      <!-- Forms' panel, loaded when an application is first read, so the queue does not carry it. -->
      <LazyFormsResponsePanel
        v-if="reading"
        :form-id="reading.formId"
        :open-id="readingId"
        :from="reading.from"
        @close="readingId = undefined"
        @moved="decided"
      />
      <UModal
        :open="!!deciding"
        :title="deciding ? t(`membership.screens.applications.title-${deciding.outcome}`, { name: deciding.application.accountName ?? '', scheme: deciding.application.schemeName }) : ''"
        @update:open="v => { if (!v) deciding = null }"
      >
        <template #body>
          <UForm
            id="membership-decide"
            ref="membershipDecideForm"
            :state="{ note }"
            class="space-y-4"
            novalidate
            @submit="decide"
          >
            <RefusalNotice :refusal="(refusal?.fields?.endsOn && settingEnd) || (refusal?.fields?.lengthOptionId && choosingLength) ? null : refusal" />
            <UAlert
              v-if="deciding?.outcome === 'pass' && deciding.application.claimedBy"
              color="warning"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              :title="t('membership.screens.applications.claimed-by', { name: deciding.application.claimedBy.name ?? t('membership.screens.applications.no-name') })"
              :description="t('membership.screens.applications.claimed-by-help')"
              :actions="[{ label: t('membership.screens.applications.claimed-by-open', { name: deciding.application.claimedBy.name ?? t('membership.screens.applications.no-name') }), to: `/console/membership/memberships/${deciding.application.claimedBy.membershipId}`, color: 'neutral', variant: 'outline', size: 'sm' }]"
            />
            <p class="text-sm text-muted">
              {{ deciding ? t(`membership.screens.applications.consequence-${deciding.outcome}`) : '' }}
            </p>
            <UCheckbox
              v-if="deciding?.outcome === 'pass' && deciding.application.reason === 'not-on-list' && deciding.application.reference"
              v-model="addToList"
              :label="t('membership.screens.applications.add-to-list', { reference: deciding.application.reference })"
              :description="t('membership.screens.applications.add-to-list-help')"
            />
            <UFormField
              v-if="choosingLength"
              name="lengthOptionId"
              :label="t('membership.screens.mine.length')"
              :help="t('membership.screens.applications.length-help')"
              :error="refusal?.fields?.lengthOptionId ? refusal.reason : undefined"
            >
              <USelect
                v-model="length"
                :items="deciding!.application.lengths.map(o => ({ value: o.id, label: o.name }))"
              />
            </UFormField>
            <UFormField
              v-if="settingEnd"
              name="endsOn"
              :label="t('membership.screens.applications.ends-on')"
              :help="t(deciding!.application.endsOn ? 'membership.screens.applications.ends-on-help' : 'membership.screens.applications.ends-on-help-none')"
              :error="refusal?.fields?.endsOn ? refusal.reason : undefined"
            >
              <FieldDate
                v-model="endsOn"
                :min="tomorrow"
              />
            </UFormField>
            <UFormField
              name="note"
              :label="t('membership.screens.applications.note')"
              :help="t('membership.screens.applications.note-help')"
            >
              <UTextarea
                v-model="note"
                maxlength="500"
                :rows="2"
              />
            </UFormField>
          </UForm>
        </template>
        <template #footer>
          <UButton
            type="submit"
            form="membership-decide"
            :loading="membershipDecideForm?.loading"
            :color="deciding?.outcome === 'decline' ? 'error' : 'primary'"
            :label="deciding ? t(`membership.screens.applications.${deciding.outcome}`) : ''"
          />
        </template>
      </UModal>
    </PageSection>
  </DataBoundary>
</template>
