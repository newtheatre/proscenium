// A fixture setup step whose answer the tests set in `setup`.
export const setup = { done: false }

export default {
  to: '/console/seats',
  required: true,
  order: 50, // not-policy: its place on the checklist
  done: async () => setup.done,
}
