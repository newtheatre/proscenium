<!-- The People tab on a production (S1, UI-47): the team and the credits in one list, standing in for
     core's Credits tab. By credit section in the programme's order; a row is a team member with their
     position and credit, or someone credited only; dragged or moved from the menu into order; those who
     left sit below a divider. Leads add people and change positions; credits change as on core's tab. -->
<script setup lang="ts">
const props = defineProps<{ recordId: string }>()
const { t } = useT()
const helpId = useId()
const {
  team, status, error, refresh, people, count, refusal, creditsHidden, moved, sections,
  describe, marks, training, actions, place, addMember, editCredit, saved, left,
  memberDialog, member, offered, leaveDialog, leaving, creditDialog, credit,
} = await useProductionPeople(props.recordId)
</script>

<template>
  <DataBoundary
    :data="team"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageSection
        :title="t('productions.people.title')"
        :description="t('productions.people.description', { count })"
      >
        <template #actions>
          <UButton
            :label="t('productions.people.add-credit')"
            icon="i-lucide-scroll-text"
            color="neutral"
            variant="outline"
            :disabled="!sections.some(s => !s.retired)"
            @click="editCredit(null)"
          />
          <UButton
            v-if="d.canManage"
            :label="t('productions.people.add')"
            icon="i-lucide-user-plus"
            @click="addMember()"
          />
        </template>
        <div class="space-y-4">
          <RefusalNotice :refusal="refusal" />
          <UAlert
            v-if="d.canManage && d.current.length && d.noLead"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="t('productions.team.no-lead')"
            :description="t('productions.team.no-lead-help')"
          />
          <UAlert
            v-if="d.credited.length"
            color="neutral"
            variant="subtle"
            icon="i-lucide-user-round-plus"
            :title="t('productions.team.credited-title', { count: d.credited.length })"
            :description="t('productions.people.credited-help')"
          />
          <UAlert
            v-if="creditsHidden && count"
            color="neutral"
            variant="subtle"
            icon="i-lucide-eye-off"
            :title="t('productions.people.not-public')"
          />
          <EmptyState
            v-if="!count && !people.left.length"
            icon="i-lucide-users"
            :title="t('productions.people.empty')"
            :description="d.canManage ? t('productions.people.empty-help') : undefined"
          />
          <template
            v-for="g in people.groups"
            :key="g.id"
          >
            <h3
              class="text-sm font-semibold text-highlighted"
            >
              {{ t('productions.people.group', { section: g.label, count: g.rows.length }) }}
            </h3>
            <SortableList
              flush
              :label="g.label"
              @reorder="({ from, to }) => place(g, from, to)"
            >
              <SortableRow
                v-for="(row, i) in g.rows"
                :id="row.credit!.id"
                :key="row.key"
                :index="i"
                :name="row.name"
                :description="describe(row)"
              >
                <template #leading>
                  <IconButton
                    v-if="g.rows.length > 1"
                    :data-drag-handle="row.credit!.id"
                    icon="i-lucide-grip-vertical"
                    size="sm"
                    class="cursor-grab touch-none"
                    :label="t('productions.people.drag', { name: row.name })"
                    :aria-describedby="helpId"
                  />
                </template>
                <UBadge
                  v-for="mark in marks(row)"
                  :key="mark.label"
                  v-bind="mark"
                />
                <RowActions
                  :items="actions(row, { group: g, index: i })"
                  :label="t('productions.team.actions', { name: row.name })"
                />
                <template
                  v-if="training(row)"
                  #below
                >
                  <p class="text-sm text-muted">
                    {{ training(row) }}
                  </p>
                </template>
              </SortableRow>
            </SortableList>
          </template>
          <RecordListGroup
            v-if="people.uncredited.length"
            :title="t('productions.people.uncredited', { count: people.uncredited.length })"
          >
            <RecordListItem
              v-for="row in people.uncredited"
              :key="row.key"
              :name="row.name"
              :description="describe(row)"
            >
              <UBadge
                v-for="mark in marks(row)"
                :key="mark.label"
                v-bind="mark"
              />
              <RowActions
                :items="actions(row)"
                :label="t('productions.team.actions', { name: row.name })"
              />
            </RecordListItem>
          </RecordListGroup>
          <CollapsibleDivider
            :label="t('productions.team.left-heading')"
            :count="people.left.length"
          >
            <RecordList
              flush
              :label="t('productions.team.left-heading')"
            >
              <RecordListItem
                v-for="row in people.left"
                :key="row.key"
                :name="row.name"
                :description="describe(row)"
                muted
              >
                <UBadge
                  v-for="mark in marks(row)"
                  :key="mark.label"
                  v-bind="mark"
                />
                <RowActions
                  :items="actions(row)"
                  :label="t('productions.team.actions', { name: row.name })"
                />
              </RecordListItem>
            </RecordList>
          </CollapsibleDivider>
          <span
            :id="helpId"
            class="sr-only"
          >{{ t('productions.people.order-help') }}</span>
          <span
            class="sr-only"
            aria-live="polite"
          >{{ moved }}</span>
        </div>
      </PageSection>
      <ProductionsTeamDialog
        v-model:open="memberDialog"
        :production-id="recordId"
        :member="member"
        :credited="offered"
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
      <ProductionCreditDialog
        v-model:open="creditDialog"
        :production-id="recordId"
        :credit="credit"
        :sections="sections"
        @saved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
