// Sign-out forgets what the device kept for the person (Interface, part 2, "On the device") and asks
// first when writes made offline are still waiting.
import { describe, expect, it } from 'vitest'
import { forgetSignedInCopies, unsentWrites } from '../../app/utils/device-copies'

function storage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries))
  return {
    get length() { return map.size },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => { map.delete(k) },
    names: () => [...map.keys()].sort(),
  }
}

describe('device copies', () => {
  it('counts every write still waiting, on its way or not, across queues', () => {
    const s = storage({
      'proscenium:live-queue:box-office:door:perf_1': JSON.stringify({ items: [{}, {}], sending: [{}] }),
      'proscenium:live-queue:practice:box-office:headcount:perf_1': JSON.stringify({ items: [{}], sending: null }),
      'proscenium:live-queue:broken': '{not json',
      'proscenium:live-data:box-office:door:perf_1': JSON.stringify({ at: 1, data: { items: [{}, {}] } }),
    })
    expect(unsentWrites(s)).toBe(4)
    expect(unsentWrites(storage({}))).toBe(0)
  })

  it('does not count writes the server refused, since they will never send', () => {
    const s = storage({
      'proscenium:live-queue:bar:till:perf_1': JSON.stringify({ v: 2, items: [{ at: 1, item: {} }], sending: null, refused: [{ items: [{}, {}], reason: 'Gone' }] }),
    })
    expect(unsentWrites(s)).toBe(1)
  })

  it('forgets list columns, live copies, waiting writes and drafts, and keeps the rest', () => {
    const s = storage({
      'core:list-columns:people': '[]',
      'proscenium:live-data:box-office:door:perf_1': '{}',
      'proscenium:live-queue:box-office:door:perf_1': '{}',
      'proscenium:draft:venue': '{}',
      'proscenium:steps:setup': '{}',
      'core:video:autoplay': 'yes',
    })
    forgetSignedInCopies(s)
    expect(s.names()).toEqual(['core:video:autoplay', 'proscenium:steps:setup'])
  })
})
