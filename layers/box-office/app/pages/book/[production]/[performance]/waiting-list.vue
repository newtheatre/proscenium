<!-- Join the waiting list (BO-60; part 6, "Join the waiting list"): a party size and an email, for a
     performance that cannot seat the party. With more than one part of the house the visitor may
     wait for one of them, or for any. A party the house can seat is sent to book instead. -->
<script setup lang="ts">
import { z } from 'zod'

interface Page { performance: { id: string, startsAt: number }, production: { slug: string, title: string }, maxPerOrder: number, bands: { bandId: string, name: string, seats?: unknown }[] }

const { t } = useT()
const { dateTime } = useDates()
const route = useRoute()
const performanceId = computed(() => String(route.params.performance))
const { data, error } = await useAPI<Page>(() => `/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}`, { key: `box-office:book:${performanceId.value}` })
if (error.value || !data.value) throw createError({ statusCode: 404, statusMessage: t('box-office.book.not-found'), fatal: true })
const { data: list } = await useAPI<{ open: boolean }>(() => `/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}/waiting-list`, { key: `box-office:waiting:${performanceId.value}` })
useSeoMeta({ title: () => t('box-office.waiting.join.title', { title: data.value?.production.title ?? '' }), robots: 'noindex' })

const back = computed(() => `/book/${data.value!.production.slug}/${performanceId.value}`)
const { state, joined, refusal, join } = useWaitingListJoin(() => performanceId.value)
const turnstile = ref<{ waitForToken: () => Promise<string>, reset: () => void } | null>(null)
// A wheelchair space is booked, never waited for: its band has no seats to say.
const bands = computed(() => [{ value: 'any', label: t('box-office.waiting.join.any-band') }, ...(data.value?.bands ?? []).filter(b => b.seats !== undefined).map(b => ({ value: b.bandId, label: b.name }))])
const schema = computed(() => z.object({
  partySize: z.number().int().min(1, t('box-office.waiting.join.size-needed')).max(data.value?.maxPerOrder ?? 1, t('box-office.book.too-many', { count: data.value?.maxPerOrder ?? 1 })),
  email: z.email(t('box-office.waiting.join.email-needed')),
}))
async function submit() {
  await join(() => turnstile.value?.waitForToken() ?? Promise.resolve(''))
  if (refusal.value) turnstile.value?.reset()
}
</script>

<template>
  <PageFrame
    v-if="data"
    :title="t('box-office.waiting.join.heading')"
    :description="`${data.production.title}, ${dateTime(data.performance.startsAt)}`"
    width="reading"
  >
    <div class="space-y-6">
      <UAlert
        v-if="joined"
        color="success"
        variant="subtle"
        icon="i-lucide-mail-check"
        :title="t('box-office.waiting.join.done')"
        :description="t('box-office.waiting.join.done-body', { email: state.email })"
      />
      <EmptyState
        v-else-if="!list?.open"
        icon="i-lucide-list-x"
        :title="t('box-office.waiting.join.closed')"
        :action="{ label: t('box-office.book.other-dates'), to: `/whats-on/${data.production.slug}` }"
      />
      <template v-else>
        <p>{{ t('box-office.waiting.join.body') }}</p>
        <UForm
          :state="state"
          :schema="schema"
          novalidate
          class="space-y-4"
          @submit="submit"
        >
          <UFormField
            name="partySize"
            :label="t('box-office.waiting.join.size')"
          >
            <FieldNumber
              v-model="state.partySize"
              :min="1"
              :max="data.maxPerOrder"
              class="w-36"
            />
          </UFormField>
          <UFormField
            v-if="bands.length > 2"
            name="bandId"
            :label="t('box-office.waiting.join.band')"
          >
            <USelect
              v-model="state.bandId"
              :items="bands"
              class="sm:w-80"
            />
          </UFormField>
          <UFormField
            name="email"
            :label="t('box-office.waiting.join.email')"
            :help="t('box-office.waiting.join.email-help')"
          >
            <UInput
              v-model="state.email"
              type="email"
              autocomplete="email"
              class="sm:w-80"
            />
          </UFormField>
          <RefusalNotice :refusal="refusal" />
          <UButton
            v-if="refusal?.code === 'box-office.waitlist.seats-free'"
            :to="back"
            color="neutral"
            variant="outline"
            :label="t('box-office.waiting.join.book-instead')"
          />
          <TurnstileCheck
            ref="turnstile"
            quiet
          />
          <UButton
            type="submit"
            size="xl"
            class="justify-center max-sm:w-full"
            loading-auto
            :label="t('box-office.waiting.join.button')"
          />
        </UForm>
      </template>
    </div>
  </PageFrame>
</template>
