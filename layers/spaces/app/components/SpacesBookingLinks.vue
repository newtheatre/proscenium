<!-- What other modules hold this booking for (spaces.booking-link), such as a company's hire. On the
     booking every link shows; before a move or a cancellation, only those already agreed. -->
<script setup lang="ts">
import type { BookingLink } from '../../shared/booking-link'

// `own`: the booker reads their own wording, since for a hire they are often the hirer's contact.
const props = defineProps<{ links: BookingLink[], agreedOnly?: boolean, own?: boolean }>()
const { t } = useT()
const shown = computed(() => props.agreedOnly ? props.links.filter(l => l.agreed) : props.links)
</script>

<template>
  <UAlert
    v-for="(link, i) in shown"
    :key="`${link.bookingId}-${i}`"
    :color="link.agreed ? 'warning' : 'neutral'"
    variant="subtle"
    icon="i-lucide-link"
    :title="t(!link.agreed ? 'spaces.booking-page.linked' : own ? 'spaces.booking-page.linked-agreed-own' : 'spaces.booking-page.linked-agreed', { what: link.what })"
    :actions="link.to ? [{ label: t('spaces.booking-page.see-linked'), to: link.to, color: 'neutral', variant: 'outline' }] : undefined"
  />
</template>
