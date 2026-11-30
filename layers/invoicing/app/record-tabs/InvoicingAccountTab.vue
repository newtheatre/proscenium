<!-- The Invoicing tab on a person's account (IE-29): their standing terms and the address invoices print. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <InvoicingPartyTerms
    module="core"
    :party-id="recordId"
  />
</template>
