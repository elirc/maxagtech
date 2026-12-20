/**
 * Browser history for the app shell. A location is the page, the stack of open dialogs and the
 * field shown in the field panel. History always holds the same chain of entries for a location:
 * the Overview, then the page (if it is not the Overview), then one entry per open dialog. So
 * Back closes the top dialog, then returns to the Overview, then leaves the app.
 *
 * React state stays the source of truth: the shell calls `syncHistory(loc)` after each change and
 * this module adds, rewinds or rewrites entries to match. Only the user's own Back/Forward calls
 * `onNavigate`. Rewinding is asynchronous (history.go), so changes made meanwhile wait for it.
 * Only the query string is used (?page=calendar&field=<id>), which works with the service worker
 * and with any static server.
 */
export type Loc = { page: string; panels: string[]; field?: string }
type Saved = { fw: number; chain: (Loc | null)[] }

let chain: (Loc | undefined)[] = []
let pos = 0
let pending = false
let want: Loc | undefined
let home = ''
let started = false
let timer: ReturnType<typeof setTimeout> | undefined
let toUrl: (l: Loc) => string = () => location.pathname
let listener: (l: Loc) => void = () => {}

const same = (a: Loc | undefined, b: Loc) =>
  !!a &&
  a.page === b.page &&
  (a.field || '') === (b.field || '') &&
  a.panels.join('/') === b.panels.join('/')

function valid(x: unknown): x is Loc {
  const l = x as Loc
  return (
    !!l &&
    typeof l.page === 'string' &&
    Array.isArray(l.panels) &&
    l.panels.every((p) => typeof p === 'string') &&
    (l.field === undefined || typeof l.field === 'string')
  )
}

/** The history entries that lead to `l`. */
export function chainFor(l: Loc, root: string): Loc[] {
  const out: Loc[] = [{ page: root, panels: [] }]
  if (l.page !== root) out.push({ page: l.page, panels: [] })
  for (let i = 1; i <= l.panels.length; i++) {
    const panels = l.panels.slice(0, i)
    out.push(
      panels.includes('field') && l.field
        ? { page: l.page, panels, field: l.field }
        : { page: l.page, panels },
    )
  }
  return out
}

function write(kind: 'push' | 'replace', l: Loc) {
  if (kind === 'push') pos++
  chain.length = pos + 1
  chain[pos] = l
  const state: Saved = { fw: pos, chain: chain.map((x) => x ?? null) }
  try {
    if (kind === 'push') history.pushState(state, '', toUrl(l))
    else history.replaceState(state, '', toUrl(l))
  } catch {
    // Some browsers limit how often history can change; the UI still works without it.
  }
}

function read(state: unknown): boolean {
  const s = state as Saved | null
  if (!s || typeof s.fw !== 'number' || !Array.isArray(s.chain) || s.chain.length !== s.fw + 1)
    return false
  pos = s.fw
  chain = s.chain.map((x) => (valid(x) ? x : undefined))
  return true
}

function flush() {
  if (pending || !want || !started) return
  const target = chainFor(want, home)
  let c = 0
  while (c < target.length && c <= pos && same(chain[c], target[c])) c++
  if (c === 0) {
    // Nothing known in common (history from an older version): rewrite this entry.
    write('replace', want)
    want = undefined
    return
  }
  if (c - 1 < pos) {
    pending = true
    timer = setTimeout(recover, 1000)
    history.go(c - 1 - pos)
    return
  }
  for (let i = c; i < target.length; i++) write('push', target[i])
  want = undefined
}

/** A rewind that never reported back: take history as it is and carry on. */
function recover() {
  pending = false
  read(history.state)
  flush()
}

function onPop(e: PopStateEvent) {
  if (!read(e.state)) return // not one of ours, e.g. a #fragment link
  if (pending) {
    pending = false
    clearTimeout(timer)
    flush()
    return
  }
  const l = chain[pos]
  if (l) listener(l)
}

export function startHistory(opts: {
  home: string
  initial: Loc
  url: (l: Loc) => string
  onNavigate: (l: Loc) => void
}) {
  if (started) return
  started = true
  home = opts.home
  toUrl = opts.url
  listener = opts.onNavigate
  if (!read(history.state)) {
    pos = 0
    chain = []
    write('replace', { page: home, panels: [] })
  }
  addEventListener('popstate', onPop)
  want = opts.initial
  flush()
}

/** Make history match the location the app is showing. */
export function syncHistory(l: Loc) {
  want = l
  flush()
}
