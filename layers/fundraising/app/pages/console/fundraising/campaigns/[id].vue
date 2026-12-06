<!-- Campaign (C6, FR-10 to FR-12, FR-14): its state with the next step (publish, close or reopen), raised
     against target, whether checkout gifts go to it, its page as the public will read it with its image, and its gifts. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Campaign } from '../../../../composables/useCampaignText'

const { t } = useT()
const text = useCampaignText()
const { money } = useMoneyText()
const { dateTime } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ campaign: Campaign, image: { url: string, alt: string | null } | null, canViewGifts: boolean, checkout: { chosen: boolean, canChoose: boolean } }>(() => `/api/fundraising/campaigns/${id.value}`, { key: `fundraising:campaign:${id.value}` })
const { data: lists } = await useAPI<{ funds: { id: string, name: string }[] }>('/api/fundraising/campaigns', { key: 'fundraising:campaigns' })
const c = computed(() => data.value?.campaign)
const editing = ref<Campaign | undefined>(undefined)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

type Step = 'publish' | 'close' | 'reopen' | 'archive' | 'restore'
// Closing reopens and archiving restores; a draft archived comes back closed, so it has no Undo.
const UNDO: Partial<Record<Step, Step>> = { close: 'reopen', archive: 'restore' }
const patch = (step: Step) => $api(`/api/fundraising/campaigns/${id.value}` as string, { method: 'PATCH', body: { step } })
const choose = (use: boolean) => $api(`/api/fundraising/campaigns/${id.value}/checkout` as string, { method: 'POST', body: { use } })
async function attempt(run: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) {
  refusal.value = null
  try {
    await run()
    if (undo) offer(t(done), () => undo().then(() => refresh()))
    else toast.add({ title: t(done), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
function move(step: Step) {
  const back = c.value?.state === 'draft' ? undefined : UNDO[step]
  return attempt(() => patch(step), `fundraising.campaign.moved.${step}`, back && (() => patch(back)))
}
const forCheckout = (use: boolean) => attempt(() => choose(use), use ? 'fundraising.campaign.checkout.chosen' : 'fundraising.campaign.checkout.stopped', () => choose(!use))

// A running campaign's likeliest next step is to look at, or share, its page; closing it is in the menu.
const NEXT: Partial<Record<Campaign['state'], Step>> = { draft: 'publish', closed: 'reopen', archived: 'restore' }
const primary = computed(() => {
  if (c.value?.state === 'open') return { label: t('fundraising.campaign.view-page'), icon: 'i-lucide-external-link', to: `/support/${c.value.slug}`, step: undefined }
  const step = c.value && !(c.value.state === 'draft' && c.value.publishedAt) ? NEXT[c.value.state] : undefined
  return step ? { label: t(`fundraising.campaign.step.${step}`), step } : undefined
})
const actions = computed<DropdownMenuItem[][]>(() => {
  if (!c.value) return []
  const groups: DropdownMenuItem[][] = []
  if (c.value.state !== 'archived') groups.push([{ label: t('fundraising.campaign.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = c.value } }])
  if (c.value.state === 'closed') groups.push([{ label: t('fundraising.campaign.view-page'), icon: 'i-lucide-external-link', to: `/support/${c.value.slug}`, target: '_blank' }])
  const checkout = data.value?.checkout
  if (checkout?.canChoose && (checkout.chosen || c.value.state === 'open')) {
    groups.push([checkout.chosen
      ? { label: t('fundraising.campaign.checkout.stop'), icon: 'i-lucide-shopping-cart', onSelect: () => { void forCheckout(false) } }
      : { label: t('fundraising.campaign.checkout.choose'), icon: 'i-lucide-shopping-cart', onSelect: () => { void forCheckout(true) } }])
  }
  if (c.value.state === 'open') groups.push([{ label: t('fundraising.campaign.step.close'), icon: 'i-lucide-circle-stop', onSelect: () => { void move('close') } }])
  if (c.value.state === 'closed' || c.value.state === 'draft') groups.push([{ label: t('fundraising.campaign.step.archive'), icon: 'i-lucide-archive', onSelect: () => { void move('archive') } }])
  return groups
})
const summary = computed(() => c.value
  ? [
      { label: t('fundraising.campaign.raised-label'), value: money(c.value.raisedMinor, c.value.currency) },
      { label: t('fundraising.campaign.target'), value: c.value.targetMinor ? money(c.value.targetMinor, c.value.currency) : t('fundraising.campaign.no-target') },
      { label: t('fundraising.campaign.fund'), value: c.value.fund },
      { label: t('fundraising.campaign.opens'), value: dateTime(c.value.opensAt) },
      { label: t('fundraising.campaign.closes'), value: c.value.closesAt ? dateTime(c.value.closesAt) : t('fundraising.campaign.no-close') },
      ...(data.value?.checkout.chosen ? [{ label: t('fundraising.campaign.checkout.label'), value: t('fundraising.campaign.checkout.value') }] : []),
    ]
  : [])
const tabs = computed(() => [{ id: 'page', label: t('fundraising.campaign.page') }, ...(data.value?.canViewGifts ? [{ id: 'gifts', label: t('fundraising.campaign.gifts') }] : [])])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="c"
      :title="c.title"
      :status="text.state(c)"
      :primary="primary"
      :actions="actions"
      :summary="summary"
      record-type="fundraising.campaign"
      :record-id="c.id"
      :tabs="tabs"
      :trail="[{ label: t('fundraising.navigation.campaigns.label'), to: '/console/fundraising/campaigns' }]"
      @primary="primary?.step && move(primary.step)"
    >
      <template
        v-if="refusal"
        #notice
      >
        <RefusalNotice :refusal="refusal" />
      </template>
      <template #tab-page>
        <div class="space-y-8">
          <FundraisingCampaignPage :campaign="c" />
          <FundraisingPicture
            kind="campaign-image"
            :endpoint="`/api/fundraising/campaigns/${c.id}/image`"
            :owner-id="c.id"
            :default-alt="c.title"
            :picture="data?.image ?? null"
            :can-manage="c.state !== 'archived'"
            @changed="refresh()"
          />
        </div>
      </template>
      <template #tab-gifts>
        <FundraisingCampaignGifts :campaign-id="c.id" />
      </template>
    </PageRecord>
    <FundraisingCampaignDialog
      :campaign="editing"
      :funds="lists?.funds ?? []"
      @close="editing = undefined"
      @saved="refresh()"
    />
  </DataBoundary>
</template>
