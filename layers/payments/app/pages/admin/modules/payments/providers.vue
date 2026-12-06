<!-- Providers and readers (Box office specification, part 5; PAY-01, PAY-02): the payment providers
     this site can use, chosen from when an account is added; and the accounts set up with them, each
     a small card of one size. Payouts are entered on Reconciliation. An account's keys (on the
     KeysCard every page uses), notification address, card readers, test payment and taking it out of use open in a
     slide-over from its card (PaymentsAccountPanel). -->
<script setup lang="ts">
interface Provider { id: string, capabilities: string[], methods: { method: string, channels: string[] }[], pairsReaders: boolean }
interface Key { name: string, source: 'saved' | 'saved-for-module' | null, hint: string | null, start?: string | null }
interface Account { id: string, provider: string, label: string, channels: string[], mode: 'live' | 'test', externalRef: string | null, active: boolean, keys: Key[], missingKeys: string[] }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ providers: Provider[], accounts: Account[] }>('/api/payments/providers', { key: 'payments:providers' })

const providerName = (id: string) => t(`payments.screens.providers.names.${id}`)
const providerOf = (a: Account) => data.value?.providers.find(p => p.id === a.provider)
const channelNames = (a: Account) => a.channels.map(c => t(`payments.screens.channels.${c}`)).join(', ')
// The provider's name is left out when the account is named after it, so cash reads "Cash · At the desk".
const summaryOf = (a: Account) => [a.label === providerName(a.provider) ? null : providerName(a.provider), channelNames(a), a.externalRef].filter(Boolean).join(' · ')
const iconOf = (a: Account) => {
  const p = providerOf(a)
  if (p?.methods.every(m => m.method === 'cash')) return 'i-lucide-banknote'
  if (p?.pairsReaders) return 'i-lucide-smartphone-nfc'
  return 'i-lucide-credit-card'
}
// Whether the account has anything to show or change beyond its card.
const hasDetails = (a: Account) => {
  const p = providerOf(a)
  return a.keys.length > 0 || a.missingKeys.length > 0 || a.mode === 'test' || !!p?.pairsReaders || !!p?.capabilities.includes('webhooks')
}
const managing = ref<string | null>(null)
const managed = computed(() => data.value?.accounts.find(a => a.id === managing.value))
// Taking an account out of use, or putting it back: payments stop being offered through it, nothing else changes.
async function setActive(a: Account, active: boolean, undoable = true) {
  try {
    await $api(`/api/payments/providers/${a.id}` as string, { method: 'PATCH', body: { active } })
    await refresh()
    toast.add({
      title: t(active ? 'payments.screens.providers.switched-on' : 'payments.screens.providers.switched-off', { account: a.label }),
      color: 'success',
      actions: undoable ? [{ label: t('core.undo.button'), icon: 'i-lucide-undo-2', color: 'neutral', variant: 'outline', onClick: () => { void setActive(a, !active, false) } }] : undefined,
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}

// Adding an account.
const adding = ref(false)
const form = reactive({ provider: '', label: '', channels: [] as string[], mode: 'live' as 'live' | 'test', externalRef: '', key: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const addForm = useFormRef('addForm')
const chosen = computed(() => data.value?.providers.find(p => p.id === form.provider))
const channelsOf = (p: Provider | undefined) => [...new Set(p?.methods.flatMap(m => m.channels) ?? [])]
watch(() => form.provider, (provider, before) => {
  form.channels = channelsOf(chosen.value)
  // Starts the name as the provider's own, such as Cash, until someone types another.
  if (!form.label.trim() || (before && form.label === providerName(before))) form.label = provider ? providerName(provider) : ''
  if (!chosen.value?.capabilities.includes('test-mode')) form.mode = 'live'
})
function openAdd() {
  Object.assign(form, { provider: '', label: '', channels: [], mode: 'live', externalRef: '', key: crypto.randomUUID() })
  refusal.value = null
  adding.value = true
}
async function add() {
  refusal.value = null
  try {
    await $api('/api/payments/providers', { method: 'POST', body: { provider: form.provider, label: form.label, channels: form.channels, mode: form.mode, externalRef: form.externalRef.trim() || undefined }, headers: { 'idempotency-key': form.key } })
    adding.value = false
    toast.add({ title: t('payments.screens.providers.added'), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <PageFrame :title="t('payments.navigation.providers.label')">
    <template #primary>
      <UButton
        :label="t('payments.screens.providers.add')"
        icon="i-lucide-plus"
        @click="openAdd"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: loaded }">
        <div class="space-y-6">
          <PageSection
            :title="t('payments.screens.providers.accounts-title')"
            :description="t('payments.screens.providers.accounts-help')"
          >
            <EmptyState
              v-if="!loaded.accounts.length"
              :title="t('payments.screens.providers.empty')"
              :description="t('payments.screens.providers.empty-help')"
              icon="i-lucide-credit-card"
              :action="{ label: t('payments.screens.providers.add'), icon: 'i-lucide-plus', onClick: openAdd }"
            />
            <ul
              v-else
              class="grid gap-4 md:grid-cols-2"
            >
              <li
                v-for="a in loaded.accounts"
                :key="a.id"
              >
                <UCard
                  class="h-full"
                  :ui="{ root: 'flex h-full flex-col', body: 'flex flex-1 flex-col justify-between gap-3' }"
                >
                  <div class="flex items-start gap-3">
                    <div class="rounded-md bg-elevated p-2">
                      <UIcon
                        :name="iconOf(a)"
                        class="size-5"
                      />
                    </div>
                    <div class="min-w-0 flex-1">
                      <h3 class="truncate font-medium text-highlighted">
                        {{ a.label }}
                      </h3>
                      <p class="text-sm text-muted">
                        {{ summaryOf(a) }}
                      </p>
                    </div>
                  </div>
                  <div class="flex min-h-8 items-center gap-2">
                    <div class="flex flex-1 flex-wrap items-center gap-2">
                      <StatusBadge
                        v-if="a.mode === 'test'"
                        tone="info"
                        :label="t('payments.screens.providers.test-mode')"
                      />
                      <StatusBadge
                        v-if="!a.active"
                        tone="neutral"
                        :label="t('payments.screens.providers.inactive')"
                      />
                      <StatusBadge
                        v-else-if="a.missingKeys.length"
                        tone="danger"
                        :label="t('payments.screens.providers.not-ready')"
                      />
                      <span
                        v-else-if="!hasDetails(a)"
                        class="text-sm text-muted"
                      >{{ t('payments.screens.providers.nothing-to-set-up') }}</span>
                      <StatusBadge
                        v-else
                        tone="success"
                        :label="t('payments.screens.providers.ready')"
                      />
                    </div>
                    <UButton
                      class="shrink-0"
                      :label="t('payments.screens.providers.manage')"
                      :aria-label="t('payments.screens.providers.manage-account', { account: a.label })"
                      trailing-icon="i-lucide-chevron-right"
                      color="neutral"
                      variant="ghost"
                      size="sm"
                      @click="managing = a.id"
                    />
                  </div>
                </UCard>
              </li>
            </ul>
          </PageSection>
        </div>
      </template>
    </DataBoundary>

    <USlideover
      :open="!!managed"
      :title="managed?.label"
      :description="managed ? summaryOf(managed) : undefined"
      @update:open="open => { if (!open) managing = null }"
    >
      <template #body>
        <PaymentsAccountPanel
          v-if="managed"
          :key="managed.id"
          :account="managed"
          :provider="providerOf(managed)"
          @saved="refresh()"
        />
      </template>
      <template
        v-if="managed"
        #footer
      >
        <UButton
          :label="managed.active ? t('payments.screens.providers.switch-off') : t('payments.screens.providers.switch-on')"
          :icon="managed.active ? 'i-lucide-circle-pause' : 'i-lucide-circle-play'"
          color="neutral"
          variant="outline"
          loading-auto
          @click="setActive(managed, !managed.active)"
        />
      </template>
    </USlideover>

    <UModal
      v-model:open="adding"
      :title="t('payments.screens.providers.add')"
    >
      <template #body>
        <UForm
          id="add-provider"
          ref="addForm"
          class="space-y-4"
          :state="form"
          :validate="() => needs({ provider: form.provider, label: form.label, channels: form.channels, externalRef: form.provider === 'sumup' ? form.externalRef : true })"
          novalidate
          @submit="add"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="provider"
            :label="t('payments.screens.providers.provider')"
            required
          >
            <URadioGroup
              v-model="form.provider"
              variant="card"
              :items="(data?.providers ?? []).map(p => ({ value: p.id, label: providerName(p.id), description: t(`payments.screens.providers.about.${p.id}`) }))"
            />
          </UFormField>
          <UFormField
            name="label"
            :label="t('payments.screens.providers.label')"
            :help="t('payments.screens.providers.label-help')"
            required
          >
            <UInput
              v-model="form.label"
              maxlength="80"
            />
          </UFormField>
          <UFormField
            v-if="channelsOf(chosen).length > 1"
            name="channels"
            :label="t('payments.screens.providers.channels')"
          >
            <UCheckboxGroup
              v-model="form.channels"
              :items="channelsOf(chosen).map(c => ({ value: c, label: t(`payments.screens.channels.${c}`) }))"
            />
          </UFormField>
          <UFormField
            v-if="chosen?.capabilities.includes('test-mode')"
            name="mode"
            :label="t('payments.screens.providers.mode')"
          >
            <URadioGroup
              v-model="form.mode"
              :items="[{ value: 'live', label: t('payments.screens.providers.live') }, { value: 'test', label: t('payments.screens.providers.test-mode') }]"
            />
          </UFormField>
          <UFormField
            v-if="form.provider === 'sumup'"
            name="externalRef"
            :label="t('payments.screens.providers.merchant-code')"
            :help="t('payments.screens.providers.merchant-code-help')"
            required
          >
            <UInput
              v-model="form.externalRef"
              maxlength="200"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="add-provider"
          :loading="addForm?.loading"
          :label="t('payments.screens.providers.add-button')"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
