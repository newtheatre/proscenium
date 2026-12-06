<!-- One webhook (C-49 to C-51): the signing secret, shown once when it is made; sending a test, pausing
     and resuming, a new secret and deleting as the page's actions; the settings form (WebhookSettings)
     and the delivery log (WebhookDeliveries). `new` adds one. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Webhook } from '../../../../server/webhooks/service'
import type { DeliverableEvent, WebhookForm } from '../../../components/WebhookSettings.vue'
import type { PageAction } from '../../../components/PageActions.vue'

interface TestResult { ok: boolean, status: number | null, error: string | null }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const undo = useUndo()
const route = useRoute()
const id = computed(() => String(route.params.id))
const isNew = computed(() => id.value === 'new')
const { data, status, error, refresh } = await useAPI<{ webhooks: Webhook[], events: DeliverableEvent[] }>('/api/core/webhooks', { key: 'core:webhooks' })
const hook = computed(() => data.value?.webhooks.find(w => w.id === id.value))
const log = useTemplateRef<{ refresh: () => Promise<void> }>('log')

// The secret is shown once: after the webhook is added, its secret made anew, or its format moved to
// JSON. It is kept only until the page is left, or until the person says they have kept it.
const shown = useState<{ id: string, secret: string } | null>('core:webhook-secret', () => null)
const secret = computed(() => shown.value?.id === id.value ? shown.value.secret : null)
onBeforeRouteLeave((to) => {
  if (to.path !== `/admin/webhooks/${shown.value?.id}`) shown.value = null
})
const copied = ref(false)
async function copySecret() {
  if (!secret.value) return
  await navigator.clipboard.writeText(secret.value)
  copied.value = true
}

const form = ref<WebhookForm>({ name: '', url: '', format: 'json', events: [] })
watch(hook, (h) => {
  if (h) form.value = { name: h.name, url: '', format: h.format, events: [...h.events] }
}, { immediate: true })

const title = computed(() => isNew.value ? t('core.webhooks.new') : (hook.value?.name ?? t('core.webhooks.webhook')))
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

// Each button shows its own wait (loading-auto), so the screen keeps no flag for it.
async function act<T>(run: () => Promise<T>): Promise<T | undefined> {
  refusal.value = null
  try {
    return await run()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

async function save(body: Partial<WebhookForm>) {
  await act(async () => {
    if (isNew.value) {
      const made = await $api<{ id: string, secret: string | null }>('/api/core/webhooks', { method: 'POST', body })
      if (made.secret) shown.value = { id: made.id, secret: made.secret }
      toast.add({ title: t('core.webhooks.created', { name: form.value.name }), color: 'success' })
      await refresh()
      await navigateTo(`/admin/webhooks/${made.id}`, { replace: true })
      return
    }
    const changed = await $api<{ secret: string | null }>(`/api/core/webhooks/${id.value}` as '/api/core/webhooks/:id', { method: 'PATCH', body })
    if (changed.secret) shown.value = { id: id.value, secret: changed.secret }
    toast.add({ title: t('core.webhooks.saved'), color: 'success' })
    await refresh()
  })
}

async function sendTest() {
  const result = await act(() => $api<TestResult>(`/api/core/webhooks/${id.value}/test` as '/api/core/webhooks/:id/test', { method: 'POST', body: {} }))
  if (!result) return
  if (result.ok) toast.add({ title: t('core.webhooks.test-ok', { status: result.status ?? '' }), color: 'success' })
  else toast.add({ title: t('core.webhooks.test-failed'), description: result.error && result.error !== 'status' ? t(`core.webhooks.test-${result.error}`) : t('core.webhooks.test-status', { status: result.status ?? '' }), color: 'error' })
}

async function setPaused(paused: boolean) {
  if (!hook.value) return
  const name = hook.value.name
  const done = await act(() => $api(`/api/core/webhooks/${id.value}/state` as '/api/core/webhooks/:id/state', { method: 'POST', body: { paused } }).then(() => true))
  if (!done) return
  // Pausing and resuming undo each other, so the toast offers the other.
  undo.offer(t(paused ? 'core.webhooks.paused-toast' : 'core.webhooks.resumed-toast', { name }), () => setPaused(!paused))
  await Promise.all([refresh(), log.value?.refresh()])
}

async function rotate() {
  if (!hook.value || !await confirm({ verb: t('core.webhooks.rotate'), thing: hook.value.name, consequence: t('core.webhooks.rotate-consequence'), button: t('core.webhooks.rotate') })) return
  const made = await act(() => $api<{ secret: string }>(`/api/core/webhooks/${id.value}/rotate` as '/api/core/webhooks/:id/rotate', { method: 'POST', body: {} }))
  if (made) {
    shown.value = { id: id.value, secret: made.secret }
    copied.value = false
  }
}

async function remove() {
  if (!hook.value) return
  const name = hook.value.name
  if (!await confirm({ verb: t('core.webhooks.delete'), thing: name, consequence: t('core.webhooks.delete-consequence'), button: t('core.webhooks.delete') })) return
  const done = await act(() => $api(`/api/core/webhooks/${id.value}` as '/api/core/webhooks/:id', { method: 'DELETE', body: {} }).then(() => true))
  if (!done) return
  toast.add({ title: t('core.webhooks.deleted', { name }), color: 'success' })
  await refresh()
  await navigateTo('/admin/webhooks')
}

// Saving is the form's own button, so every action here is a lesser one; a new secret and deleting
// sit behind the ellipsis.
const actions = computed<PageAction[]>(() => hook.value
  ? [
      { label: t('core.webhooks.test'), icon: 'i-lucide-send', lesser: true, onSelect: sendTest },
      hook.value.state === 'active'
        ? { label: t('core.webhooks.pause'), icon: 'i-lucide-pause', onSelect: () => setPaused(true) }
        : { label: t('core.webhooks.resume'), icon: 'i-lucide-play', onSelect: () => setPaused(false) },
    ]
  : [])
const menu = computed<DropdownMenuItem[][]>(() => [
  hook.value?.format === 'json' ? [{ label: t('core.webhooks.rotate'), icon: 'i-lucide-key-round', onSelect: () => { void rotate() } }] : [],
  [{ label: t('core.webhooks.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void remove() } }],
])
</script>

<template>
  <PageFrame
    :title="title"
    :trail="[{ label: t('core.webhooks.title'), to: '/admin/webhooks' }]"
    width="standard"
  >
    <template #status>
      <StatusBadge
        v-if="hook"
        :tone="hook.state === 'active' ? 'success' : hook.state === 'failing' ? 'danger' : 'neutral'"
        :label="t(`core.webhooks.state.${hook.state}`)"
      />
    </template>
    <template
      v-if="hook"
      #primary
    >
      <PageActions
        :actions="actions"
        :menu="menu"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!isNew && !hook"
        icon="i-lucide-webhook"
        :title="t('core.webhooks.missing')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <RefusalNotice :refusal="refusal" />

        <PageSection
          v-if="secret"
          :title="t('core.webhooks.secret-title')"
          :description="t('core.webhooks.secret-help')"
        >
          <UFieldGroup class="w-full">
            <UInput
              :model-value="secret"
              readonly
              class="font-mono"
              :aria-label="t('core.webhooks.secret-title')"
            />
            <UButton
              color="neutral"
              variant="outline"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              :label="copied ? t('core.webhooks.copied') : t('core.webhooks.copy')"
              @click="copySecret()"
            />
          </UFieldGroup>
          <UButton
            color="neutral"
            variant="link"
            :label="t('core.webhooks.done-secret')"
            @click="shown = null"
          />
        </PageSection>

        <UAlert
          v-if="hook?.state === 'failing'"
          color="error"
          variant="subtle"
          icon="i-lucide-octagon-alert"
          :description="t('core.webhooks.failing-alert', { count: hook.consecutiveFailures })"
        />
        <UAlert
          v-else-if="hook?.state === 'paused'"
          color="neutral"
          variant="subtle"
          icon="i-lucide-pause"
          :description="t('core.webhooks.paused-alert')"
        />

        <WebhookSettings
          v-model="form"
          :is-new="isNew"
          :hook="hook"
          :events="data?.events ?? []"
          @save="save"
        />

        <WebhookDeliveries
          v-if="hook"
          ref="log"
          :webhook-id="hook.id"
        />
      </div>
    </DataBoundary>
  </PageFrame>
</template>
