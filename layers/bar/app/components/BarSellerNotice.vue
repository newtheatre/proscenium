<!-- What the till says about the outlet's sell requirement for this seller (BAR-23): refused with the
     source's reason and remedy, allowed by a manager for tonight, or not checked while its module is off. -->
<script setup lang="ts">
export interface SellerVerdict { required: boolean, met: boolean, unavailable: boolean, overridden: boolean, reason?: string, remedy?: { label: string, to: string } }
const props = defineProps<{ verdict: SellerVerdict }>()
const { t } = useT()
const shown = computed(() => props.verdict.required && (!props.verdict.met || props.verdict.unavailable || props.verdict.overridden))
</script>

<template>
  <UAlert
    v-if="shown && !verdict.met"
    color="error"
    variant="subtle"
    icon="i-lucide-shield-x"
    :title="verdict.reason ?? t('bar.desk.seller.not-met')"
    :description="t('bar.desk.seller.not-met-help')"
    :actions="verdict.remedy ? [{ label: verdict.remedy.label, to: verdict.remedy.to, color: 'neutral', variant: 'outline' }] : []"
    role="status"
  />
  <UAlert
    v-else-if="shown"
    color="neutral"
    variant="subtle"
    icon="i-lucide-info"
    :description="verdict.overridden ? t('bar.desk.seller.allowed') : t('bar.desk.seller.unavailable')"
  />
</template>
