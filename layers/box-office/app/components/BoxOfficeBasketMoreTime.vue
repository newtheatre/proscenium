<!-- More time on a basket (BO-24): in its last minute, a warning with one button that adds the
     theatre's extension to the hold, once. Changing the basket never adds time. -->
<script setup lang="ts">
const props = defineProps<{ orderId: string, headers: Record<string, string>, /** Seconds the extension adds. */ by: number }>()
const emit = defineEmits<{ extended: [expiresAt: number] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const minutes = computed(() => Math.round(props.by / 60))
const busy = ref(false)

async function extend() {
  refusal.value = null
  busy.value = true
  try {
    const done = await $api<{ expiresAt: number }>(`/api/box-office/baskets/${encodeURIComponent(props.orderId)}/extend`, { method: 'POST', body: {}, headers: { ...props.headers, 'idempotency-key': crypto.randomUUID() } })
    emit('extended', done.expiresAt)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-2">
    <UAlert
      color="warning"
      variant="subtle"
      icon="i-lucide-timer"
      :title="t('box-office.basket.more-time.title')"
      :actions="[{ label: t('box-office.basket.more-time.button', { count: minutes }), color: 'neutral', variant: 'outline', loading: busy, onClick: extend }]"
    />
    <RefusalNotice :refusal="refusal" />
  </div>
</template>
