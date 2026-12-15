// A contribution's code is its owner's, so each of its functions runs as its owner: the request is
// Payments', but what a contribution signs or reads under its module's name is its own to use. The
// unit still commits in Payments' context.
import { runInContext, useContext } from '#kit'

export function asOwner<T extends object>(module: string, contribution: T): T {
  const wrapped = Object.entries(contribution).map(([name, member]) => [
    name,
    typeof member === 'function' ? (...args: unknown[]) => runInContext({ ...useContext(), module }, () => member.apply(contribution, args)) : member,
  ])
  return Object.fromEntries(wrapped) as T
}
