// An item's photos and documents (INV-10), as the item page shows them.
export const ITEM_FILE_KINDS = ['photo', 'document'] as const
export type ItemFileKind = typeof ITEM_FILE_KINDS[number]
export const ITEM_FILE_SLOTS: Record<ItemFileKind, string> = { photo: 'inventory.item-photo', document: 'inventory.item-document' }
export const ITEM_PHOTO_LIMIT = 8 // not-policy: the photo slot's count in part 5
export const ITEM_PHOTO_TYPES = 'image/png,image/jpeg,image/webp'

export interface ItemFile { id: string, name: string | null, state: 'pending' | 'ready' | 'rejected', mediaType: string, url: string }
export interface ItemFiles { photos: ItemFile[], documents: ItemFile[] }
