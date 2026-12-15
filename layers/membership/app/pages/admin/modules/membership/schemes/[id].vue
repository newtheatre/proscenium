<!-- One membership scheme (MEM-01, 02, 24, 56): what opening it still needs, its details (first
     while it is a draft, last once opened), the lengths it can be held for with the dates a membership
     taken today would run to, and its fee where Membership fees is on. Members are added from Members. -->
<script setup lang="ts">
import type { MembershipSchemeDetail } from '../../../../../utils/membership-scheme'

const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { confirm } = useConfirm()
const { data, status, error, refresh } = await useAPI<MembershipSchemeDetail>(() => `/api/membership/schemes/${id.value}`, { key: `membership:scheme:${id.value}` })

const TONE = { draft: 'neutral', open: 'success', closed: 'warning', archived: 'neutral' } as const
const scheme = computed(() => data.value?.scheme)
const missing = computed(() => (data.value?.checklist ?? []).filter(i => !i.done))

// Pressed before the scheme is ready, Open scheme leads to the list of what it still needs.
const notReady = useTemplateRef<{ $el: HTMLElement }>('notReady')
/** MEM-02: closing or archiving says, before it is confirmed, who holds the scheme and what waits on it. */
async function confirmMove(to: 'closed' | 'archived'): Promise<boolean> {
  const affected = await $api<{ holders: number, pending: number }>(`/api/membership/schemes/${id.value}/affected` as string)
  const counts = [t('membership.screens.scheme.affected', { count: affected.holders }), ...(affected.pending ? [t('membership.screens.scheme.affected-pending', { count: affected.pending })] : [])]
  return await confirm({ verb: t(`membership.screens.scheme.verb-${to}`), thing: scheme.value!.name, consequence: [t(`membership.screens.scheme.confirm-${to}`), ...counts].join(' '), button: t(`membership.screens.scheme.to-${to}`) })
}
async function move(to: 'open' | 'closed' | 'archived') {
  if (to === 'open' && missing.value.length) {
    notReady.value?.$el.scrollIntoView({ block: 'center' })
    notReady.value?.$el.focus()
    return
  }
  if (to !== 'open' && !(await confirmMove(to))) return
  try {
    await $api(`/api/membership/schemes/${id.value}/state` as string, { method: 'POST', body: { to } })
    toast.add({ title: t(`membership.screens.scheme.moved-${to}`), color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
async function remove() {
  if (!(await confirm({ verb: t('membership.screens.scheme.verb-delete'), thing: scheme.value!.name, consequence: t('membership.screens.scheme.confirm-delete'), button: t('membership.screens.scheme.delete') }))) return
  try {
    await $api(`/api/membership/schemes/${id.value}` as string, { method: 'DELETE', body: {} })
    await navigateTo('/admin/modules/membership/schemes')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
const actions = computed(() => {
  const s = scheme.value
  if (!s) return []
  const out = []
  if (s.state === 'closed') out.push({ label: t('membership.screens.scheme.to-archived'), icon: 'i-lucide-archive', onSelect: () => move('archived') })
  if (s.state === 'archived') out.push({ label: t('membership.screens.scheme.to-closed'), icon: 'i-lucide-archive-restore', onSelect: () => move('closed') })
  if (s.state === 'draft') out.push({ label: t('membership.screens.scheme.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: remove })
  return out
})

// Console > Members offers this scheme's lengths, and the fee section lists them.
const refreshAll = () => Promise.all([refresh(), refreshNuxtData(['membership:members:schemes', 'membership-fees:schemes'])])
// Draft and archived are the catalogue's shared words; open and closed are a scheme's own.
const schemeStateLabel = (state: string) => state === 'draft' || state === 'archived' ? t(`core.states.${state}`) : t(`membership.screens.states.${state}`)
</script>

<template>
  <PageFrame
    :title="scheme?.name ?? t('membership.navigation.schemes.label')"
    :trail="[{ label: t('membership.navigation.schemes.label'), to: '/admin/modules/membership/schemes' }]"
  >
    <template
      v-if="scheme"
      #status
    >
      <StatusBadge
        :tone="TONE[scheme.state]"
        :label="schemeStateLabel(scheme.state)"
      />
    </template>
    <template
      v-if="scheme"
      #primary
    >
      <div class="flex gap-2">
        <UButton
          v-if="scheme.state === 'draft' || scheme.state === 'closed'"
          :label="t('membership.screens.scheme.to-open')"
          :color="scheme.state === 'draft' ? 'primary' : 'neutral'"
          :variant="scheme.state === 'draft' ? 'solid' : 'outline'"
          loading-auto
          @click="move('open')"
        />
        <UButton
          v-if="scheme.state === 'open'"
          :label="t('membership.screens.scheme.to-closed')"
          color="neutral"
          variant="outline"
          loading-auto
          @click="move('closed')"
        />
        <RowActions
          :items="actions"
          :label="t('membership.screens.scheme.actions', { scheme: scheme.name })"
        />
      </div>
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data && scheme"
        class="space-y-6"
      >
        <UAlert
          v-if="(scheme.state === 'draft' || scheme.state === 'closed') && missing.length"
          ref="notReady"
          tabindex="-1"
          color="warning"
          variant="subtle"
          icon="i-lucide-list-checks"
          :title="t('membership.screens.scheme.not-ready')"
        >
          <template #description>
            <ul class="list-disc ps-5">
              <li
                v-for="item in missing"
                :key="item.code"
              >
                {{ t(`membership.screens.checklist.${item.code}`) }}
                <ULink
                  v-if="item.code === 'verifier'"
                  to="/admin/modules/membership/lists"
                  class="font-medium underline"
                >
                  {{ t('membership.screens.scheme.list-manage') }}
                </ULink>
              </li>
            </ul>
          </template>
        </UAlert>

        <!-- A draft is set up details first; once open, what changes most comes first. -->
        <MembershipSchemeDetails
          v-if="scheme.state === 'draft'"
          :detail="data"
          @saved="refresh()"
        />

        <MembershipSchemeLengths
          :detail="data"
          @changed="refreshAll()"
        />

        <MembershipFeesSchemePrices
          v-if="data.feesModuleOn && scheme.state !== 'archived'"
          :scheme-id="scheme.id"
          @saved="refresh()"
        />

        <template v-if="scheme.joinMode === 'apply' && scheme.state !== 'archived'">
          <MembershipSchemeJoinLink :scheme="scheme" />
          <PageSection
            :title="t('membership.screens.scheme.application-form')"
            :description="t(scheme.needsApproval ? 'membership.screens.scheme.application-form-approval' : 'membership.screens.scheme.application-form-help')"
          >
            <FormsSlotForms
              slot-id="membership.application"
              :subject="scheme.id"
            />
          </PageSection>
        </template>

        <MembershipSchemeDetails
          v-if="scheme.state !== 'draft'"
          :detail="data"
          @saved="refresh()"
        />
      </div>
    </DataBoundary>
  </PageFrame>
</template>
