<!-- A waiting-list offer (BO-61; part 6, "Waiting-list offer"): the link in the offer's email. The seats
     are held until the offer lapses; the visitor chooses a ticket type for each, up to the party's size,
     and goes straight to Check and pay with them as a basket. -->
<script setup lang="ts">
interface TicketType { ticketTypeId: string, name: string, amountMinor: number, unmet?: string }
interface Page { currency: string | null, bands: { bandId: string, types: TicketType[] }[] }

definePageMeta({ key: 'box-office-waiting-offer' })
const { t } = useT()
const { dateTime, time } = useDates()
const { money } = await useMoney()
const { $api } = useNuxtApp()
const route = useRoute()
useSeoMeta({ title: () => t('box-office.waiting.offer.title'), robots: 'noindex' })

const { offer, missing, refusal, load, take } = useWaitingOffer(() => String(route.params.token))
const page = ref<Page | null>(null)
const counts = ref<Record<string, number>>({})
onMounted(async () => {
  await load()
  if (offer.value?.state === 'offered')
    page.value = await $api<Page>(`/api/box-office/book/performances/${encodeURIComponent(offer.value.performanceId)}`).catch(() => null)
})
// The held seats' part of the house, with only the ticket types the visitor may have.
const types = computed(() => (page.value?.bands.find(b => b.bandId === offer.value?.bandId)?.types ?? []).filter(type => !type.unmet))
const chosen = computed(() => Object.values(counts.value).reduce((sum, n) => sum + (n ?? 0), 0))
const totalMinor = computed(() => types.value.reduce((sum, type) => sum + (counts.value[type.ticketTypeId] ?? 0) * type.amountMinor, 0))
const mostOf = (typeId: string) => (offer.value?.seats ?? 0) - chosen.value + (counts.value[typeId] ?? 0)
const hold = () => take(Object.entries(counts.value).filter(([, n]) => n > 0).map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity })))
</script>

<template>
  <PageFrame
    :title="t('box-office.waiting.offer.title')"
    width="reading"
  >
    <div class="space-y-6">
      <EmptyState
        v-if="missing"
        icon="i-lucide-link-2-off"
        :title="t('box-office.waiting.offer.missing')"
      />
      <template v-else-if="offer">
        <PageSection
          :title="offer.show"
          :description="dateTime(offer.startsAt)"
        >
          <UAlert
            v-if="offer.state !== 'offered'"
            color="neutral"
            variant="subtle"
            icon="i-lucide-info"
            :title="t(`box-office.waiting.offer.state.${offer.state}`)"
            :actions="offer.state === 'accepted' ? [{ label: t('box-office.waiting.offer.to-basket'), to: '/book/basket' }] : [{ label: t('box-office.waiting.offer.other-dates'), to: `/whats-on/${offer.slug}`, color: 'neutral', variant: 'outline' }]"
          />
          <p
            v-else
            class="text-lg font-medium text-highlighted"
          >
            {{ t('box-office.waiting.offer.held', { count: offer.seats, until: time(offer.expiresAt) }) }}
          </p>
        </PageSection>
        <template v-if="offer.state === 'offered' && page">
          <p class="text-sm text-muted">
            {{ t('box-office.waiting.offer.choose', { count: offer.seats }) }}
          </p>
          <UFormField
            v-for="type in types"
            :key="type.ticketTypeId"
            :label="type.name"
            :description="type.amountMinor === 0 ? t('box-office.manage.free-price') : money(type.amountMinor, page.currency ?? undefined)"
            orientation="horizontal"
            size="lg"
            :ui="{ root: 'items-center gap-4', wrapper: 'min-w-0', container: 'w-36 shrink-0' }"
          >
            <FieldNumber
              v-model="counts[type.ticketTypeId]"
              :min="0"
              :max="mostOf(type.ticketTypeId)"
              :default-value="0"
              size="xl"
            />
          </UFormField>
          <RefusalNotice :refusal="refusal" />
          <UButton
            size="xl"
            class="justify-center max-sm:w-full"
            loading-auto
            :disabled="!chosen"
            :label="chosen ? t('box-office.waiting.offer.hold', { count: chosen, total: money(totalMinor, page.currency ?? undefined) }) : t('box-office.waiting.offer.choose-first')"
            @click="hold"
          />
        </template>
      </template>
    </div>
  </PageFrame>
</template>
