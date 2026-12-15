<!-- One headed group of rows inside a card (a team's departments, warnings by kind): a small heading,
     then a flush list labelled by it. No wrapper, so a group's list meets the card's edges as a lone one does. -->
<script setup lang="ts">
defineProps<{ title: string }>()
const id = useId()
</script>

<template>
  <h3
    :id="id"
    class="text-sm font-semibold text-highlighted"
  >
    {{ title }}
  </h3>
  <RecordList
    flush
    :labelled-by="id"
  >
    <slot />
  </RecordList>
</template>
