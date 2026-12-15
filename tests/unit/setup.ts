// The app's words, as the server holds them (layers/core/app/plugins/catalogues.server.ts).
import { addMessages } from '../../layers/core/app/utils/translate'

const catalogues = import.meta.glob<Record<string, string>>([
  '../../layers/*/i18n/en-GB.json',
  '../../layers/*/i18n/en-GB/*.json',
  '../../site/layers/*/i18n/en-GB.json',
  '../../site/layers/*/i18n/en-GB/*.json',
], { eager: true, import: 'default' })
for (const catalogue of Object.values(catalogues)) addMessages(catalogue)
