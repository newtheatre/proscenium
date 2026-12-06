<!-- My membership (MEM-10, MEM-11, MEM-33): what the person holds and until when, their member
     number, and the schemes they can join. A free scheme with nothing to check is joined here in one
     step, as is one that checks a list (a student ID, or a verified address); a scheme with an
     application form is applied for on its join page, where the form is. A scheme that requires payment shows its fee, and joining it
     goes on to the Pay page; an application waiting for its fee offers Pay from here. Each scheme says
     how long it lasts and what it costs, and Join asks once more, in a dialog, before anything happens;
     a reference the list does not hold is said beside its field. The card (MEM-33, MEM-51) opens full screen with a code that
     Box office signs each time it is opened; without Box office it shows no code. -->
<script setup lang="ts">
import type { MembershipRenewAsks as RenewAsks, OfferedScheme } from '../../../utils/membership-join'

interface Fee { amountMinor: number, currency: string }
interface Mine { card: boolean, fields: boolean, applications: { id: string, schemeId: string, schemeName: string, appliedAt: number, waiting: 'staff' | 'address' | 'approval' | 'payment', reason: string | null, charge: { state: string, amountMinor: number, currency: string } | null }[], number: { label: string, since: string } | null, memberships: { id: string, schemeId: string, schemeName: string, side: string, length: string | null, startsOn: string, endsOn: string | null, mayEnd: boolean, renewal: { opensOn: string, closesOn: string, open: boolean, asks?: RenewAsks | null } | null, renewed: boolean, status: 'upcoming' | 'current' | 'in-grace' | 'lapsed' }[] }
type Offered = OfferedScheme

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day } = useDates()
const toast = useToast()
const mine = await useAPI<Mine>('/api/membership/mine', { key: 'membership:mine' })
const offered = await useAPI<{ schemes: Offered[] }>('/api/membership/schemes', { key: 'membership:offered' })

const TONE = { 'upcoming': 'info', 'current': 'success', 'in-grace': 'warning', 'lapsed': 'neutral' } as const
// Sent here from the members' area, which is for members only: say why, and when theirs ended.
const route = useRoute()
const fromMembersArea = computed(() => route.query.from === 'members')
const lastEnded = computed(() => {
  const all = mine.data.value?.memberships ?? []
  if (all.some(m => m.status !== 'lapsed')) return null
  return all.filter(m => m.status === 'lapsed' && m.endsOn).sort((a, b) => b.endsOn!.localeCompare(a.endsOn!))[0] ?? null
})
// The membership whose details are filled in here (MEM-34): the one held now, or the next.
const detailsFor = computed(() => (mine.data.value?.memberships ?? []).find(m => m.status !== 'lapsed') ?? null)
const held = computed(() => new Set([...(mine.data.value?.memberships ?? []).filter(m => m.status !== 'lapsed').map(m => m.schemeId), ...(mine.data.value?.applications ?? []).map(a => a.schemeId)]))
const joinable = computed(() => (offered.data.value?.schemes ?? []).filter(s => !held.value.has(s.id)))
/** Why an application waits on the theatre, in the applicant's words: a reason for a check, or `approval` for the form's decision. */
const waitingText = (reason: string | null | undefined) => t(reason === 'entry-already-used' || reason === 'name-differs' || reason === 'not-on-list' || reason === 'approval' ? `membership.screens.mine.waiting-${reason}` : 'membership.screens.mine.waiting-staff')
const applicationLine = (a: Mine['applications'][number]) => {
  if (a.waiting === 'payment' && a.charge) return t('membership.screens.mine.waiting-payment', { amount: money(a.charge) })
  if (a.waiting === 'address') return t('membership.screens.mine.waiting-address')
  return waitingText(a.waiting === 'approval' ? 'approval' : a.reason)
}
// One card: a membership that follows on from one held now is not shown as a second card.
const cardFor = (m: Mine['memberships'][number]) => m.status === 'current' || m.status === 'in-grace' || (m.status === 'upcoming' && !(mine.data.value?.memberships ?? []).some(o => o.schemeId === m.schemeId && (o.status === 'current' || o.status === 'in-grace')))
/** A held membership's line: when it starts if it has not yet, until when, and its renewal. */
const heldLine = (m: Mine['memberships'][number]) => [
  m.status === 'upcoming' ? t('membership.screens.mine.from', { date: day(m.startsOn) }) : '',
  m.endsOn ? t('membership.screens.mine.until', { date: day(m.endsOn) }) : t('membership.screens.mine.no-end'),
  m.renewed ? t('membership.screens.mine.already-renewed') : m.renewal && !m.renewal.open && m.status !== 'lapsed' ? t('membership.screens.mine.renewal-opens', { date: day(m.renewal.opensOn) }) : '',
].filter(Boolean).join(' · ')
const { money: moneyText } = useMoneyText()
const money = (fee: Fee) => moneyText(fee.amountMinor, fee.currency)
const terms = (s: Offered) => schemeTerms(s, { money, free: t('membership.screens.mine.free'), noEnd: t('membership.screens.mine.no-end') })

// Joining: Join opens a dialog that says what is being joined and holds the join form, the same
// form as the scheme's join page.
const joining = ref<Offered | null>(null)
const openJoin = (s: Offered) => joining.value = s
function joined() {
  joining.value = null
  void mine.refresh()
}
const { confirm } = useConfirm()
async function endMine(m: Mine['memberships'][number]) {
  if (!(await confirm({ verb: t('membership.screens.mine.verb-end'), thing: m.schemeName, consequence: t(m.side === 'members' ? 'membership.screens.mine.confirm-end-members' : 'membership.screens.mine.confirm-end'), button: t('membership.screens.mine.end') }))) return
  try {
    await $api(`/api/membership/mine/${m.id}/end` as string, { method: 'POST', body: {} })
    toast.add({ title: t('membership.screens.mine.ended'), color: 'success' })
    // The header and the members' area follow the viewer: refreshed, a lost members' side goes at once.
    await refreshNuxtData()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
// Renewing opens a dialogue with the scheme's own lengths and, where it asks again, the reference.
const renewing = ref<{ id: string, schemeName: string, asks: RenewAsks | null } | null>(null)
const openRenew = (m: Mine['memberships'][number]) => renewing.value = { id: m.id, schemeName: m.schemeName, asks: m.renewal?.asks ?? null }
async function renewed() {
  renewing.value = null
  await mine.refresh()
}
// The card: shown full screen, with a code signed by the current key every time it is opened.
const showing = ref<Mine['memberships'][number] | null>(null)
async function withdraw(a: Mine['applications'][number]) {
  if (!(await confirm({ verb: t('membership.screens.mine.verb-withdraw'), thing: a.schemeName, consequence: t('membership.screens.mine.confirm-withdraw'), button: t('membership.screens.mine.withdraw') }))) return
  try {
    await $api(`/api/membership/mine/${a.id}/withdraw` as string, { method: 'POST', body: {} })
    toast.add({ title: t('membership.screens.mine.withdrawn', { scheme: a.schemeName }), color: 'success' })
    await mine.refresh()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
</script>

<template>
  <PageFrame
    :title="t('membership.navigation.mine.label')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="mine.data.value"
      :status="mine.status.value"
      :error="mine.error.value"
      @retry="mine.refresh()"
    >
      <div class="space-y-6">
        <UAlert
          v-if="fromMembersArea"
          color="info"
          variant="subtle"
          icon="i-lucide-id-card"
          :title="lastEnded ? t('membership.members-area.ended', { scheme: lastEnded.schemeName, date: day(lastEnded.endsOn!) }) : t('membership.members-area.not-member')"
          :description="lastEnded ? t('membership.members-area.ended-help') : t('membership.members-area.not-member-help')"
        />
        <PageSection
          v-if="mine.data.value?.memberships.length"
          :title="t('membership.screens.mine.held')"
        >
          <FactStrip
            v-if="mine.data.value.number"
            :facts="[{ label: t('membership.screens.mine.number'), value: mine.data.value.number.label }, { label: t('membership.screens.mine.since'), value: day(mine.data.value.number.since) }]"
          />
          <RecordList :label="t('membership.screens.mine.held')">
            <RecordListItem
              v-for="m in mine.data.value.memberships"
              :key="m.id"
              :name="m.schemeName"
              :description="heldLine(m)"
              :muted="m.status === 'lapsed'"
            >
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge
                  :tone="TONE[m.status]"
                  :label="t(`membership.screens.derived.${m.status}`)"
                />
                <UButton
                  v-if="mine.data.value.card && cardFor(m)"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-qr-code"
                  :label="t('membership.screens.mine.show-card')"
                  @click="showing = m"
                />
                <UButton
                  v-if="m.renewal?.open"
                  size="sm"
                  :label="t('membership.screens.mine.renew')"
                  @click="openRenew(m)"
                />
                <RowActions
                  :items="m.mayEnd && m.status !== 'lapsed' ? [[{ label: t('membership.screens.mine.end'), icon: 'i-lucide-log-out', color: 'error' as const, onSelect: () => endMine(m) }]] : []"
                  :label="t('membership.screens.mine.actions', { scheme: m.schemeName })"
                />
              </div>
            </RecordListItem>
          </RecordList>
        </PageSection>

        <PageSection
          v-if="mine.data.value?.fields && detailsFor"
          :title="t('membership.screens.mine.details')"
          :description="t('membership.screens.mine.details-help')"
        >
          <FormsRecordFields
            slot-id="membership.member-fields"
            :subject="detailsFor.id"
          />
        </PageSection>

        <PageSection
          v-if="mine.data.value?.applications.length"
          :title="t('membership.screens.mine.applications')"
        >
          <RecordList
            flush
            :label="t('membership.screens.mine.applications')"
          >
            <RecordListItem
              v-for="a in mine.data.value.applications"
              :key="a.id"
              :name="a.schemeName"
              :description="applicationLine(a)"
            >
              <UButton
                v-if="a.waiting === 'address'"
                size="sm"
                to="/account/details"
                :label="t('membership.screens.mine.add-address')"
              />
              <UButton
                v-if="a.waiting === 'payment' && a.charge"
                size="sm"
                :to="`/account/membership/${a.id}/pay`"
                :label="t('membership.screens.mine.pay', { amount: money(a.charge) })"
              />
              <UButton
                color="neutral"
                variant="ghost"
                size="sm"
                :label="t('membership.screens.mine.withdraw')"
                @click="withdraw(a)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>

        <PageSection
          :title="t('membership.screens.mine.join-title')"
        >
          <p
            v-if="!joinable.length"
            class="text-sm text-muted"
          >
            {{ t('membership.screens.mine.nothing-to-join') }}
          </p>
          <RecordList
            v-else
            flush
            :label="t('membership.screens.mine.join-title')"
          >
            <RecordListItem
              v-for="s in joinable"
              :key="s.id"
              :name="s.name"
            >
              <template #description>
                <MarkdownText
                  v-if="s.summary"
                  :text="s.summary"
                  inline
                /><template v-if="s.summary && terms(s)">
                  ·
                </template>{{ terms(s) }}
              </template>
              <span
                v-if="s.joinMode === 'staff-only'"
                class="text-sm text-muted"
              >{{ t('membership.screens.mine.staff-only') }}</span>
              <span
                v-else-if="!s.online"
                class="text-sm text-muted"
              >{{ t('membership.screens.mine.not-online') }}</span>
              <UButton
                v-else-if="s.applicationForm"
                color="neutral"
                variant="outline"
                :label="t('membership.screens.mine.apply')"
                :aria-label="t('membership.screens.mine.apply-scheme', { scheme: s.name })"
                :to="`/join/${s.key}`"
              />
              <UButton
                v-else
                color="neutral"
                variant="outline"
                :label="t('membership.screens.mine.join')"
                :aria-label="t('membership.screens.mine.join-scheme', { scheme: s.name })"
                @click="openJoin(s)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
    <MembershipRenewModal
      :renewing="renewing"
      @close="renewing = null"
      @renewed="renewed"
    />
    <MembershipJoinModal
      :scheme="joining"
      @close="joining = null"
      @applied="joined"
    />
    <MembershipCardModal
      :membership="showing"
      :number="mine.data.value?.number?.label"
      @close="showing = null"
    />
  </PageFrame>
</template>
