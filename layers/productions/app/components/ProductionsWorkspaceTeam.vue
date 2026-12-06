<!-- The workspace's Team tab (S15): who holds which position, by department, then the contact sheet
     (PD-08). A lead gets the production's own Team tab, so the team is run from here too. -->
<script setup lang="ts">
import type { TeamRow } from '../../shared/productions'

const props = defineProps<{ team: TeamRow[], productionId: string, underEighteen: string[], manage?: boolean }>()
const { t } = useT()
const groups = computed(() => teamByDepartment(props.team))
const position = (m: TeamRow) => m.characterName ? t('productions.team.as-character', { position: m.positionName, character: m.characterName }) : m.positionName
</script>

<template>
  <div
    v-if="manage"
    class="space-y-6"
  >
    <ProductionsTeamTab :record-id="productionId" />
    <ProductionsContactSheet :production-id="productionId" />
  </div>
  <EmptyState
    v-else-if="!team.length"
    icon="i-lucide-users"
    :title="t('productions.team.empty')"
  />
  <div
    v-else
    class="space-y-6"
  >
    <PageSection
      v-for="g in groups"
      :key="g.id"
      :title="g.label"
    >
      <RecordList
        :label="g.label"
        flush
      >
        <RecordListItem
          v-for="m in g.members"
          :key="m.teamMemberId"
          :name="m.name"
          :description="position(m)"
        >
          <UBadge
            v-if="m.lead"
            :label="t('productions.team.lead')"
            color="neutral"
            variant="subtle"
          />
          <UBadge
            v-if="underEighteen.includes(m.accountId)"
            :label="t('productions.team.under-18')"
            color="warning"
            variant="subtle"
          />
        </RecordListItem>
      </RecordList>
    </PageSection>
    <ProductionsContactSheet :production-id="productionId" />
  </div>
</template>
