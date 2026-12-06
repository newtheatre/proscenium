<!-- P4 (RH-24, RH-20): the team's availability over the rehearsal period, four weeks at a time, and the
     team's availability request: how many have answered, Ask the team, and Close or Ask again. A day
     chosen here opens a new call on it in the planner above. -->
<script setup lang="ts">
import { today } from '@internationalized/date'

const props = defineProps<{ productionId: string, schedule: { firstDate: string, lastDate: string }, canManage: boolean }>()
const { t } = useT()
const dates = useDates()
const toast = useToast()
const { grid, refusal, canBack, canOn, back, on, ask, close } = useAvailabilityGrid(() => props.productionId, () => props.schedule)
const { data, status, error, refresh } = grid
const asking = ref(false)
const route = useRoute()
const router = useRouter()
const now = today(dates.zone.value).toString()
const plan = (day: string) => router.replace({ query: { ...route.query, week: day, new: day, call: undefined } })

const request = computed(() => data.value?.request ?? null)
const requestLine = computed(() => {
  const r = request.value
  if (!r) return t('rehearsals.availability.not-asked')
  const answered = t('rehearsals.availability.answered', { answered: r.counts.answered, asked: r.counts.asked + r.counts.answered + r.counts.lapsed })
  return r.state === 'open' ? `${t('rehearsals.availability.asked-by', { due: dates.dayBrief(r.dueOn) })} ${answered}` : `${t('rehearsals.availability.closed')} ${answered}`
})
const heading = computed(() => data.value?.days.length ? dates.range(data.value.days[0]!, data.value.days.at(-1)!) : '')
async function sent(dueOn: string, message: string | null) {
  const done = await ask(dueOn, message)
  if (done) toast.add({ title: t('rehearsals.availability.sent'), color: 'success' })
  return done
}
async function closeIt() {
  if (await close()) toast.add({ title: t('rehearsals.availability.closed-toast'), color: 'success' })
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm text-muted">
        {{ requestLine }}
      </p>
      <div
        v-if="canManage"
        class="flex gap-2"
      >
        <UButton
          v-if="request?.state === 'open'"
          color="neutral"
          variant="outline"
          icon="i-lucide-mail-x"
          :label="t('rehearsals.availability.close')"
          @click="closeIt"
        />
        <UButton
          v-else
          color="neutral"
          variant="outline"
          icon="i-lucide-mail-question"
          :label="t(request ? 'rehearsals.availability.ask-again' : 'rehearsals.availability.ask')"
          @click="asking = true"
        />
      </div>
    </div>
    <RefusalNotice
      v-if="!asking"
      :refusal="refusal"
    />
    <div class="flex items-center gap-2">
      <IconButton
        icon="i-lucide-chevron-left"
        :label="t('rehearsals.availability.earlier')"
        :disabled="!canBack"
        @click="back"
      />
      <span class="text-sm font-medium">{{ heading }}</span>
      <IconButton
        icon="i-lucide-chevron-right"
        :label="t('rehearsals.availability.later')"
        :disabled="!canOn"
        @click="on"
      />
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: g }">
        <EmptyState
          v-if="!g.people.length"
          icon="i-lucide-users"
          :title="t('rehearsals.availability.nobody')"
          :description="g.hidden ? t('rehearsals.availability.hidden', { count: g.hidden }) : undefined"
        />
        <template v-else>
          <RehearsalsAvailabilityGrid
            :days="g.days"
            :people="g.people"
            :can-plan="canManage"
            :today="now"
            @plan="plan"
          />
          <p
            v-if="g.hidden"
            class="text-sm text-muted"
          >
            {{ t('rehearsals.availability.hidden', { count: g.hidden }) }}
          </p>
        </template>
      </template>
    </DataBoundary>
    <RehearsalsAskTeam
      v-model:open="asking"
      :ask="sent"
      :refusal="refusal"
    />
  </div>
</template>
