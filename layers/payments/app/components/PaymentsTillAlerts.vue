<!-- What the till says about linked tills above its panels: another device's sale arrived while this one
     had items too, this device has lost the others, or the payment is being taken on another device. -->
<script setup lang="ts">
defineProps<{
  /** The device whose sale clashes with this one's, by name. */
  clash: string | null
  adrift: boolean
  /** The device taking the payment, by name, where it is not this one. */
  elsewhere: string | null
}>()
const emit = defineEmits<{ 'keep-mine': [], 'keep-theirs': [], 'carry-on': [] }>()
const { t } = useT()
</script>

<template>
  <UAlert
    v-if="clash !== null"
    class="mb-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-link"
    :title="t('payments.screens.till.linked.clash', { name: clash })"
    :description="t('payments.screens.till.linked.clash-help')"
    :actions="[
      { label: t('payments.screens.till.linked.keep-mine'), color: 'neutral', variant: 'outline', onClick: () => emit('keep-mine') },
      { label: t('payments.screens.till.linked.keep-theirs', { name: clash }), onClick: () => emit('keep-theirs') },
    ]"
  />
  <UAlert
    v-if="adrift"
    class="mb-6"
    color="warning"
    variant="subtle"
    icon="i-lucide-unlink"
    data-testid="till-not-in-sync"
    :title="t('payments.screens.till.linked.adrift')"
    :description="t('payments.screens.till.linked.adrift-help')"
    :actions="[{ label: t('payments.screens.till.linked.carry-on'), color: 'neutral', variant: 'outline', onClick: () => emit('carry-on') }]"
  />
  <UAlert
    v-if="elsewhere !== null"
    class="mb-6"
    color="info"
    variant="subtle"
    icon="i-lucide-link"
    :title="t('payments.screens.till.linked.sale-elsewhere', { name: elsewhere })"
  />
</template>
