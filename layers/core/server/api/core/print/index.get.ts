// Whether this site can make PDF files (a Browser Run binding named BROWSER), so pages offer Download PDF.
import { defineRoute, useContext } from '#kit'

export default defineRoute({ public: true, rateLimit: 'default' }, async () => ({ pdf: !!useContext().env.BROWSER }))
