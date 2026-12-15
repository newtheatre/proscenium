<script setup lang="ts">
defineProps<{ count?: number }>()
const drafts = ['Hamlet', 'The Seagull', 'Twelfth Night', 'Woyzeck'].map((title, i) => ({ id: `d${i}`, title, detail: `Draft ${i + 1}`, to: `/console/gallery/drafts?draft=d${i}` }))
</script>

<template>
  <HomeCardLink
    :text="`${count} sample drafts are waiting.`"
    to="/console/gallery/drafts"
    action="Review drafts"
  >
    <HomeCardList :items="drafts" />
  </HomeCardLink>
</template>
