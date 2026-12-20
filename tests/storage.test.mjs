import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { demo, todayNG } from '../src/model.ts'
import {
  FARMS_KEY,
  loadFarms,
  saveFarms,
  onExternalChange,
  loadPrefs,
  savePrefs,
  pruneWeatherCache,
  corruptCopies,
  readCorruptCopy,
  removeCorruptCopy,
} from '../src/storage.ts'

// Minimal in-memory Web Storage + window event stubs (Node has neither by default).
class MemoryStorage {
  map = new Map()
  failGet = false
  failSet = false
  get length() {
    return this.map.size
  }
  key(i) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k) {
    if (this.failGet) throw new Error('SecurityError')
    return this.map.has(k) ? this.map.get(k) : null
  }
  setItem(k, v) {
    if (this.failSet) throw new Error('QuotaExceededError')
    this.map.set(k, String(v))
  }
  removeItem(k) {
    this.map.delete(k)
  }
}
let store
const listeners = new Map()
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: {
    addEventListener: (type, fn) => listeners.set(fn, type),
    removeEventListener: (type, fn) => listeners.delete(fn),
  },
})
const emit = (type, event) => {
  for (const [fn, t] of listeners) if (t === type) fn(event)
}
beforeEach(() => {
  store = new MemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
  listeners.clear()
})

const farmA = { ...demo('2026-12-17'), id: 'farm-a', name: 'Farm A' }
const farmB = { ...demo('2026-12-17'), id: 'farm-b', name: 'Farm B', demo: false }
const corruptKeys = () => [...store.map.keys()].filter((k) => k.startsWith(FARMS_KEY + '-corrupt-'))

test('FARMS_KEY is the existing storage key', () => {
  assert.equal(FARMS_KEY, 'farmwise-v1')
})

test('empty storage loads a demo farm without failure', () => {
  const r = loadFarms()
  assert.equal(r.failure, false)
  assert.equal(r.recovered, 0)
  assert.equal(r.farms.length, 1)
  assert.equal(r.farms[0].demo, true)
  assert.equal(r.farms[0].fields[0].start <= todayNG(), true)
})

test('valid saved farms load unchanged', () => {
  store.setItem(FARMS_KEY, JSON.stringify([farmA, farmB]))
  const r = loadFarms()
  assert.deepEqual(r, { farms: [farmA, farmB], failure: false, recovered: 0 })
  assert.deepEqual(corruptKeys(), [])
})

test('one corrupt farm is dropped, the rest salvaged and the raw data kept', () => {
  const bad = { ...farmB, id: 'farm-bad', fields: [{ ...farmB.fields[0], area: -1 }] }
  const raw = JSON.stringify([farmA, bad, farmB])
  store.setItem(FARMS_KEY, raw)
  const r = loadFarms()
  assert.equal(r.failure, false)
  assert.equal(r.recovered, 1)
  assert.deepEqual(
    r.farms.map((f) => f.id),
    ['farm-a', 'farm-b'],
  )
  const keys = corruptKeys()
  assert.equal(keys.length, 1)
  assert.match(keys[0], /^farmwise-v1-corrupt-\d+$/)
  assert.equal(store.getItem(keys[0]), raw)
})

test('duplicate farm ids keep the first copy', () => {
  store.setItem(FARMS_KEY, JSON.stringify([farmA, farmA]))
  const r = loadFarms()
  assert.equal(r.farms.length, 1)
  assert.equal(r.recovered, 1)
})

test('total garbage falls back to the demo farm and keeps the raw copy', () => {
  for (const raw of ['{not json', '"a string"', '{"id":1}', '[1,2,3]', '[]']) {
    store = new MemoryStorage()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
    store.setItem(FARMS_KEY, raw)
    const r = loadFarms()
    assert.equal(r.failure, false, raw)
    assert.equal(r.farms.length, 1, raw)
    assert.equal(r.farms[0].demo, true, raw)
    if (raw === '[]') {
      assert.equal(r.recovered, 0)
      assert.equal(corruptKeys().length, 0)
    } else {
      assert.ok(r.recovered >= 1, raw)
      assert.equal(store.getItem(corruptKeys()[0]), raw)
    }
  }
})

test('corrupt data still loads when the backup copy cannot be written', () => {
  store.setItem(FARMS_KEY, JSON.stringify([farmA, { nope: true }]))
  store.failSet = true
  const r = loadFarms()
  assert.equal(r.recovered, 1)
  assert.deepEqual(
    r.farms.map((f) => f.id),
    ['farm-a'],
  )
})

test('unreadable storage reports failure and still returns a usable farm', () => {
  store.failGet = true
  const r = loadFarms()
  assert.equal(r.failure, true)
  assert.equal(r.farms.length, 1)
  assert.equal(r.recovered, 0)
})

test('saveFarms writes JSON and reports quota errors', () => {
  assert.equal(saveFarms([farmA]), true)
  assert.deepEqual(JSON.parse(store.getItem(FARMS_KEY)), [farmA])
  store.failSet = true
  assert.equal(saveFarms([farmA, farmB]), false)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined })
  assert.equal(saveFarms([farmA]), false)
})

test('onExternalChange forwards valid farms for our key only and unsubscribes', () => {
  const seen = []
  const stop = onExternalChange((farms) => seen.push(farms))
  emit('storage', { key: 'other', newValue: JSON.stringify([farmA]) })
  emit('storage', { key: FARMS_KEY, newValue: null })
  emit('storage', { key: FARMS_KEY, newValue: '{broken' })
  emit('storage', { key: FARMS_KEY, newValue: JSON.stringify([farmA, { bad: 1 }]) })
  emit('storage', { key: FARMS_KEY, newValue: JSON.stringify([farmB]) })
  assert.deepEqual(seen, [[farmB]])
  stop()
  assert.equal(listeners.size, 0)
  emit('storage', { key: FARMS_KEY, newValue: JSON.stringify([farmA]) })
  assert.equal(seen.length, 1)
})

test('prefs default, round-trip and ignore invalid values', () => {
  assert.deepEqual(loadPrefs(), { theme: 'system', view: 'grid', backups: {} })
  savePrefs({ theme: 'dark', view: 'list', backups: {} })
  assert.deepEqual(loadPrefs(), { theme: 'dark', view: 'list', backups: {} })
  assert.deepEqual(JSON.parse(store.getItem('farmwise-prefs')), {
    theme: 'dark',
    view: 'list',
    backups: {},
  })
  store.setItem('farmwise-prefs', '{oops')
  assert.deepEqual(loadPrefs(), { theme: 'system', view: 'grid', backups: {} })
  store.setItem('farmwise-prefs', JSON.stringify({ theme: 'neon', view: 'list' }))
  assert.deepEqual(loadPrefs(), { theme: 'system', view: 'list', backups: {} })
  store.setItem('farmwise-prefs', '42')
  assert.deepEqual(loadPrefs(), { theme: 'system', view: 'grid', backups: {} })
  store.failGet = true
  assert.deepEqual(loadPrefs(), { theme: 'system', view: 'grid', backups: {} })
  store.failSet = true
  assert.doesNotThrow(() => savePrefs({ theme: 'light', view: 'grid', backups: {} }))
})

test('pruneWeatherCache keeps listed forecasts and all non-weather keys', () => {
  const keep = 'https://api.open-meteo.com/v1/forecast?latitude=11.08&longitude=7.71'
  const drop1 = 'https://api.open-meteo.com/v1/forecast?latitude=6.6&longitude=3.35'
  const drop2 = 'http://localhost:9000/forecast?latitude=9&longitude=7'
  store.setItem(keep, '{}')
  store.setItem(drop1, '{}')
  store.setItem(drop2, '{}')
  store.setItem(FARMS_KEY, '[]')
  store.setItem('farmwise-prefs', '{}')
  store.setItem('farmwise-v1-corrupt-1', 'x')
  pruneWeatherCache([keep])
  assert.deepEqual([...store.map.keys()].sort(), [
    'farmwise-prefs',
    'farmwise-v1',
    'farmwise-v1-corrupt-1',
    keep,
  ])
  pruneWeatherCache([])
  assert.equal(store.getItem(keep), null)
  store.failGet = true
  assert.doesNotThrow(() => pruneWeatherCache([]))
})

test('unreadable data that cannot be copied is handed back instead of being lost', () => {
  const raw = JSON.stringify([farmA, { ...farmB, fields: [{ ...farmB.fields[0], crop: 'Banana' }] }])
  store.setItem(FARMS_KEY, raw)
  store.failSet = true
  const r = loadFarms()
  assert.equal(r.recovered, 1)
  assert.equal(r.unsaved, raw)
  assert.equal(store.getItem(FARMS_KEY), raw)
})

test('cached forecasts make way for a copy of unreadable data', () => {
  const weather = 'https://api.open-meteo.com/v1/forecast?latitude=1'
  store.setItem(weather, '{}')
  store.setItem(FARMS_KEY, '{bad')
  const set = store.setItem.bind(store)
  store.setItem = (k, v) => {
    if (store.map.has(weather)) throw new Error('QuotaExceededError')
    set(k, v)
  }
  assert.equal(loadFarms().unsaved, undefined)
  assert.equal(corruptCopies().length, 1)
})

test('copies of unreadable data are listed once, readable and removable', () => {
  store.setItem(FARMS_KEY, '{bad')
  loadFarms()
  loadFarms()
  const [copy, ...more] = corruptCopies()
  assert.equal(more.length, 0)
  assert.equal(readCorruptCopy(copy.key), '{bad')
  removeCorruptCopy(FARMS_KEY)
  assert.equal(readCorruptCopy(FARMS_KEY), null)
  assert.equal(store.getItem(FARMS_KEY), '{bad')
  removeCorruptCopy(copy.key)
  assert.deepEqual(corruptCopies(), [])
})

test('forecasts cached from a same-origin weather proxy are pruned too', () => {
  store.setItem('/api/forecast?latitude=1&longitude=2', '{}')
  store.setItem('/api/forecast?latitude=3&longitude=4', '{}')
  store.setItem('farmwise-prefs', '{}')
  pruneWeatherCache(['/api/forecast?latitude=3&longitude=4'])
  assert.deepEqual([...store.map.keys()], ['/api/forecast?latitude=3&longitude=4', 'farmwise-prefs'])
})

test('saveFarms makes room by dropping cached forecasts', () => {
  const weather = 'https://api.open-meteo.com/v1/forecast?latitude=1'
  store.setItem(weather, '{}')
  const set = store.setItem.bind(store)
  store.setItem = (k, v) => {
    if (store.map.has(weather)) throw new Error('QuotaExceededError')
    set(k, v)
  }
  assert.equal(saveFarms([farmA]), true)
  assert.equal(store.getItem(weather), null)
  assert.deepEqual(JSON.parse(store.getItem(FARMS_KEY)), [farmA])
})

test('data from another tab that this version cannot read is kept and reported', () => {
  const seen = []
  let unreadable = 0
  onExternalChange(
    (farms) => seen.push(farms),
    () => unreadable++,
  )
  const newer = JSON.stringify([farmA, { ...farmB, fields: [{ ...farmB.fields[0], crop: 'Banana' }] }])
  emit('storage', { key: FARMS_KEY, newValue: newer })
  assert.equal(unreadable, 1)
  assert.deepEqual(seen, [])
  assert.equal(readCorruptCopy(corruptCopies()[0].key), newer)
  emit('storage', { key: FARMS_KEY, newValue: JSON.stringify([farmB]) })
  assert.deepEqual(seen, [[farmB]])
  assert.equal(unreadable, 1)
})

test('backup dates in prefs are validated and round-trip', () => {
  savePrefs({ theme: 'light', view: 'grid', backups: { 'farm-a': '2026-12-01' } })
  assert.deepEqual(loadPrefs().backups, { 'farm-a': '2026-12-01' })
  store.setItem(
    'farmwise-prefs',
    JSON.stringify({ theme: 'dark', backups: { a: '2026-11-30T10:00:00Z', b: 5, c: 'soon' } }),
  )
  assert.deepEqual(loadPrefs(), { theme: 'dark', view: 'grid', backups: { a: '2026-11-30' } })
  store.setItem('farmwise-prefs', JSON.stringify({ backups: ['2026-01-01'] }))
  assert.deepEqual(loadPrefs().backups, {})
  // Older saved prefs without backups still load
  store.setItem('farmwise-prefs', JSON.stringify({ theme: 'dark', view: 'list' }))
  assert.deepEqual(loadPrefs(), { theme: 'dark', view: 'list', backups: {} })
})

test('saved farms from before the new crops and fields load unchanged', () => {
  // Shape written by the previous version: no expense types, no entries on the demo.
  const old = { ...farmB, entries: [{ id: 'old-e', field: farmB.fields[0].id, category: 'Expense', date: '2026-01-02', note: 'Seed', amount: 100, kg: 0 }] }
  store.setItem(FARMS_KEY, JSON.stringify([old]))
  const r = loadFarms()
  assert.deepEqual(r.farms, [old])
  assert.equal(r.recovered, 0)
})
