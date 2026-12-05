<!-- Report an incident (Front of house specification, part 5, "Live mode"; FH-27, IN-1): one page,
     with the only thing a report must have at the top: what happened, and what kind. Under it what was
     done straight away, first aid, emergency services and whether it is serious; then when and where,
     which start as now and here; then who was involved, which is optional. "Send the report" stays in
     reach at the foot the whole time. The time is a day and a clock time in the theatre's time zone
     whatever the phone's. Welfare details are left to whoever reviews it. Sending needs a connection:
     offline the page can be filled in but the send button waits, and says why. -->
<script setup lang="ts">
import { CalendarDateTime, now as nowIn, Time, toZoned } from '@internationalized/date'
import { useOnline } from '@vueuse/core'
import type { NamedPerson } from '../../../components/FrontOfHouseIncidentWho.vue'

interface Board { performance: { id: string, title: string, startsAt: number, venueId: string } }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const online = useOnline()
const { zone } = useDates()
const route = useRoute()
// Reported from a performance's board, the report is tied to that performance and its venue.
const performanceId = typeof route.query.performance === 'string' ? route.query.performance : null
const board = performanceId
  ? (await useAPI<Board>(`/api/front-of-house/performances/${encodeURIComponent(performanceId)}/tonight`, { key: `front-of-house:board:${performanceId}` })).data
  : ref<Board | null>(null)

const started = nowIn(zone.value)
const at = shallowRef(new Time(started.hour, started.minute))
const day = ref<'today' | 'yesterday'>('today')
const days = computed(() => (['today', 'yesterday'] as const).map(value => ({ value, label: t(`front-of-house.live.incident.${value}`) })))
const form = ref({ whatHappened: '', whereNote: '', kind: 'incident' as 'incident' | 'near_miss', immediateAction: '', firstAidGiven: false, emergencyServicesCalled: false, serious: false })

// Who was involved (IN-1), added in their own section; without a performance there is no one to search.
const people = ref<NamedPerson[]>([])
const crew = computed(() => board.value ? `/api/front-of-house/incidents/people?performance=${encodeURIComponent(board.value.performance.id)}` : null)
const who = useTemplateRef<{ addPending: () => void }>('who')
const sent = ref<{ reference: string } | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
// One key for this report, kept across a retried send, so a report is never made twice.
let reportKey: string | undefined

const kinds = computed(() => (['incident', 'near_miss'] as const).map(value => ({ value, label: t(`front-of-house.incident-kinds.${value}`) })))
/** The day and clock time given, in the theatre's time zone. */
function occurredAt(): number {
  const base = nowIn(zone.value)
  const d = day.value === 'yesterday' ? base.subtract({ days: 1 }) : base
  return toZoned(new CalendarDateTime(d.year, d.month, d.day, at.value.hour, at.value.minute), zone.value).toDate().getTime()
}
// Only a time still to come is refused: something at 23:50 reported at 00:10 is yesterday's.
const later = ref(false)
watch([at, day], () => { later.value = false })
const untold = ref(false)
watch(() => form.value.whatHappened, () => { untold.value = false })

/** Shows the first thing in the way, rather than a send button that does nothing. */
function reveal(id: string) {
  void nextTick(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}

async function send() {
  if (!form.value.whatHappened.trim()) {
    untold.value = true
    return reveal('fh-incident-what')
  }
  if (occurredAt() > Date.now()) {
    later.value = true
    return reveal('fh-incident-when')
  }
  who.value?.addPending()
  refusal.value = null
  try {
    const f = form.value
    reportKey ??= crypto.randomUUID()
    const answer = await $api<{ reference: string }>('/api/front-of-house/incidents', {
      method: 'POST',
      headers: { 'idempotency-key': reportKey },
      body: {
        kind: f.kind,
        occurredAt: occurredAt(),
        performanceId: board.value?.performance.id ?? null,
        venueId: board.value?.performance.venueId ?? null,
        whereNote: f.whereNote.trim() || null,
        whatHappened: f.whatHappened.trim(),
        immediateAction: f.immediateAction.trim() || null,
        firstAidGiven: f.firstAidGiven,
        emergencyServicesCalled: f.emergencyServicesCalled,
        serious: f.serious,
        people: people.value.map(p => ({ accountId: p.accountId, name: p.accountId ? null : p.name, contact: p.contact, involvement: p.involvement })),
      },
    })
    sent.value = { reference: answer.reference }
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const back = computed(() => board.value ? `/live/front-of-house/${encodeURIComponent(board.value.performance.id)}` : '/live/front-of-house')
</script>

<template>
  <PageLive
    :title="t('front-of-house.live.report-incident')"
    :context="board?.performance.title"
    :back="back"
  >
    <div class="mx-auto max-w-2xl space-y-6">
      <template v-if="sent">
        <UAlert
          color="success"
          variant="subtle"
          icon="i-lucide-circle-check"
          :title="t('front-of-house.live.incident.sent', { reference: sent.reference })"
          :description="t('front-of-house.live.incident.sent-description')"
        />
        <UButton
          :to="back"
          size="xl"
          block
          :label="t('front-of-house.live.done')"
        />
      </template>
      <template v-else>
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="!online"
          color="warning"
          variant="subtle"
          icon="i-lucide-wifi-off"
          :title="t('front-of-house.live.incident.offline')"
        />

        <div class="space-y-4">
          <UFormField
            id="fh-incident-what"
            :label="t('front-of-house.live.incident.what')"
            :help="t('front-of-house.live.incident.what-help')"
            :error="untold ? t('front-of-house.live.incident.what-needed') : undefined"
            required
          >
            <UTextarea
              v-model="form.whatHappened"
              :maxlength="4000"
              :rows="4"
              autoresize
              size="xl"
            />
          </UFormField>
          <UFormField :label="t('front-of-house.live.incident.kind')">
            <URadioGroup
              v-model="form.kind"
              :items="kinds"
              orientation="horizontal"
              size="xl"
              variant="card"
            />
          </UFormField>
          <USwitch
            v-model="form.firstAidGiven"
            size="xl"
            :label="t('front-of-house.live.incident.first-aid')"
          />
          <USwitch
            v-model="form.emergencyServicesCalled"
            size="xl"
            :label="t('front-of-house.live.incident.emergency-services')"
          />
          <USwitch
            v-model="form.serious"
            size="xl"
            :label="t('front-of-house.live.incident.serious')"
            :description="t('front-of-house.live.incident.serious-help')"
          />
          <UFormField :label="t('front-of-house.live.incident.done-straight-away')">
            <UTextarea
              v-model="form.immediateAction"
              :maxlength="2000"
              autoresize
              size="xl"
            />
          </UFormField>
        </div>

        <PageSection
          :title="t('front-of-house.live.incident.section-when')"
          :description="t('front-of-house.live.incident.section-when-help')"
        >
          <div class="space-y-4">
            <UFormField :label="t('front-of-house.live.incident.day')">
              <URadioGroup
                v-model="day"
                :items="days"
                orientation="horizontal"
                size="xl"
                variant="card"
              />
            </UFormField>
            <UFormField
              id="fh-incident-when"
              :label="t('front-of-house.live.incident.when')"
              :help="t('front-of-house.live.incident.when-help')"
              :error="later ? t('front-of-house.live.incident.later') : undefined"
            >
              <UInputTime
                v-model="at"
                size="xl"
              />
            </UFormField>
            <UFormField :label="t('front-of-house.live.incident.where')">
              <UInput
                v-model="form.whereNote"
                :maxlength="120"
                size="xl"
              />
            </UFormField>
          </div>
        </PageSection>

        <FrontOfHouseIncidentWho
          ref="who"
          v-model="people"
          :crew="crew"
        />
      </template>
    </div>

    <template
      v-if="!sent"
      #footer
    >
      <div class="mx-auto max-w-2xl">
        <UButton
          size="xl"
          color="warning"
          block
          icon="i-lucide-send"
          :disabled="!online"
          loading-auto
          :label="t('front-of-house.live.incident.send')"
          @click="send"
        />
      </div>
    </template>
  </PageLive>
</template>
