<!-- PD-34: how many of a production's tasks are past their due date, on the console's productions list. -->
<script setup lang="ts">
// The list id and query arrive too; one request serves the page, so they are not needed here.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ rowId: string }>()
const row = useProductionColumns(() => props.rowId)
</script>

<template>
  <span
    v-if="row.overdue !== undefined"
    :class="row.overdue ? 'font-medium text-warning' : 'text-muted'"
  >{{ row.overdue }}</span>
</template>
