/** The place this device last sold at, where its next till session opens. */
export const tillPlace = () => deviceKept('payments.till.space', { text: true })
