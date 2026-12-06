<!-- The Team tab on a production (S1, PD-02): who holds which position, by department in the vocabulary's
     order, with each credit's visibility. Leads add, change and see people leave; those who left sit below a divider. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { CreditedRow, TeamPage, TeamRow } from '../../shared/productions'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { offer } = useUndo()
const toast = useToast()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<TeamPage>(() => `/api/productions/${encodeURIComponent(props.recordId)}/team`, { key: `productions:team:${props.recordId}` })

const groups = computed(() => teamByDepartment(data.value?.current ?? []))
const position = (m: TeamRow) => m.characterName ? t('productions.team.as-character', { position: m.positionName, character: m.characterName }) : m.positionName
const describe = (m: TeamRow) => [position(m), m.leftOn ? t('productions.team.joined-left', { joined: day(m.joinedOn), left: day(m.leftOn) }) : t('productions.team.joined-on', { date: day(m.joinedOn) })].join(' · ')
const credit = (m: TeamRow) => m.creditVisibility === null ? t('productions.team.credit-none') : t(`productions.team.credit-${m.creditVisibility}`)

const editing = ref<TeamRow | null>(null)
const leaving = ref<TeamRow | null>(null)
const dialog = ref(false)
const leaveDialog = ref(false)
const crediting = ref<CreditedRow | null>(null)
function edit(m: TeamRow | null, credited: CreditedRow | null = null) {
  editing.value = m
  crediting.value = credited
  dialog.value = true
}
function leave(m: TeamRow) {
  leaving.value = m
  leaveDialog.value = true
}
async function saved(message: string) {
  await refresh()
  offer(message)
}
async function left(message: string, noLead: boolean) {
  await refresh()
  toast.add({ title: message, description: noLead ? t('productions.team.no-lead-left') : undefined, color: noLead ? 'warning' : 'success' })
}
const actions = (m: TeamRow): DropdownMenuItem[][] => data.value?.canManage
  ? [
      [{ label: t('productions.team.change-short'), icon: 'i-lucide-pencil', onSelect: () => edit(m) }],
      [{ label: t('productions.team.leave'), icon: 'i-lucide-user-minus', color: 'error' as const, onSelect: () => leave(m) }],
    ]
  : []
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <div class="space-y-6">
        <UAlert
          v-if="d.canManage && d.current.length && d.noLead"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('productions.team.no-lead')"
          :description="t('productions.team.no-lead-help')"
        />
        <PageSection
          :title="t('productions.team.title')"
          :description="t('productions.team.description')"
        >
          <template
            v-if="d.canManage"
            #actions
          >
            <UButton
              :label="t('productions.team.add')"
              icon="i-lucide-user-plus"
              color="neutral"
              variant="outline"
              @click="edit(null)"
            />
          </template>
          <EmptyState
            v-if="!d.current.length"
            icon="i-lucide-users"
            :title="t('productions.team.empty')"
            :description="d.canManage ? t('productions.team.empty-help') : undefined"
          />
          <template v-else>
            <template
              v-for="g in groups"
              :key="g.id"
            >
              <h3 class="text-sm font-semibold text-highlighted">
                {{ g.label }}
              </h3>
              <RecordList
                :label="g.label"
                flush
              >
                <RecordListItem
                  v-for="m in g.members"
                  :key="m.teamMemberId"
                  :name="m.name"
                  :description="describe(m)"
                >
                  <UBadge
                    v-if="m.lead"
                    :label="t('productions.team.lead')"
                    color="neutral"
                    variant="subtle"
                  />
                  <UBadge
                    v-if="d.underEighteen.includes(m.accountId)"
                    :label="t('productions.team.under-18')"
                    color="warning"
                    variant="subtle"
                  />
                  <UBadge
                    :label="credit(m)"
                    color="neutral"
                    variant="outline"
                  />
                  <UBadge
                    v-if="d.training[m.teamMemberId]"
                    :label="t('productions.team.training-needed')"
                    color="warning"
                    variant="subtle"
                    icon="i-lucide-graduation-cap"
                  />
                  <RowActions
                    :items="actions(m)"
                    :label="t('productions.team.actions', { name: m.name })"
                  />
                  <template
                    v-if="d.training[m.teamMemberId]"
                    #below
                  >
                    <p class="text-sm text-muted">
                      {{ d.training[m.teamMemberId]!.map(g => g.reason ?? g.label).join(' ') }}
                    </p>
                  </template>
                </RecordListItem>
              </RecordList>
            </template>
          </template>
        </PageSection>
        <PageSection
          v-if="d.credited.length"
          :title="t('productions.team.credited-title', { count: d.credited.length })"
          :description="t('productions.team.credited-help')"
        >
          <RecordList
            :label="t('productions.team.credited-label')"
            flush
          >
            <RecordListItem
              v-for="c in d.credited"
              :key="c.creditId"
              icon="i-lucide-user-round-plus"
              :name="c.name"
              :description="c.role"
            >
              <UButton
                size="sm"
                variant="outline"
                color="neutral"
                :label="t('productions.team.add-short')"
                @click="edit(null, c)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <CollapsibleDivider
          :label="t('productions.team.left-heading')"
          :count="d.left.length"
        >
          <RecordList :label="t('productions.team.left-heading')">
            <RecordListItem
              v-for="m in d.left"
              :key="m.teamMemberId"
              :name="m.name"
              :description="describe(m)"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
      <ProductionsTeamDialog
        v-model:open="dialog"
        :production-id="recordId"
        :member="editing"
        :credited="crediting"
        :positions="d.positions"
        :offer-credits="d.offerCredits"
        @saved="saved"
      />
      <ProductionsLeaveDialog
        v-model:open="leaveDialog"
        :production-id="recordId"
        :member="leaving"
        @left="left"
      />
    </template>
  </DataBoundary>
</template>
