import { demo, farmSchema, todayNG } from './model.ts'
import type { Farm } from './model.ts'

export const FARMS_KEY = 'farmwise-v1'
const PREFS_KEY = 'farmwise-prefs'

/** Keep every farm that validates; report how many had to be dropped. */
function parseFarms(raw: string): { farms: Farm[]; dropped: number } {
  let list: unknown
  try {
    list = JSON.parse(raw)
  } catch {
    return { farms: [], dropped: 1 }
  }
  if (!Array.isArray(list)) return { farms: [], dropped: 1 }
  const farms: Farm[] = []
  const ids = new Set<string>()
  let dropped = 0
  for (const x of list) {
    const r = farmSchema.safeParse(x)
    if (r.success && !ids.has(r.data.id)) {
      ids.add(r.data.id)
      farms.push(r.data)
    } else dropped++
  }
  return { farms, dropped }
}

const CORRUPT_PREFIX = FARMS_KEY + '-corrupt-'

/** Untouched copies of data that could not be read, newest first. */
export function corruptCopies(): { key: string; time: number }[] {
  try {
    const list: { key: string; time: number }[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(CORRUPT_PREFIX))
        list.push({ key, time: Number(key.slice(CORRUPT_PREFIX.length)) || 0 })
    }
    return list.sort((a, b) => b.time - a.time)
  } catch {
    return []
  }
}
export function readCorruptCopy(key: string): string | null {
  try {
    return key.startsWith(CORRUPT_PREFIX) ? localStorage.getItem(key) : null
  } catch {
    return null
  }
}
export function removeCorruptCopy(key: string): void {
  try {
    if (key.startsWith(CORRUPT_PREFIX)) localStorage.removeItem(key)
  } catch {}
}
/** Store `raw` under a new key. Cached forecasts are dropped if that is what it takes to fit. */
function keepCopy(raw: string): boolean {
  if (corruptCopies().some((c) => readCorruptCopy(c.key) === raw)) return true
  for (const retry of [false, true]) {
    if (retry) pruneWeatherCache([])
    try {
      localStorage.setItem(CORRUPT_PREFIX + Date.now(), raw)
      return true
    } catch {}
  }
  return false
}

/**
 * `unsaved` is set when some data could not be read AND no copy of it could be stored. The
 * caller must not save until the user has that text, because saving would destroy it.
 */
export function loadFarms(): {
  farms: Farm[]
  failure: boolean
  recovered: number
  unsaved?: string
} {
  let raw: string | null
  try {
    raw = localStorage.getItem(FARMS_KEY)
  } catch {
    return { farms: [demo(todayNG())], failure: true, recovered: 0 }
  }
  if (raw == null) return { farms: [demo(todayNG())], failure: false, recovered: 0 }
  const { farms, dropped } = parseFarms(raw)
  // Keep the untouched original so nothing is lost when the next save overwrites it.
  const kept = !dropped || keepCopy(raw)
  return {
    farms: farms.length ? farms : [demo(todayNG())],
    failure: false,
    recovered: dropped,
    ...(kept ? {} : { unsaved: raw }),
  }
}

export function saveFarms(farms: Farm[]): boolean {
  try {
    localStorage.setItem(FARMS_KEY, JSON.stringify(farms))
    return true
  } catch {
    return false
  }
}

/** Calls `cb` when another tab writes valid farm data. Returns an unsubscribe function. */
export function onExternalChange(cb: (farms: Farm[]) => void): () => void {
  const handler = (e: StorageEvent) => {
    if (e.key !== FARMS_KEY || e.newValue == null) return
    const { farms, dropped } = parseFarms(e.newValue)
    if (farms.length && !dropped) cb(farms)
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}

export type Prefs = { theme: 'system' | 'light' | 'dark'; view: 'grid' | 'list' }
const defaults: Prefs = { theme: 'system', view: 'grid' }

export function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null')
    if (!p || typeof p !== 'object') return { ...defaults }
    return {
      theme: ['system', 'light', 'dark'].includes(p.theme) ? p.theme : defaults.theme,
      view: ['grid', 'list'].includes(p.view) ? p.view : defaults.view,
    }
  } catch {
    return { ...defaults }
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ theme: p.theme, view: p.view }))
  } catch {}
}

/**
 * Remove cached forecasts except those in `keep`. Keys are the request URL, which is relative
 * when WEATHER_ENDPOINT is a same-origin proxy.
 */
export function pruneWeatherCache(keep: string[]): void {
  try {
    const stale: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && /^https?:\/\/|^\/.*[?&]latitude=/.test(k) && !keep.includes(k)) stale.push(k)
    }
    for (const k of stale) localStorage.removeItem(k)
  } catch {}
}

export function downloadFile(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
