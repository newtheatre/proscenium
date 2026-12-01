// An item's photos and documents (INV-10), as the item page shows them.
export const ITEM_FILE_KINDS = ['photo', 'document'] as const
export type ItemFileKind = typeof ITEM_FILE_KINDS[number]
export const ITEM_FILE_SLOTS: Record<ItemFileKind, string> = { photo: 'inventory.item-photo', document: 'inventory.item-document' }

export interface ItemFile { id: string, name: string | null, state: 'pending' | 'ready' | 'rejected', mediaType: string, url: string }
export interface ItemFiles { photos: ItemFile[], documents: ItemFile[] }
