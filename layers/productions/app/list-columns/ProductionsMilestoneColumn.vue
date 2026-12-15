<!-- PD-34: a production's next open milestone and its date, on the console's productions list. -->
<script setup lang="ts">
// The list id and query arrive too; one request serves the page, so they are not needed here.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ rowId: string }>()
const { t } = useT()
const { day } = useDates()
const row = useProductionColumns(() => props.rowId)
</script>

<template>
  <span
    v-if="row.nextMilestone"
    class="text-sm"
  >{{ t('productions.list-columns.milestone.value', { title: row.nextMilestone.title, date: day(row.nextMilestone.dueOn) }) }}</span>
</template>
