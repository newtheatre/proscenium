<!-- A production's work labels (FE-25): eight to an A4 page, each with title, artist, medium, year,
     price or "Not for sale", and location, under the theatre's mark. Withdrawn works are left out. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

const PER_PAGE = 8 // not-policy: FE-25's eight labels to an A4 page
const { t } = useT()
const { data, status, error, refresh, printed, price, actions, back, printedAt } = await usePrintedWorks(() => t('festival.works.labels'))
const pages = computed(() => Array.from({ length: Math.ceil(printed.value.length / PER_PAGE) }, (_, i) => printed.value.slice(i * PER_PAGE, (i + 1) * PER_PAGE)))

useSeoMeta({ title: () => t('festival.works.labels') })
</script>

<template>
  <PageFrame
    :title="t('festival.works.labels')"
    :description="data?.title"
    :trail="back"
  >
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!printed.length"
        icon="i-lucide-tag"
        :title="t('festival.works.none')"
      />
      <PrintSheet
        v-else
        :title="t('festival.works.labels')"
        :printed-at="printedAt"
        variant="labels"
        class="space-y-6 print:space-y-0"
      >
        <div
          v-for="(page, n) in pages"
          :key="n"
          class="grid grid-cols-2 gap-3 print:h-[277mm] print:grid-rows-4 print:gap-0 print:break-after-page"
        >
          <article
            v-for="w in page"
            :key="w.id"
            class="flex flex-col justify-between rounded border border-default p-4 print:rounded-none print:border-black"
          >
            <div>
              <BrandMark
                paper
                size="xs"
                class="mb-2 text-xs font-semibold"
              />
              <h2 class="text-lg font-semibold">
                {{ w.title }}
              </h2>
              <p>{{ w.artistName }}</p>
              <p class="text-sm">
                {{ [w.medium, w.year].filter(Boolean).join(', ') }}
              </p>
            </div>
            <div class="flex items-end justify-between gap-2">
              <strong>{{ price(w) }}</strong>
              <span class="text-sm">{{ w.location }}</span>
            </div>
          </article>
        </div>
      </PrintSheet>
    </DataBoundary>
  </PageFrame>
</template>
