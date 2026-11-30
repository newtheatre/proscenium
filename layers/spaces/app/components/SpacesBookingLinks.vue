<!-- What other modules hold this booking for (spaces.booking-link), such as a company's hire. On the
     booking every link shows; before a move or a cancellation, only those already agreed. -->
<script setup lang="ts">
export interface BookingLink { bookingId: string, what: string, to: string | null, agreed: boolean }

const props = defineProps<{ links: BookingLink[], agreedOnly?: boolean }>()
const { t } = useT()
const shown = computed(() => props.agreedOnly ? props.links.filter(l => l.agreed) : props.links)
</script>

<template>
  <UAlert
    v-for="link in shown"
    :key="link.what"
    :color="link.agreed ? 'warning' : 'neutral'"
    variant="subtle"
    icon="i-lucide-link"
    :title="t(link.agreed ? 'spaces.booking-page.linked-agreed' : 'spaces.booking-page.linked', { what: link.what })"
    :actions="link.to ? [{ label: t('spaces.booking-page.see-linked'), to: link.to, color: 'neutral', variant: 'outline' }] : undefined"
  />
</template>
