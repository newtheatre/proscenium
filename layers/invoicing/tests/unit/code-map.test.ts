// An export profile's code map, with Nuxt's auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref, watch } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { unmappedOf, useCodeMap, type ProfileAccount } from '../../app/composables/useCodeMap'

afterEach(() => vi.unstubAllGlobals())

const account = (id: string, module: string, used: boolean, code: string | null, sortCode = id): ProfileAccount =>
  ({ id, code: sortCode, name: id, kind: 'income', module, used, money: false, codes: code === null ? [] : [{ postingKind: null, code, codeName: '' }] })

describe('useCodeMap', () => {
  it('groups by module with used, uncoded accounts first, saves a code and keeps a refusal under its row', async () => {
    const app = stubApp(null, { fail: (_path, method) => method === 'PUT' && app.calls.length > 1 ? { reason: 'Too long' } : undefined })
    vi.stubGlobal('watch', watch)
    const accounts = ref([account('a', 'tickets', true, '4000', '1'), account('b', 'tickets', true, null, '2'), account('c', 'bar', false, null)])
    let saves = 0
    const map = useCodeMap(() => 'pro_1', () => accounts.value, async () => { saves++ })
    expect(map.groups.value.map(g => [g.module, g.accounts.map(a => a.id)])).toEqual([['tickets', ['b', 'a']], ['bar', ['c']]])
    expect(unmappedOf(accounts.value).map(a => a.id)).toEqual(['b'])

    map.draftOf('b', null).code = ' 4100 '
    await map.saveCode(accounts.value[1]!, null)
    expect(app.calls[0]).toMatchObject({ path: '/api/invoicing/exports/profiles/pro_1/codes', options: { method: 'PUT', body: { accountId: 'b', postingKind: null, code: '4100', codeName: '', remove: false } } })
    expect(saves).toBe(1)

    map.addKind(accounts.value[0]!, 'refund')
    expect(map.kindsLeft(accounts.value[0]!)).not.toContain('refund')
    await map.saveCode(accounts.value[0]!, 'refund')
    expect(map.codeError.value['a|refund']).toBe('Too long')
  })
})
