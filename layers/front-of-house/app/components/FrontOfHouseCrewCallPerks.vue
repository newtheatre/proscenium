<!-- A crew call's Perks tab (FH-50): T-shirts by size and meals by day, earned and handed out, with
     the names behind "Show list". Reading the names is audited, and dietary needs come only with
     view-needs. -->
<script setup lang="ts">
export interface CrewCallPerks {
  tshirts: { size: string | null, earned: number, handed: number, toHand: number }[]
  tshirtsEarly: number
  meals: { day: string, earned: number, handed: number, needs: { need: string, count: number | null }[] }[]
  mealsEarly: number
  roles: { tshirtSize?: string, mealDays?: string, dietaryNeed?: string }
  questions: { key: string, label: string }[]
}
interface PerkPerson { accountId: string, name: string, shifts: number, tshirt: boolean, size: string | null, mealDays: string[], needs: string[], handed: { item: 'tshirt' | 'meal', day: string | null }[] }

const props = defineProps<{ call: { id: string, name: string, tshirtMinShifts: number | null, mealMinMinutes: number | null }, perks: CrewCallPerks }>()
const { t } = useT()
const dates = useDates()

const list = ref<{ needs: boolean, people: PerkPerson[] } | null>(null)
const showing = ref(false)
async function showList() {
  list.value = await useNuxtApp().$api<{ needs: boolean, people: PerkPerson[] }>(`/api/front-of-house/crew-calls/${encodeURIComponent(props.call.id)}/perks/people`)
  showing.value = true
}
const sizeLabel = (size: string | null) => size ?? t('front-of-house.crew-calls.perks.no-size')
const needCount = (count: number | null) => count === null ? t('front-of-house.crew-calls.perks.fewer-than-3') : String(count)
const describe = (p: PerkPerson, needs: boolean) => [
  p.tshirt ? t('front-of-house.crew-calls.perks.person-tshirt', { size: sizeLabel(p.size) }) : null,
  p.mealDays.length ? t('front-of-house.crew-calls.perks.person-meals', { days: p.mealDays.map(day => dates.dayBrief(day)).join(', ') }) : null,
  needs && p.needs.length ? p.needs.join(', ') : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <div class="space-y-8">
    <PageSection :title="t('front-of-house.crew-calls.perks.tshirts')">
      <p
        v-if="call.tshirtMinShifts === null"
        class="text-sm text-muted"
      >
        {{ t('front-of-house.crew-calls.perks.no-tshirts') }}
      </p>
      <RecordList
        v-else-if="perks.tshirts.length"
        :label="t('front-of-house.crew-calls.perks.tshirts')"
        :flush="!perks.tshirtsEarly"
      >
        <RecordListItem
          v-for="row in perks.tshirts"
          :key="row.size ?? ''"
          :name="sizeLabel(row.size)"
          :description="t('front-of-house.crew-calls.perks.tshirt-line', { earned: row.earned, handed: row.handed, toHand: row.toHand })"
        />
      </RecordList>
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('front-of-house.crew-calls.perks.none-earned') }}
      </p>
      <p
        v-if="perks.tshirtsEarly"
        class="text-sm text-muted"
      >
        {{ t('front-of-house.crew-calls.perks.early', { count: perks.tshirtsEarly }) }}
      </p>
    </PageSection>
    <PageSection :title="t('front-of-house.crew-calls.perks.meals')">
      <p
        v-if="call.mealMinMinutes === null"
        class="text-sm text-muted"
      >
        {{ t('front-of-house.crew-calls.perks.no-meals') }}
      </p>
      <RecordList
        v-else
        :label="t('front-of-house.crew-calls.perks.meals')"
        :flush="!perks.mealsEarly"
      >
        <RecordListItem
          v-for="row in perks.meals"
          :key="row.day"
          :name="dates.dayNamed(row.day)"
          :description="[t('front-of-house.crew-calls.perks.meal-line', { earned: row.earned, handed: row.handed }), ...row.needs.map(n => `${n.need}: ${needCount(n.count)}`)].join(' · ')"
        />
      </RecordList>
      <p
        v-if="perks.mealsEarly"
        class="text-sm text-muted"
      >
        {{ t('front-of-house.crew-calls.perks.early', { count: perks.mealsEarly }) }}
      </p>
    </PageSection>
    <div class="flex flex-wrap gap-3">
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-list"
        :label="t('front-of-house.crew-calls.perks.show-list')"
        loading-auto
        @click="showList"
      />
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-shirt"
        :to="`/live/front-of-house/handouts/${encodeURIComponent(call.id)}`"
        :label="t('front-of-house.crew-calls.perks.open-handouts')"
      />
    </div>
    <UModal
      v-model:open="showing"
      :title="t('front-of-house.crew-calls.perks.list-title', { call: call.name })"
    >
      <template #body>
        <RecordList
          v-if="list?.people.length"
          :label="t('front-of-house.crew-calls.tab.crew')"
        >
          <RecordListItem
            v-for="p in list.people"
            :key="p.accountId"
            icon="i-lucide-user"
            :name="p.name"
            :description="describe(p, list.needs)"
          />
        </RecordList>
        <p
          v-else
          class="text-muted"
        >
          {{ t('front-of-house.crew-calls.no-crew.title') }}
        </p>
      </template>
    </UModal>
  </div>
</template>
