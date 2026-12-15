<!-- PD-34: the rights chip on the console's productions list, for the theatre's own productions. -->
<script setup lang="ts">
// The list id and query arrive too; one request serves the page, so they are not needed here.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ rowId: string }>()
const { t } = useT()
const row = useProductionColumns(() => props.rowId)
const TONES = { secured: 'success', open: 'warning', none: 'neutral' } as const
</script>

<template>
  <StatusBadge
    v-if="row.rights"
    :label="t(`productions.list-columns.rights.${row.rights}`)"
    :tone="TONES[row.rights]"
  />
</template>
