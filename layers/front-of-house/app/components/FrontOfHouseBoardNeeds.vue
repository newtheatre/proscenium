<!-- Who is coming tonight needing help (FH-22), for someone leading: each booker's seat, companions and
     needs as badges. -->
<script setup lang="ts">
export interface BoardNeed { name: string, seat: string | null, needs: { key: string, label: string }[], companions: number }

defineProps<{ needs: BoardNeed[] }>()
const { t } = useT()
const describe = (n: BoardNeed) => [n.seat, n.companions ? t('front-of-house.live.companions', { count: n.companions }) : null].filter(Boolean).join(' · ')
</script>

<template>
  <section aria-labelledby="fh-board-needs">
    <h2
      id="fh-board-needs"
      class="mb-3 text-sm font-semibold text-muted"
    >
      {{ t('front-of-house.live.needs-tonight') }}
    </h2>
    <p
      v-if="!needs.length"
      class="text-muted"
    >
      {{ t('front-of-house.live.no-needs') }}
    </p>
    <RecordList
      v-else
      :label="t('front-of-house.live.needs-tonight')"
    >
      <RecordListItem
        v-for="(n, i) in needs"
        :key="i"
        icon="i-lucide-accessibility"
        :name="n.name"
        :description="describe(n)"
      >
        <template #below>
          <div class="flex flex-wrap gap-2">
            <UBadge
              v-for="need in n.needs"
              :key="need.key"
              color="neutral"
              variant="subtle"
              size="lg"
              :label="need.label"
            />
          </div>
        </template>
      </RecordListItem>
    </RecordList>
  </section>
</template>
