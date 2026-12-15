<!-- The door's mark for a booking whose buyer shares their access needs for the night (BO-19): only
     that there are some. What they are is for the duty manager's Needs tonight panel, which records each read. -->
<script setup lang="ts">
const { t } = useT()
</script>

<template>
  <StatusBadge
    tone="neutral"
    :label="t('box-office.door.access-mark')"
  />
</template>
