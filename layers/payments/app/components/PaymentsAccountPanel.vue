<!-- One provider account's details, in the slide-over on Providers and readers: missing keys, the
     notification address, its keys, its card readers and, in test mode, a test payment. -->
<script setup lang="ts">
interface Provider { id: string, capabilities: string[], methods: { method: string, channels: string[] }[], pairsReaders: boolean }
interface Key { name: string, source: 'saved' | 'saved-for-module' | null, hint: string | null, start?: string | null }
interface Account { id: string, provider: string, label: string, channels: string[], mode: 'live' | 'test', externalRef: string | null, active: boolean, keys: Key[], missingKeys: string[] }
type Next = { kind: 'redirect' | 'handoff', url: string } | { kind: 'client-secret', provider: string, secret: string, publishableKey: string } | { kind: 'waiting-for-reader' } | { kind: 'none' }
interface TestRun { busy: boolean, intentId?: string, next?: Next, state?: string, readerId?: string, refusal?: ReturnType<ReturnType<typeof useRefusal>['toRefusal']> }

const props = defineProps<{ account: Account, provider: Provider | undefined }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()

const origin = useRequestURL().origin
const webhookAddress = computed(() => `${origin}/api/payments/webhooks/${props.account.id}`)
// Where a test card that needs its bank's page comes back to: Providers and readers.
const returnUrl = `${origin}/admin/modules/payments/providers`

// An account's keys, typed here instead of in Cloudflare, on the KeysCard every page uses.
const keyId = (name: string) => name.toLowerCase().replaceAll('_', '-')
const keyLabel = (name: string) => t(`payments.screens.providers.keys.${keyId(name)}.label`)
const keyItems = computed(() => props.account.keys.map(k => ({ ...k, label: keyLabel(k.name), help: t(`payments.screens.providers.keys.${keyId(k.name)}.help`) })))

// A test payment on a test-mode account; kept while the slide-over is closed and opened again.
const readers = ref<{ id: string, label: string }[]>([])
const run = useState<TestRun>(`payments:test-payment:${props.account.id}`, () => ({ busy: false }))
async function testPayment() {
  const method = props.provider?.methods.some(m => m.method === 'card_reader') ? 'card_reader' : 'card_online'
  run.value.busy = true
  run.value.refusal = undefined
  try {
    const result = await $api<{ intentId: string, next: Next, state: string }>(`/api/payments/providers/${props.account.id}/test-payment` as string, { method: 'POST', body: { method, readerId: method === 'card_reader' ? run.value.readerId : undefined }, headers: { 'idempotency-key': crypto.randomUUID() } })
    Object.assign(run.value, { intentId: result.intentId, next: result.next, state: result.state })
  }
  catch (e) {
    run.value.refusal = toRefusal(e)
  }
  finally {
    run.value.busy = false
  }
}
async function checkTest() {
  if (!run.value.intentId) return
  try {
    // Asks the provider now, so a test payment made in the card form shows without its webhook.
    const status = await $api<{ state: string, paidMinor: number, waiting: boolean }>(`/api/payments/intents/${run.value.intentId}/refresh` as string, { method: 'POST', body: {} })
    run.value.state = status.waiting ? 'pending' : status.paidMinor > 0 ? 'succeeded' : status.state
  }
  catch (e) {
    run.value.refusal = toRefusal(e)
  }
}
</script>

<template>
  <div class="space-y-4">
    <UAlert
      v-if="account.missingKeys.length"
      color="error"
      icon="i-lucide-key-round"
      :title="t('payments.screens.providers.missing', { secrets: account.missingKeys.map(keyLabel).join(', ') })"
      :description="t('payments.screens.providers.missing-help')"
    />
    <div v-if="provider?.capabilities.includes('webhooks')">
      <p class="text-sm font-medium">
        {{ t('payments.screens.providers.webhook') }}
      </p>
      <p class="text-sm text-muted">
        {{ t('payments.screens.providers.webhook-help') }}
      </p>
      <code class="mt-1 block break-all rounded bg-elevated px-2 py-1 text-xs">{{ webhookAddress }}</code>
    </div>
    <KeysCard
      v-if="account.keys.length"
      :keys="keyItems"
      :save-to="`/api/payments/providers/${account.id}/keys`"
      @saved="emit('saved')"
    />
    <PaymentsReaders
      v-if="provider?.pairsReaders"
      :account-id="account.id"
      @loaded="list => readers = list"
    />
    <div
      v-if="account.mode === 'test'"
      class="space-y-2"
    >
      <div class="flex flex-wrap items-end gap-2">
        <UFormField
          v-if="provider?.pairsReaders"
          :label="t('payments.screens.test.reader')"
        >
          <USelectMenu
            v-model="run.readerId"
            value-key="value"
            :items="readers.map(r => ({ value: r.id, label: r.label }))"
            size="sm"
            class="w-48"
          />
        </UFormField>
        <UButton
          :label="t('payments.screens.test.button', { amount: money(100) })"
          icon="i-lucide-flask-conical"
          size="sm"
          color="neutral"
          variant="outline"
          :loading="run.busy"
          @click="testPayment"
        />
      </div>
      <RefusalNotice :refusal="run.refusal ?? null" />
      <div
        v-if="run.next"
        class="space-y-2 text-sm"
        aria-live="polite"
      >
        <p v-if="run.state === 'succeeded'">
          {{ t('payments.screens.test.succeeded') }}
        </p>
        <p v-else-if="run.state === 'failed'">
          {{ t('payments.screens.test.failed') }}
        </p>
        <template v-else>
          <p>{{ t(`payments.screens.test.next.${run.next.kind}`) }}</p>
          <PaymentsCardForm
            v-if="run.next.kind === 'client-secret'"
            :next="run.next"
            :label="t('payments.screens.test.pay', { amount: money(100) })"
            :return-url="returnUrl"
            @submitted="checkTest"
          />
          <div class="flex flex-wrap gap-2">
            <UButton
              v-if="run.next.kind === 'handoff' || run.next.kind === 'redirect'"
              :to="run.next.url"
              external
              :label="t('payments.screens.test.open')"
              size="sm"
            />
            <UButton
              :label="t('payments.screens.test.check')"
              size="sm"
              color="neutral"
              variant="outline"
              @click="checkTest"
            />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
