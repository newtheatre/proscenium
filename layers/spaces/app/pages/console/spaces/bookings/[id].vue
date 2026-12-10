<!-- One room booking in the console (spec part 6, "Console"), where an approver who is not a member
     opens a request they are asked to decide, from its message or the Booking requests queue (SP-W1). -->
<script setup lang="ts">
const { t } = useT()
</script>

<template>
  <SpacesBookingRecord
    base="/console/spaces/bookings"
    :trail="[{ label: t('spaces.navigation.requests.label'), to: '/console/spaces/requests' }]"
  />
</template>
