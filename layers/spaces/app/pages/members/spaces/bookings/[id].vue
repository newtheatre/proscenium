<!-- One room booking on the members' side (spec part 5, "A booking"; SP-18), reached from My bookings. -->
<script setup lang="ts">
const { t } = useT()
</script>

<template>
  <SpacesBookingRecord
    base="/members/spaces/bookings"
    :trail="[{ label: t('spaces.mine.title'), to: '/members/spaces/bookings' }]"
  />
</template>
