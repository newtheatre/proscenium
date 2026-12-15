<!-- The Invoicing tab on a company (IE-29): its standing terms, set once here and never on a second screen. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <InvoicingPartyTerms
    module="companies"
    :party-id="recordId"
  />
</template>
