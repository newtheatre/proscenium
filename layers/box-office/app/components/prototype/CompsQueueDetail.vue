<!-- PROTOTYPE variant D, "Queue and detail": a narrow queue on the left (needs you, yours, given), and the
     chosen comp in full on the right, with its performance's limit and the other comps on that night.
     On a phone the detail opens over the queue. -->
<script setup lang="ts">
import type { CompEntry, CompsScreen } from '../../composables/useComps'
import CompsQueueDetailBody from './CompsQueueDetailBody.vue'

const props = defineProps<{ data: CompsScreen, yours: CompEntry[], closed: CompEntry[], busy: string | null }>()
const emit = defineEmits<{ act: [r: CompEntry, verb: 'approve' | 'decline' | 'withdraw'] }>()
const { dateTime } = useDates()
const { ticketsFor, how } = useCompWords()
const route = useRoute()
const router = useRouter()
const phone = useScreenQuery('(max-width: 767px)')

const coming = computed(() => props.data.given.filter(r => r.startsAt >= props.data.now).sort((a, b) => a.startsAt - b.startsAt))
const groups = computed(() => [
  { key: 'needs', title: 'Needs you', icon: 'i-lucide-hand', rows: props.data.waiting },
  { key: 'yours', title: 'Your requests', icon: 'i-lucide-hourglass', rows: props.yours },
  { key: 'given', title: 'Given, coming up', icon: 'i-lucide-gift', rows: coming.value },
  { key: 'closed', title: 'Not given', icon: 'i-lucide-circle-slash', rows: props.closed },
].filter(g => g.rows.length))
const everything = computed(() => groups.value.flatMap(g => g.rows))
const chosenId = computed({
  get: () => (route.query.comp as string | undefined) ?? (phone.value ? undefined : everything.value[0]?.id),
  set: v => void router.replace({ query: { ...route.query, comp: v } }),
})
const chosen = computed(() => everything.value.find(r => r.id === chosenId.value) ?? null)
const sheet = computed({ get: () => phone.value && !!chosen.value, set: (v) => { if (!v) chosenId.value = undefined } })

const sum = (rs: CompEntry[]) => rs.reduce((s, r) => s + r.quantity, 0)
const sameNight = computed(() => chosen.value ? props.data.given.filter(r => r.performanceId === chosen.value!.performanceId && r.id !== chosen.value!.id) : [])
const givenThere = computed(() => sum(sameNight.value) + (chosen.value?.state === 'issued' ? chosen.value.quantity : 0))
const waiting = computed(() => chosen.value?.state === 'requested' && props.data.waiting.some(r => r.id === chosen.value!.id))
const after = computed(() => givenThere.value + (waiting.value ? chosen.value!.quantity : 0))
const facts = computed(() => {
  const r = chosen.value
  if (!r) return []
  return [
    { label: 'Performance', value: `${r.show}, ${dateTime(r.startsAt)}` },
    { label: 'Seats', value: r.reservation ? `Booking ${r.reservation}` : r.band },
    { label: 'Why', value: r.reason },
    { label: 'Asked by', value: r.requestedBy },
    ...(r.company ? [{ label: 'Company', value: r.companyUsed !== undefined ? `${r.company}, ${r.companyUsed} of ${r.companyAllowance} used` : r.company }] : []),
  ]
})
const status = (r: CompEntry) => ({ requested: 'Waiting', approved: 'Approved', issued: 'Given', declined: 'Declined', withdrawn: 'Withdrawn' })[r.state]
</script>

<template>
  <div class="grid gap-6 md:grid-cols-[minmax(16rem,22rem)_1fr]">
    <nav
      aria-label="Complimentary tickets"
      class="space-y-5"
    >
      <div
        v-for="g in groups"
        :key="g.key"
      >
        <h2 class="mb-1.5 flex items-center gap-1.5 px-2 text-xs font-medium uppercase text-muted">
          <UIcon
            :name="g.icon"
            class="size-3.5"
          />{{ g.title }} <span class="tabular-nums">({{ g.rows.length }})</span>
        </h2>
        <ul class="space-y-0.5">
          <li
            v-for="r in g.rows"
            :key="r.id"
          >
            <button
              type="button"
              class="w-full rounded-md px-2 py-2 text-left hover:bg-elevated"
              :class="r.id === chosenId ? 'bg-primary/10 ring-1 ring-primary/30' : ''"
              :aria-current="r.id === chosenId ? 'true' : undefined"
              @click="chosenId = r.id"
            >
              <span class="flex items-center gap-2">
                <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ ticketsFor(r) }}</span>
                <UIcon
                  v-if="r.route === 'booking'"
                  name="i-lucide-store"
                  class="size-4 shrink-0 text-muted"
                />
              </span>
              <span class="block truncate text-sm text-muted">{{ r.show }}, {{ dateTime(r.startsAt) }}</span>
            </button>
          </li>
        </ul>
      </div>
    </nav>

    <section
      v-if="!phone"
      class="self-start rounded-lg border border-default md:sticky md:top-4"
      aria-label="Chosen complimentary tickets"
    >
      <template v-if="chosen">
        <CompsQueueDetailBody
          :r="chosen"
          :facts="facts"
          :status="status(chosen)"
          :how="how(chosen)"
          :title="ticketsFor(chosen)"
          :cap="data.cap"
          :given="givenThere"
          :after="after"
          :waiting="waiting"
          :same-night="sameNight"
          :busy="busy"
          @act="(verb: 'approve' | 'decline' | 'withdraw') => emit('act', chosen!, verb)"
        />
      </template>
      <p
        v-else
        class="p-6 text-sm text-muted"
      >
        Choose a request to see it in full.
      </p>
    </section>
    <USlideover
      v-model:open="sheet"
      side="bottom"
      :title="chosen ? ticketsFor(chosen) : ''"
    >
      <template #body>
        <CompsQueueDetailBody
          v-if="chosen"
          :r="chosen"
          :facts="facts"
          :status="status(chosen)"
          :how="how(chosen)"
          :title="null"
          :cap="data.cap"
          :given="givenThere"
          :after="after"
          :waiting="waiting"
          :same-night="sameNight"
          :busy="busy"
          @act="(verb: 'approve' | 'decline' | 'withdraw') => emit('act', chosen!, verb)"
        />
      </template>
    </USlideover>
  </div>
</template>
