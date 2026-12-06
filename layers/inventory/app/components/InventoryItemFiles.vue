<!-- An item's photos and documents on its page (INV-10): photos as a row of pictures, manuals and
     receipts as a list; whoever may change the item adds one, which core checks first, or removes one. -->
<script setup lang="ts">
import { ITEM_PHOTO_TYPES, type ItemFiles } from '../../shared/item-files'

const props = defineProps<{ itemId: string, files: ItemFiles, editable: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const files = useItemFiles(() => props.itemId, () => emit('changed'))
const photoInput = useTemplateRef<HTMLInputElement>('photoInput')
const documentInput = useTemplateRef<HTMLInputElement>('documentInput')
</script>

<template>
  <div class="space-y-6">
    <input
      v-if="editable"
      ref="photoInput"
      type="file"
      class="sr-only"
      :accept="ITEM_PHOTO_TYPES"
      multiple
      :aria-label="t('inventory.item-files.add-photos')"
      tabindex="-1"
      @change="files.add('photo', $event)"
    >
    <input
      v-if="editable"
      ref="documentInput"
      type="file"
      class="sr-only"
      accept="application/pdf"
      multiple
      :aria-label="t('inventory.item-files.add-documents')"
      tabindex="-1"
      @change="files.add('document', $event)"
    >
    <PageSection :title="t('inventory.item-files.photos')">
      <template
        v-if="editable"
        #actions
      >
        <UButton
          icon="i-lucide-image-plus"
          color="neutral"
          variant="outline"
          :loading="files.photos.busy.value"
          :label="t('inventory.item-files.add-photos')"
          @click="photoInput?.click()"
        />
      </template>
      <p
        v-if="!props.files.photos.length"
        class="text-sm text-muted"
      >
        {{ t('inventory.item-files.no-photos') }}
      </p>
      <ul
        v-else
        class="grid grid-cols-2 gap-3 sm:grid-cols-4"
        :aria-label="t('inventory.item-files.photos')"
      >
        <li
          v-for="p in props.files.photos"
          :key="p.id"
          class="relative"
        >
          <a
            v-if="p.state === 'ready'"
            :href="p.url"
            target="_blank"
            rel="noopener"
            class="block overflow-hidden rounded-md border border-default"
          >
            <img
              :src="p.url"
              :alt="t('inventory.item-files.photo-of', { name: files.nameOf(p) })"
              class="aspect-square w-full object-cover"
              loading="lazy"
            >
          </a>
          <div
            v-else
            class="flex aspect-square items-center justify-center rounded-md border border-dashed border-default p-2 text-center text-xs text-muted"
          >
            {{ files.stateWord(p) }}
          </div>
          <IconButton
            v-if="editable"
            class="absolute end-1 top-1"
            icon="i-lucide-x"
            :label="t('inventory.item-files.remove', { name: files.nameOf(p) })"
            @click="files.remove('photo', p)"
          />
        </li>
      </ul>
    </PageSection>
    <PageSection :title="t('inventory.item-files.documents')">
      <template
        v-if="editable"
        #actions
      >
        <UButton
          icon="i-lucide-paperclip"
          color="neutral"
          variant="outline"
          :loading="files.documents.busy.value"
          :label="t('inventory.item-files.add-documents')"
          @click="documentInput?.click()"
        />
      </template>
      <p
        v-if="!props.files.documents.length"
        class="text-sm text-muted"
      >
        {{ t('inventory.item-files.no-documents') }}
      </p>
      <RecordList
        v-else
        flush
        :label="t('inventory.item-files.documents')"
      >
        <RecordListItem
          v-for="d in props.files.documents"
          :key="d.id"
          icon="i-lucide-file-text"
          :name="files.nameOf(d)"
          :to="d.state === 'ready' ? d.url : undefined"
          :description="files.stateWord(d) ?? undefined"
        >
          <template
            v-if="editable"
            #trailing
          >
            <IconButton
              icon="i-lucide-x"
              :label="t('inventory.item-files.remove', { name: files.nameOf(d) })"
              @click="files.remove('document', d)"
            />
          </template>
        </RecordListItem>
      </RecordList>
    </PageSection>
    <p
      v-if="files.problem.value"
      class="text-sm text-error"
      role="alert"
    >
      {{ files.problem.value }}
    </p>
  </div>
</template>
