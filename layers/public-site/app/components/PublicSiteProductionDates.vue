<!-- A production page's dates and tickets: every public date, cancelled ones struck through,
     each with its booking action, access, line-up and video, or a line that dates are coming. -->
<script setup lang="ts">
const props = defineProps<{ production: ShowPage, prefix: string }>()
const { t } = useT()
const { dateTime, dayNamed, time, language } = useDates()
const { word } = usePublicWords(() => props.production.wording)

const dates = computed(() => props.production.performances)
const priceLine = computed(() => props.production.price ? priceSummary(props.production.price, t, language.value) : '')
const venues = computed(() => [...new Set(dates.value.map(p => p.venue.name))])
// A date says when latecomers are let in only where it differs from the show (one with no interval).
const differs = (p: ShowPagePerformance) => !!p.latecomers && p.state === 'scheduled' && p.latecomers !== props.production.latecomers
const where = (p: ShowPagePerformance) => venues.value.length > 1 || p.space.name !== p.venue.name ? `${p.space.name}, ${p.venue.name}` : ''
const people = (list: { creditedName: string, role: string }[]) => list.map(c => `${c.role}, ${c.creditedName}`).join('; ')
const forAct = (p: ShowPagePerformance, id: string) => (p.credits ?? []).filter(c => c.lineUpId === id)
const forDate = (p: ShowPagePerformance) => (p.credits ?? []).filter(c => !c.lineUpId)
</script>

<template>
  <section
    v-if="dates.length"
    aria-labelledby="dates-heading"
  >
    <h2
      id="dates-heading"
      class="mb-2 text-lg font-semibold text-highlighted"
    >
      {{ t('public-site.production.dates-and-tickets') }}
    </h2>
    <LatecomersNote
      v-if="production.latecomers && !production.past"
      :rule="production.latecomers"
      rules
      class="mb-2"
    />
    <ul class="divide-y divide-default border-y border-default">
      <li
        v-for="p in dates"
        :key="p.id"
        class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3"
      >
        <div class="min-w-0 space-y-1">
          <p :class="p.state === 'cancelled' ? 'text-muted line-through' : 'font-medium'">
            <time :datetime="new Date(p.startsAt).toISOString()">{{ dayNamed(p.startsAt) }}</time>
            <span v-if="p.label"> · {{ p.label }}</span>
          </p>
          <p class="text-sm text-muted">
            <span :class="p.state === 'cancelled' ? undefined : 'font-medium text-default'">{{ p.shape === 'drop-in' ? t('public-site.production.open-hours', { from: time(p.startsAt), until: time(p.endsAt) }) : time(p.startsAt) }}</span>{{ [where(p), p.shape !== 'drop-in' && p.doorsAt && p.state === 'scheduled' ? t('public-site.production.doors', { time: time(p.doorsAt) }) : ''].filter(Boolean).map(x => ` · ${x}`).join('') }}
          </p>
          <p
            v-if="p.effectsOff.length && p.state === 'scheduled'"
            class="text-sm"
          >
            {{ t('public-site.production.effects-off', { effects: p.effectsOff.join(', '), performance: word('performance') }) }}
          </p>
          <LatecomersNote
            v-if="differs(p)"
            :rule="p.latecomers!"
          />
          <ul
            v-if="p.access.length"
            class="flex flex-wrap gap-1"
            :aria-label="t('public-site.production.access', { performance: word('performance') })"
          >
            <li
              v-for="a in p.access"
              :key="a.termId"
            >
              <UBadge
                color="neutral"
                variant="outline"
                :label="a.detail ? `${a.label}: ${a.detail}` : a.label"
              />
            </li>
          </ul>
          <ol
            v-if="p.lineUp?.length && p.state !== 'cancelled'"
            class="space-y-0.5 text-sm"
            :aria-label="t('public-site.production.line-up')"
          >
            <li
              v-for="act in p.lineUp"
              :key="act.id"
            >
              <span
                v-if="act.startsAt !== null"
                class="me-2 text-muted tabular-nums"
              >{{ time(act.startsAt) }}</span>
              <ULink
                v-if="act.production"
                :to="`/${prefix}/${act.production.slug}`"
                class="font-medium"
              >{{ act.name }}</ULink>
              <span
                v-else
                class="font-medium"
              >{{ act.name }}</span>
              <span
                v-if="act.note"
                class="text-muted"
              > · {{ act.note }}</span>
              <span
                v-if="forAct(p, act.id).length"
                class="block text-muted"
              >{{ people(forAct(p, act.id)) }}</span>
            </li>
          </ol>
          <p
            v-if="forDate(p).length && p.state !== 'cancelled'"
            class="text-sm text-muted"
          >
            {{ t('public-site.production.on-this-date', { credits: people(forDate(p)), performance: word('performance') }) }}
          </p>
        </div>
        <span
          v-if="p.state === 'cancelled'"
          class="text-sm font-medium"
        >{{ t('public-site.production.date-cancelled') }}</span>
        <div
          v-else-if="p.state === 'scheduled'"
          class="flex flex-col items-end gap-1 text-end"
        >
          <PublicSiteBookingButton
            :booking="p.booking"
            :when="dateTime(p.startsAt)"
            :company="production.companyName"
            :title="production.title"
            :turn-up="production.freeTurnUp"
          />
          <span
            v-if="priceLine"
            class="text-sm text-muted"
          >{{ priceLine }}</span>
        </div>
        <VideoPlayer
          v-if="p.video && p.state !== 'cancelled'"
          class="col-span-2 mt-2"
          :host="p.video.host"
          :video-id="p.video.videoId"
          :watch-url="p.video.watchUrl"
          :playable="p.video.playable"
          :title="t('core.video.title', { production: production.title, date: dayNamed(p.startsAt) })"
        />
      </li>
    </ul>
  </section>
  <p
    v-else-if="!production.past"
    class="text-muted"
  >
    {{ t('public-site.production.dates-soon') }}
  </p>
</template>
