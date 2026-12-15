<!-- Practice (PM-S1, PM-12): the scenarios this person's training courses open, grouped under the live
     screen each opens, each a card with its summary, how long it takes and one button. The active session's card reads "Carry on", with
     "Start again" beside it; starting another first asks to leave the active one (S2). A scenario that
     cannot start here says why, with no button. An administrator sees every scenario. -->
<script setup lang="ts">
import type { PracticeList } from '../../composables/usePractice'

definePageMeta({ layout: 'live' })

const { t } = useT()
const { time } = useDates()
const { nameOf, listOf } = useModuleWords()
const { confirm } = useConfirm()
const { remember, start } = usePracticeActions()
const { data: list, status, error, refresh } = usePracticeList()
onMounted(() => refresh())
const failed = computed(() => status.value === 'error' && !list.value ? toRefusal(error.value) : null)

// The list names the live screen each scenario opens (PM-S1), which the cards are grouped under.
type Scenario = PracticeList['scenarios'][number] & { screen?: PracticeGroupScreen | null }
const scenarios = computed<Scenario[]>(() => list.value?.scenarios ?? [])
const groups = computed(() => practiceGroups(scenarios.value))
const active = computed(() => list.value?.active ?? null)
const labelOf = (id: string) => {
  const s = scenarios.value.find(c => c.id === id)
  return s ? t(s.label) : id
}
// The scenario's id, with ":again" when it is starting over, so only the button pressed spins.
const busy = ref<string | null>(null)

function why(blocked: NonNullable<Scenario['unavailable']>): string {
  return blocked.code === 'core.module.off' ? t('core.practice.unavailable.module', { module: nameOf(blocked.module ?? '') }) : t(`core.practice.unavailable.${blocked.code.split('.').pop()}`)
}
const factsOf = (s: Scenario) => [t('core.practice.list.minutes', { count: s.minutes }), s.openedBy ? t('core.practice.list.opened-by', { course: s.openedBy.course, lesson: s.openedBy.lesson }) : null].filter(Boolean).join(' · ')

async function begin(id: string, options: { again?: boolean } = {}) {
  const other = active.value && active.value.scenarioId !== id ? active.value.scenarioId : null
  if (other && !(await confirm({
    verb: t('core.practice.list.leave'),
    thing: labelOf(other),
    consequence: t('core.practice.list.replace-consequence', { starting: labelOf(id) }),
    button: t('core.practice.list.replace'),
  }))) return
  busy.value = options.again ? `${id}:again` : id
  try {
    remember('/practice')
    await start(id, { ...options, replace: !!other })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <PageLive :title="t('core.practice.title')">
    <div class="flex flex-col gap-4">
      <p
        v-if="scenarios.length"
        class="text-pretty text-muted"
      >
        {{ t('core.practice.list.intro') }}
      </p>
      <UAlert
        v-if="list?.checking && scenarios.length"
        color="info"
        variant="subtle"
        icon="i-lucide-shield-check"
        :title="t('core.practice.list.checking')"
      />
      <PageFailed
        v-if="failed"
        :reason="failed.reason"
        :status="failed.status"
        :code="failed.code"
        :remedy="failed.remedy"
        :retrying="status === 'pending'"
        @retry="refresh()"
      />
      <div
        v-else-if="!list"
        class="grid grid-cols-1 gap-4 lg:grid-cols-2"
        aria-hidden="true"
      >
        <USkeleton
          v-for="n in 2"
          :key="n"
          class="h-44 w-full"
        />
      </div>
      <EmptyState
        v-else-if="list && !list.enabled"
        icon="i-lucide-graduation-cap"
        :title="t('core.practice.list.off')"
      />
      <EmptyState
        v-else-if="list && !scenarios.length && list.checking"
        icon="i-lucide-graduation-cap"
        :title="t('core.practice.list.none-switched-on')"
        :description="list.offeredBy.length ? t('core.practice.list.offered-by', { modules: listOf(list.offeredBy.map(nameOf)) }) : t('core.practice.list.offered-by-none')"
        :action="list.offeredBy.length ? { label: t('core.practice.list.modules'), to: '/admin/modules' } : undefined"
      />
      <EmptyState
        v-else-if="list && !scenarios.length"
        icon="i-lucide-graduation-cap"
        :title="t('core.practice.list.none')"
        :description="t('core.practice.list.none-description')"
        :action="{ label: t('core.practice.list.my-training'), to: '/members/training' }"
      />
      <section
        v-for="g in groups"
        v-else
        :key="g.key"
        :aria-labelledby="`practice-screen-${g.key || 'other'}`"
        class="flex flex-col gap-3"
      >
        <h2
          :id="`practice-screen-${g.key || 'other'}`"
          class="flex items-center gap-2 text-lg font-semibold text-highlighted"
        >
          <UIcon
            v-if="g.screen?.icon"
            :name="g.screen.icon"
            class="size-5 shrink-0 text-muted"
          />
          {{ g.screen ? t(g.screen.label) : t('core.practice.list.other-screens') }}
        </h2>
        <ul class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <li
            v-for="s in g.scenarios"
            :key="s.id"
          >
            <UCard class="h-full">
              <div class="flex h-full flex-col gap-3">
                <div class="flex flex-col gap-1">
                  <h3 class="text-base font-semibold text-highlighted">
                    {{ t(s.label) }}
                  </h3>
                  <p class="text-pretty text-muted">
                    {{ t(s.summary) }}
                  </p>
                  <p class="text-sm text-muted">
                    {{ factsOf(s) }}
                  </p>
                </div>
                <p
                  v-if="s.unavailable"
                  class="mt-auto flex items-start gap-2 text-warning"
                >
                  <UIcon
                    name="i-lucide-triangle-alert"
                    class="mt-0.5 size-5 shrink-0"
                  />
                  {{ why(s.unavailable) }}
                </p>
                <div
                  v-else-if="active?.scenarioId === s.id"
                  class="mt-auto flex flex-wrap items-center gap-2"
                >
                  <UButton
                    size="xl"
                    icon="i-lucide-play"
                    :loading="busy === s.id"
                    :disabled="busy !== null"
                    :label="t('core.practice.list.carry-on')"
                    @click="begin(s.id)"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xl"
                    icon="i-lucide-rotate-ccw"
                    :loading="busy === `${s.id}:again`"
                    :disabled="busy !== null"
                    :label="t('core.practice.panel.again')"
                    @click="begin(s.id, { again: true })"
                  />
                  <span class="text-sm text-muted">{{ t('core.practice.list.started', { time: time(active.startedAt) }) }}</span>
                </div>
                <!-- With a practice under way, carrying on is the one solid button; starting another means leaving it. -->
                <UButton
                  v-else
                  size="xl"
                  class="mt-auto self-start"
                  icon="i-lucide-play"
                  :color="active ? 'neutral' : 'primary'"
                  :variant="active ? 'outline' : 'solid'"
                  :loading="busy === s.id"
                  :disabled="busy !== null"
                  :label="t('core.practice.list.start')"
                  @click="begin(s.id)"
                />
              </div>
            </UCard>
          </li>
        </ul>
      </section>
    </div>
  </PageLive>
</template>
