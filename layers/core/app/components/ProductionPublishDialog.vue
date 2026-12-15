<!-- The window a production's Publish opens: what is still to do, each a link to where it is done,
     or where the public page will appear and what would still be good to add. -->
<script setup lang="ts">
defineProps<{
  title: string
  needs: { key: string, sentence: string, link: string }[]
  publicPath: string
  wanted: { id: string, sentence: string }[]
  act: () => Promise<unknown>
}>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
</script>

<template>
  <UModal
    v-model:open="open"
    :title="needs.length ? t('core.production.publishing.not-ready') : t('core.production.publishing.title', { title })"
    :description="needs.length ? t('core.production.publishing.not-ready-help') : t('core.production.publishing.help')"
  >
    <template #body>
      <div class="space-y-4 text-sm">
        <ul
          v-if="needs.length"
          class="list-disc space-y-1 ps-5"
        >
          <li
            v-for="n in needs"
            :key="n.key"
          >
            <ULink
              :to="n.link"
              class="underline"
              @click="open = false"
            >
              {{ n.sentence }}
            </ULink>
          </li>
        </ul>
        <template v-else>
          <p>
            {{ t('core.production.publishing.page-at') }}
            <ULink
              :to="publicPath"
              target="_blank"
              class="underline"
            >{{ publicPath }}</ULink>{{ t('core.production.publishing.page-at-end') }}
          </p>
          <div v-if="wanted.length">
            <p>{{ t('core.production.publishing.wanted') }}</p>
            <ul class="list-disc space-y-1 ps-5">
              <li
                v-for="w in wanted"
                :key="w.id"
              >
                {{ w.sentence }}
              </li>
            </ul>
          </div>
        </template>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          :label="needs.length ? t('core.production.publishing.close') : t('core.form.cancel')"
          color="neutral"
          variant="outline"
          @click="open = false"
        />
        <UButton
          v-if="!needs.length"
          :label="t('core.production.publish')"
          icon="i-lucide-globe"
          loading-auto
          @click="act()"
        />
      </div>
    </template>
  </UModal>
</template>
