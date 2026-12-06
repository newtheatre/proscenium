<!-- One person in the console (Identity Doc part 5, "Account"): who they are and their addresses
     beside the sections, how they sign in, their roles, standings and sessions. Every action the
     viewer may take is offered and asks for confirmation, or offers Undo; the server says which those
     are. Details and addresses are edited here, on the person's own page (ID-46). Opening
     the page is audited. Emergency contacts and access needs stay closed until asked for, and each
     read is recorded; a section the viewer may not open is absent, not empty. Staff who may record
     that someone is under 18 (C-74) see and change it here. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { RefusalView } from '../../../utils/refusal'
import type { GrantOptions } from '../../../components/GiveRoleDialog.vue'
import type { AgeMarkerValue } from '../../../components/AgeMarker.vue'

definePageMeta({ layout: 'console' })

interface Person {
  id: string
  name: string | null
  pronouns: string | null
  origin: string
  createdAt: number
  claimed: boolean
  lastSignedInAt: number | null
  disabled: { at: number, reason: string | null } | null
  anonymised: boolean
  mergedInto: string | null
  addresses: Address[]
  passkeys: { id: string, label: string, addedAt: number, lastUsedAt: number | null }[]
  providers: string[]
  liveSessions: number
  standings: { source: string, label?: string }[]
  accessScheme?: { status: 'submitted' | 'more-info' | 'accepted' | 'rejected', submittedAt: number } | null
  age?: AgeMarkerValue | null
  actions: { update: boolean, recover: boolean, disable: boolean, merge: boolean, endSessions: boolean, grants: boolean, erase: boolean, emergencyContacts: boolean, accessNeeds: boolean, accessScheme: boolean, age: boolean }
}
interface Address { id: string, address: string, verified: boolean, audience: boolean, members: boolean }
interface Grant { id: string, role: string, state: string, scope: { kind: string, module: string | null }, expiresAt: number | null, endedAt: number | null }

const { t, te } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const { day, dateTime } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))

const { data, status, error, refresh } = await useAPI<Person>(() => `/api/core/accounts/${encodeURIComponent(id.value)}`, { key: `core:person:${id.value}` })
const person = computed(() => data.value)
const { data: held, refresh: refreshGrants } = await useAPI<{ grants: Grant[] }>('/api/core/grants', {
  query: { accountId: id },
  key: `core:person-grants:${id.value}`,
  immediate: false,
  default: () => ({ grants: [] }),
})
const { data: grantOptions, refresh: refreshOptions } = await useAPI<GrantOptions>('/api/core/grants/options', { key: 'core:grants:options', immediate: false })
watch(() => person.value?.actions.grants, (may) => {
  if (!may) return
  void refreshGrants()
  void refreshOptions()
}, { immediate: true })
const giving = ref(false)
const mayGive = computed(() => !!grantOptions.value?.manage && !!person.value && !person.value.anonymised && !person.value.disabled && !person.value.mergedInto)
const liveGrants = computed(() => (held.value?.grants ?? []).filter(g => !g.endedAt))

const state = computed(() => {
  const p = person.value
  if (!p) return 'active'
  return p.anonymised ? 'anonymised' : p.disabled ? 'disabled' : p.claimed ? 'active' : 'unclaimed'
})
const TONES = { active: 'success', unclaimed: 'neutral', disabled: 'warning', anonymised: 'neutral' } as const
const title = computed(() => person.value?.anonymised ? t('core.people.erased') : (person.value?.name ?? t('core.people.unnamed')))

const refusal = ref<RefusalView | null>(null)
/** One of this person's action routes. The path is built at run time, so it is a plain string. */
const at = (action: string): string => `/api/core/accounts/${encodeURIComponent(id.value)}/${action}`
async function act(run: () => Promise<unknown>, done: string) {
  refusal.value = null
  try {
    await run()
    toast.add({ title: done, color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

// Issue a passkey enrolment link: shown here once, for the member of staff to hand over.
const link = ref<{ link: string, expiresAt: number } | null>(null)
async function issueLink() {
  if (!await confirm({ verb: t('core.person.recover.verb'), thing: t('core.person.recover.thing', { name: title.value }), consequence: t('core.person.recover.consequence'), button: t('core.person.recover.button') })) return
  refusal.value = null
  try {
    link.value = await $api<{ link: string, expiresAt: number }>(at('enrolment-link'), { method: 'POST', body: {} })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

const REASONS = ['security', 'conduct', 'requested', 'duplicate'] as const
const disabling = ref(false)
const reason = ref<string>('requested')
const reasons = computed(() => REASONS.map(r => ({ value: r, label: t(`core.person.disable.reasons.${r}`) })))
async function disable() {
  await act(() => $api<unknown>(at('disable'), { method: 'POST', body: { reason: reason.value } }), t('core.person.disable.done', { name: title.value }))
}
async function enable() {
  if (!await confirm({ verb: t('core.person.enable.verb'), thing: title.value, consequence: t('core.person.enable.consequence'), button: t('core.person.enable.button') })) return
  await act(() => $api<unknown>(at('enable'), { method: 'POST', body: {} }), t('core.person.enable.done', { name: title.value }))
}
async function endSessions() {
  if (!await confirm({ verb: t('core.person.sessions.verb'), thing: t('core.person.sessions.thing', { name: title.value }), consequence: t('core.person.sessions.consequence'), button: t('core.person.sessions.button') })) return
  await act(() => $api<unknown>(at('sessions'), { method: 'DELETE' }), t('core.person.sessions.done'))
}

// Start an erasure for somebody who asked another way (ID-35), saying how staff checked who they
// were. They still confirm it from the link sent to their address.
const CHECKS = ['in-person', 'document', 'email-reply', 'known'] as const
const erasing = ref(false)
const check = ref<string>('in-person')
const checks = computed(() => CHECKS.map(c => ({ value: c, label: t(`core.data-request.identity-checks.${c}`) })))
const DATA_REQUESTS: string = '/api/core/data-requests'
async function erase() {
  refusal.value = null
  try {
    const { id: requestId } = await $api<{ id: string }>(DATA_REQUESTS, { method: 'POST', body: { accountId: id.value, kind: 'erasure', identityCheck: check.value } })
    toast.add({ title: t('core.person.erase.done'), color: 'success' })
    await navigateTo(`/console/people/data-requests/${encodeURIComponent(requestId)}`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

// A standing is a role that opens the members' area, named by the server, or a fact, named here.
function standingLabel(s: { source: string, label?: string }) {
  if (s.label) return s.label
  const dot = s.source.indexOf('.')
  const key = `${s.source.slice(0, dot)}.facts.${s.source.slice(dot + 1)}.label`
  return te(key) ? t(key) : s.source
}

const actions = computed<DropdownMenuItem[][]>(() => {
  const p = person.value
  if (!p || p.anonymised) return []
  const groups: DropdownMenuItem[][] = []
  if (p.actions.recover) groups.push([{ label: t('core.person.recover.button'), icon: 'i-lucide-key-round', onSelect: () => { void issueLink() } }])
  if (p.actions.merge && !p.mergedInto) groups.push([{ label: t('core.person.merge'), icon: 'i-lucide-merge', to: `/console/people/merge?survivorId=${encodeURIComponent(p.id)}` }])
  const ending: DropdownMenuItem[] = []
  if (p.actions.endSessions && p.liveSessions) ending.push({ label: t('core.person.sessions.button'), icon: 'i-lucide-log-out', onSelect: () => { void endSessions() } })
  if (p.actions.disable) {
    ending.push(p.disabled
      ? { label: t('core.person.enable.button'), icon: 'i-lucide-user-check', onSelect: () => { void enable() } }
      : { label: t('core.person.disable.button'), icon: 'i-lucide-user-x', color: 'error', onSelect: () => { disabling.value = true } })
  }
  if (ending.length) groups.push(ending)
  if (p.actions.erase) groups.push([{ label: t('core.person.erase.button'), icon: 'i-lucide-eraser', color: 'error', onSelect: () => { erasing.value = true } }])
  return groups
})

const summary = computed(() => {
  const p = person.value
  if (!p) return []
  return [
    { label: t('core.person.since'), value: day(p.createdAt) },
    { label: t('core.person.last-signed-in'), value: p.lastSignedInAt ? day(p.lastSignedInAt) : t('core.person.never') },
    { label: t('core.person.origin'), value: t(`core.person.origins.${p.origin}`) },
    { label: t('core.person.sessions.live'), value: t('core.person.sessions.devices', { count: p.liveSessions }) },
  ]
})
const trail = computed(() => [{ label: t('core.navigation.people.label'), to: '/console/people' }])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: p }">
      <PageRecord
        :title="title"
        :status="{ label: t(`core.people.state.${state}`), tone: TONES[state] }"
        :actions="actions"
        :summary="summary"
        record-type="core.account"
        :record-id="p.id"
        :tabs="[{ id: 'overview', label: t('core.person.overview') }]"
        :trail="trail"
      >
        <template #aside>
          <PersonDetailsCard
            :person="p"
            :title="title"
            :may-update="p.actions.update"
            @changed="refresh()"
          />
        </template>

        <template #tab-overview>
          <div class="space-y-6">
            <RefusalNotice :refusal="refusal" />
            <UAlert
              v-if="p.disabled"
              color="warning"
              variant="subtle"
              icon="i-lucide-user-x"
              :title="t('core.person.disabled-since', { day: day(p.disabled.at) })"
              :description="p.disabled.reason ? t(`core.person.disable.reasons.${p.disabled.reason}`) : undefined"
            />
            <PersonMergeSuggestions
              v-if="p.actions.merge && !p.mergedInto && !p.anonymised"
              :account-id="p.id"
            />

            <PageSection :title="t('core.person.sign-in.title')">
              <p
                v-if="!p.passkeys.length && !p.providers.length"
                class="text-sm text-muted"
              >
                {{ t('core.person.sign-in.email-only') }}
              </p>
              <RecordList
                v-if="p.passkeys.length"
                :label="t('core.person.sign-in.passkeys')"
              >
                <RecordListItem
                  v-for="k in p.passkeys"
                  :key="k.id"
                  :name="k.label"
                  :description="k.lastUsedAt ? t('core.person.sign-in.last-used', { when: dateTime(k.lastUsedAt) }) : t('core.person.sign-in.added', { day: day(k.addedAt) })"
                />
              </RecordList>
              <p
                v-for="provider in p.providers"
                :key="provider"
                class="text-sm"
              >
                {{ t('core.person.sign-in.provider', { provider: provider === 'google' ? 'Google' : provider }) }}
              </p>
            </PageSection>

            <PageSection
              v-if="p.actions.grants"
              :title="t('core.person.roles.title')"
            >
              <template
                v-if="mayGive"
                #actions
              >
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-user-plus"
                  :label="t('core.grants.give.open')"
                  @click="giving = true"
                />
              </template>
              <p
                v-if="!liveGrants.length"
                class="text-sm text-muted"
              >
                {{ t('core.person.roles.none') }}
              </p>
              <RecordList
                v-else
                :label="t('core.person.roles.title')"
                flush
              >
                <RecordListItem
                  v-for="g in liveGrants"
                  :key="g.id"
                  :name="g.role"
                  :description="g.expiresAt ? t('core.person.roles.until', { day: day(g.expiresAt) }) : t('core.person.roles.no-end')"
                />
              </RecordList>
            </PageSection>

            <PageSection :title="t('core.person.standings.title')">
              <p
                v-if="!p.standings.length"
                class="text-sm text-muted"
              >
                {{ t('core.person.standings.none') }}
              </p>
              <template v-else>
                <p class="text-sm">
                  {{ t('core.person.standings.member') }}
                </p>
                <ul class="mt-2 list-disc space-y-1 ps-5 text-sm">
                  <li
                    v-for="s in p.standings"
                    :key="s.source"
                  >
                    {{ standingLabel(s) }}
                  </li>
                </ul>
              </template>
            </PageSection>

            <AgeMarker
              v-if="p.actions.age"
              :marker="p.age ?? null"
              :endpoint="`/api/core/accounts/${encodeURIComponent(p.id)}/age`"
              side="staff"
              @saved="refresh()"
            />

            <PersonEmergencyContacts
              v-if="p.actions.emergencyContacts"
              :account-id="p.id"
              :title="title"
            />

            <PersonAccess
              v-if="p.actions.accessScheme || p.actions.accessNeeds"
              :account-id="p.id"
              :scheme="p.accessScheme"
              :may-scheme="p.actions.accessScheme"
              :may-needs="p.actions.accessNeeds"
            />
          </div>
        </template>
      </PageRecord>

      <GiveRoleDialog
        v-if="mayGive && grantOptions"
        v-model:open="giving"
        :options="grantOptions"
        :person="{ id: p.id, name: title }"
        @changed="refreshGrants()"
      />

      <PersonReasonDialog
        v-model:open="disabling"
        v-model="reason"
        :title="t('core.person.disable.title', { name: title })"
        :description="t('core.person.disable.consequence')"
        :legend="t('core.person.disable.reason')"
        :items="reasons"
        :button="t('core.person.disable.button')"
        :act="disable"
      />

      <PersonReasonDialog
        v-model:open="erasing"
        v-model="check"
        :title="t('core.person.erase.title', { name: title })"
        :description="t('core.person.erase.description')"
        :legend="t('core.person.erase.check')"
        :items="checks"
        :button="t('core.person.erase.button')"
        :act="erase"
      />

      <UModal
        :open="!!link"
        :title="t('core.person.recover.shown-title')"
        :description="t('core.person.recover.shown-description', { when: link ? dateTime(link.expiresAt) : '' })"
        @update:open="(open: boolean) => { if (!open) link = null }"
      >
        <template #body>
          <UInput
            :model-value="link?.link"
            readonly
            :aria-label="t('core.person.recover.link')"
          />
        </template>
      </UModal>
    </template>
  </DataBoundary>
</template>
