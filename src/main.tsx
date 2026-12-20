import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import AlertTriangle from 'lucide-react/icons/alert-triangle'
import ArrowRight from 'lucide-react/icons/arrow-right'
import Bell from 'lucide-react/icons/bell'
import BookOpen from 'lucide-react/icons/book-open'
import CalendarDays from 'lucide-react/icons/calendar-days'
import Check from 'lucide-react/icons/check'
import ChevronDown from 'lucide-react/icons/chevron-down'
import Download from 'lucide-react/icons/download'
import LayoutDashboard from 'lucide-react/icons/layout-dashboard'
import Layers from 'lucide-react/icons/layers'
import NotebookPen from 'lucide-react/icons/notebook-pen'
import Plus from 'lucide-react/icons/plus'
import Grid2x2 from 'lucide-react/icons/grid-2-x-2'
import List from 'lucide-react/icons/list'
import X from 'lucide-react/icons/x'
import {
  add,
  backupDue,
  byDate,
  demo,
  diff,
  farmSchema,
  fieldSummary,
  fmt,
  nextSeason,
  num,
  overdue,
  parseBackup,
  safeFilename,
  schedule,
  todayNG,
  uid,
  undoChange,
  upcoming,
  type Entry,
  type Farm,
  type Field,
  type Task,
} from './model'
import {
  corruptCopies,
  downloadFile,
  loadFarms,
  loadPrefs,
  onExternalChange,
  pruneWeatherCache,
  readCorruptCopy,
  removeCorruptCopy,
  saveFarms,
  savePrefs,
  type Prefs,
} from './storage'
import { Modal, Calculator, EntryForm, TaskForm, FarmForm, FieldForm } from './forms'
import { Calendar, Guidance, FieldCard, Records, Tasks, Guides } from './views'
import { ForecastPanel, WeatherCard, useWeather, weatherUrl } from './weather'
import { startHistory, syncHistory, type Loc } from './shell-history'
import {
  BackupReminder,
  Checklist,
  DemoBanner,
  HarvestOutlook,
  FarmMenu,
  FieldFoot,
  FieldHead,
  Glance,
  plural,
} from './shell-parts'
import './style.css'

const nav = {
  Overview: LayoutDashboard,
  'My fields': Layers,
  Calendar: CalendarDays,
  Records: NotebookPen,
  Guides: BookOpen,
}
type Page = keyof typeof nav
// Page names in the address, e.g. /?page=calendar (also used by the manifest shortcuts).
const pageParams: Record<string, Page> = {
  overview: 'Overview',
  fields: 'My fields',
  calendar: 'Calendar',
  records: 'Records',
  guides: 'Guides',
}
const paramOf = Object.fromEntries(Object.entries(pageParams).map(([k, v]) => [v, k])) as Record<
  Page,
  string
>
const panelNames = [
  'farm',
  'newFarm',
  'settings',
  'field',
  'editField',
  'newField',
  'task',
  'entry',
  'calc',
  'alerts',
  'forecast',
  'confirm',
] as const
type Panel = (typeof panelNames)[number]
/** Panels about the field in the field panel. They close when that field no longer exists. */
const fieldPanels: Panel[] = ['field', 'editField', 'calc']
/** Dialogs that Forward may reopen. The others depend on state history does not keep. */
const reopenable: Panel[] = ['field', 'farm', 'alerts', 'forecast', 'settings', 'newFarm', 'newField']
const DEMO_NOTE_KEY = 'farmwise-demo-note-hidden'
type Toast = { id: number; message: string; undo?: () => void }

const darkQuery = '(prefers-color-scheme: dark)'
function resolveTheme(theme: Prefs['theme']) {
  if (theme !== 'system') return theme
  return window.matchMedia?.(darkQuery).matches ? 'dark' : 'light'
}
function applyTheme(theme: Prefs['theme']) {
  const t = resolveTheme(theme)
  document.documentElement.dataset.theme = t
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', t === 'dark' ? '#17211b' : '#136742')
}

function urlFor(l: Loc) {
  const q = new URLSearchParams()
  if (l.page !== 'Overview') q.set('page', paramOf[l.page as Page] || 'overview')
  if (l.field) q.set('field', l.field)
  const s = q.toString()
  return location.pathname + (s ? '?' + s : '')
}
/** Where the app opens: ?page=, ?field= and the manifest shortcuts' ?action=. */
function readUrl(farm: Farm) {
  const q = new URLSearchParams(location.search)
  const wanted = q.get('page') || ''
  const page: Page = Object.hasOwn(pageParams, wanted) ? pageParams[wanted] : 'Overview'
  const id = q.get('field') || ''
  return {
    page,
    field: farm.fields.some((f) => f.id === id) ? id : undefined,
    action: q.get('action') || '',
  }
}
const canShareFiles = (() => {
  try {
    return (
      typeof navigator.canShare === 'function' &&
      navigator.canShare({
        files: [new File(['{}'], 'farm.json', { type: 'application/json' })],
      })
    )
  } catch {
    return false
  }
})()
/** Ask the browser not to clear this site's data when the device runs short of space. */
function keepStorage() {
  navigator.storage
    ?.persisted?.()
    .then((done) => done || navigator.storage.persist())
    .catch(() => {})
}
function focusHeading() {
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true }),
  )
}

function App() {
  const [initial] = useState(loadFarms)
  const [start] = useState(() => readUrl(initial.farms[0]))
  const [farms, setFarms] = useState(initial.farms)
  const farm = farms[0]
  // Latest farms, readable synchronously by handlers that run before React re-renders.
  const farmsRef = useRef(initial.farms)
  // Skip the next write: nothing to save on mount if storage could not be read, and changes
  // that came from another tab are already in storage.
  const skipSave = useRef(initial.failure)
  const [storage, setStorage] = useState<'' | 'read' | 'write'>(initial.failure ? 'read' : '')
  const [recovered, setRecovered] = useState(initial.recovered)
  // Unreadable saved data that could not be copied. Saving would destroy it, so nothing is
  // written until the user has downloaded it.
  const [unsaved, setUnsaved] = useState(initial.unsaved)
  // Another tab saved data this version cannot read (likely a newer version): stop saving.
  const [foreign, setForeign] = useState(false)
  const [copies, setCopies] = useState(corruptCopies)
  const [updated, setUpdated] = useState(false)
  const [prefs, setPrefs] = useState(loadPrefs)
  const [today, setToday] = useState(todayNG())
  const [page, setPage] = useState<Page>(start.page)
  // Open dialogs, innermost last. Closing one returns to the one below it.
  const [stack, setStack] = useState<Panel[]>(start.field ? ['field'] : [])
  // The field shown in the field panel (and its edit and calculator panels).
  const [fieldId, chooseField] = useState(start.field)
  // The field preselected in the task and activity forms.
  const [formField, setFormField] = useState<string>()
  const [taskId, editTask] = useState<string>()
  const [entryId, editEntry] = useState<string>()
  const [harvest, setHarvest] = useState(false)
  const [day, setDay] = useState(today)
  const [search, find] = useState('')
  const [closed, archive] = useState(false)
  const [toast, setToast] = useState<Toast>()
  const [holdToast, setHoldToast] = useState(false)
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState({
    message: '',
    label: 'Confirm',
    destructive: false,
    action: () => {},
  })
  // Field preselected in Records when opened from a field's summary.
  const [recordsFor, setRecordsFor] = useState<string>()
  // Guide section to open, when Guides is opened from a field's advice.
  const [guideTopic, setGuideTopic] = useState<string>()
  const w = useWeather(farm.location, today, farm.demo)
  const list = prefs.view === 'list'
  // The sample-farm note can be hidden for this browser session.
  const [demoNoteHidden, hideDemoNote] = useState(() => {
    try {
      return sessionStorage.getItem(DEMO_NOTE_KEY) === '1'
    } catch {
      return false
    }
  })

  // Derive the selected records from the latest farm so open panels never show stale data.
  const field = farm.fields.find((x) => x.id === fieldId)
  const task = farm.tasks.find((x) => x.id === taskId)
  const entry = farm.entries.find((x) => x.id === entryId)

  // Panels about a field that no longer exists (deleted here, undone or deleted in another tab)
  // close, together with anything opened from them.
  const cut = field ? -1 : stack.findIndex((p) => fieldPanels.includes(p))
  const panels = cut < 0 ? stack : stack.slice(0, cut)
  const current: Panel | undefined = panels[panels.length - 1]
  const loc: Loc =
    panels.includes('field') && fieldId ? { page, panels, field: fieldId } : { page, panels }
  const pageRef = useRef(page)
  pageRef.current = page

  function setAll(next: Farm[]) {
    farmsRef.current = next
    setFarms(next)
  }

  useEffect(() => {
    startHistory({
      home: 'Overview',
      initial: loc,
      url: urlFor,
      onNavigate: (l) => {
        // Back or Forward in the browser.
        const p = (Object.hasOwn(nav, l.page) ? l.page : 'Overview') as Page
        if (p !== pageRef.current) {
          resetPage(p)
          focusHeading()
        }
        const wanted = l.panels.filter((x): x is Panel => (panelNames as readonly string[]).includes(x))
        setStack((cur) => {
          let i = 0
          while (i < wanted.length && i < cur.length && wanted[i] === cur[i]) i++
          const out = wanted.slice(0, i)
          for (const x of wanted.slice(i)) {
            if (!reopenable.includes(x)) break
            out.push(x)
          }
          return out
        })
        if (l.field) chooseField(l.field)
        setError('')
      },
    })
    pruneWeatherCache(
      farmsRef.current
        .flatMap((f) => [f.location, ...f.fields.map((x) => x.location)])
        .map(weatherUrl),
    )
    // Manifest shortcuts: /?action=log|task|field
    if (start.action === 'log') openEntry()
    else if (start.action === 'task') openTask()
    else if (start.action === 'field') open('newField')
  }, [])
  useEffect(() => {
    syncHistory(loc)
  }, [page, panels.join('/'), loc.field])
  useEffect(() => {
    if (panels.length !== stack.length) setStack(panels)
  }, [panels.length, stack.length])

  useEffect(() => {
    const i = setInterval(() => setToday(todayNG()), 30000)
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    if (unsaved !== undefined || foreign) return
    if (skipSave.current) {
      skipSave.current = false
      return
    }
    setStorage(saveFarms(farms) ? '' : 'write')
  }, [farms, unsaved, foreign])
  useEffect(() => {
    // A new version has taken over the offline cache; this page still runs the old code.
    const sw = navigator.serviceWorker
    if (!sw?.controller) return
    const ready = () => setUpdated(true)
    sw.addEventListener('controllerchange', ready)
    return () => sw.removeEventListener('controllerchange', ready)
  }, [])
  useEffect(
    () =>
      onExternalChange(
        (next) => {
          if (!next.length) return
          // Keep this tab on the farm it is showing if it still exists.
          const mine = next.find((f) => f.id === farmsRef.current[0]?.id)
          skipSave.current = true
          setAll(mine ? [mine, ...next.filter((f) => f !== mine)] : next)
          tell('Updated from another tab')
        },
        () => setForeign(true),
      ),
    [],
  )
  useEffect(() => {
    applyTheme(prefs.theme)
    if (prefs.theme !== 'system' || !window.matchMedia) return
    const mq = window.matchMedia(darkQuery)
    const update = () => applyTheme('system')
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [prefs.theme])
  useEffect(() => {
    if (!toast || holdToast) return
    const i = setTimeout(() => setToast(undefined), toast.undo ? 6000 : 3500)
    return () => clearTimeout(i)
  }, [toast, holdToast])
  // The toast moves in or out of a dialog when one opens or closes, without a pointer leaving
  // it or focus leaving it. Let it time out again.
  useEffect(() => setHoldToast(false), [current])
  useEffect(() => {
    document.title = (page === 'Overview' ? 'Farm overview' : page) + ' · Farmwise'
  }, [page])

  function tell(message: string, undo?: () => void) {
    setHoldToast(false)
    setToast({ id: Date.now() + Math.random(), message, undo })
  }
  /**
   * Save preferences. Backup dates are merged with the stored ones, so a tab with an old copy
   * cannot wipe out a backup recorded in another tab.
   */
  function storePrefs(next: Prefs) {
    const merged = { ...next, backups: { ...loadPrefs().backups, ...next.backups } }
    savePrefs(merged)
    return merged
  }
  function setPref(p: Partial<Prefs>) {
    setPrefs((prev) => storePrefs({ ...prev, ...p }))
  }
  /** Open a dialog on top of the current one. */
  function open(p: Panel) {
    setError('')
    setStack((s) => (s[s.length - 1] === p ? s : [...s, p]))
  }
  /** Close the top dialog and return to the one below, if any. */
  function back() {
    setError('')
    setStack((s) => s.slice(0, -1))
  }
  function resetPage(p: Page) {
    setPage(p)
    setRecordsFor(undefined)
    setGuideTopic(undefined)
    find('')
    archive(false)
    window.scrollTo(0, 0)
  }
  function navigate(p: Page, extra: { records?: string; topic?: string } = {}) {
    resetPage(p)
    setRecordsFor(extra.records)
    setGuideTopic(extra.topic)
    setError('')
    setStack([])
    focusHeading()
  }
  function switchFarm(f: Farm) {
    setAll([f, ...farmsRef.current.filter((x) => x.id !== f.id)])
    navigate('Overview')
  }
  function createFarm(f: Farm) {
    switchFarm(f)
    keepStorage()
    tell('Farm created')
  }
  /** Reverse one change to a farm, keeping everything done since. */
  function revert(before: Farm, after: Farm) {
    const cur = farmsRef.current
    const now = cur.find((f) => f.id === before.id)
    const result = now && farmSchema.safeParse(undoChange(before, after, now))
    if (!result?.success) return tell('This change can no longer be undone')
    setAll(cur.map((f) => (f === now ? result.data : f)))
    tell('Restored')
  }
  /**
   * Apply a change to the current farm using the latest state, then close the top dialog
   * (returning to the one below) unless `keepOpen`. Returns false (and shows an error in the
   * open panel) when the result does not validate; nothing is saved then.
   */
  function commit(
    change: (f: Farm) => Farm,
    message?: string,
    { undo = false, keepOpen = false } = {},
  ): boolean {
    const cur = farmsRef.current,
      before = cur[0]
    const result = farmSchema.safeParse(change(before))
    if (!result.success) {
      setError('Check all fields and try again.')
      return false
    }
    const after = result.data
    setAll([after, ...cur.slice(1)])
    if (message) tell(message, undo ? () => revert(before, after) : undefined)
    if (!keepOpen) back()
    return true
  }
  function ask(message: string, action: () => void, label = 'Confirm', destructive = false) {
    setConfirmation({ message, label, destructive, action })
    open('confirm')
  }
  function deleteFarm(id: string) {
    const before = farmsRef.current
    const target = before.find((f) => f.id === id)
    if (!target) return
    const rest = before.filter((f) => f.id !== id)
    const wasCurrent = before[0].id === id
    const sample = rest.length ? undefined : demo(todayNG())
    setAll(sample ? [sample] : rest)
    tell(target.name + ' deleted', () => {
      // Drop the stand-in sample farm unless it has been used since.
      const now = farmsRef.current.filter((f) => f !== sample && f.id !== id)
      now.splice(Math.min(before.indexOf(target), now.length), 0, target)
      setAll(now)
      tell('Restored')
    })
    if (wasCurrent || !rest.length) navigate('Overview')
    else back()
  }
  function askDeleteFarm(f: Farm) {
    ask(
      'Delete ' +
        f.name +
        ' and all its fields, tasks and records from this browser?' +
        (farmsRef.current.length === 1
          ? ' A new sample farm will be created so you can start again.'
          : ''),
      () => deleteFarm(f.id),
      'Delete farm',
      true,
    )
  }
  async function restore(file: File) {
    const fail = (detail?: string) =>
      setError('Select a valid Farmwise JSON backup up to 5 MB.' + (detail ? ' ' + detail : ''))
    if (file.size > 5000000) return fail('This file is larger than 5 MB.')
    let data: unknown
    try {
      data = JSON.parse(await file.text())
    } catch {
      return fail('This file is not JSON.')
    }
    const r = parseBackup(data)
    if (!r.ok) return fail(r.message)
    // A list of farms (the unreadable-data download) usually holds farms that are still here:
    // only bring back the missing ones. A single-farm backup always becomes a copy.
    const have = new Set(farmsRef.current.map((f) => f.id))
    const wanted = Array.isArray(data) ? r.farms.filter((f) => !have.has(f.id)) : r.farms
    const present = r.farms.length - wanted.length
    const notes = [
      present ? present + ' already in this browser' : '',
      r.skipped ? r.skipped + ' could not be read' : '',
    ].filter(Boolean)
    if (!wanted.length)
      return setError(
        (r.farms.length === 1
          ? 'The farm in this file is already in this browser.'
          : 'All ' + r.farms.length + ' farms in this file are already in this browser.') +
          ' Nothing was imported.',
      )
    // Imports are separate copies: new ids, and never sample data (which would hide real weather).
    const added = wanted.map((f) => ({
      ...f,
      id: uid(),
      name: f.name.slice(0, 65) + ' (copy)',
      demo: false,
    }))
    setAll([...added, ...farmsRef.current])
    navigate('Overview')
    keepStorage()
    tell(
      (added.length === 1 ? 'Farm imported' : plural(added.length, 'farm') + ' imported') +
        (notes.length ? ' · ' + notes.join(', ') : ''),
    )
  }
  function backupFile(f: Farm) {
    return {
      name: safeFilename(f.name) + '-' + todayNG() + '.json',
      text: JSON.stringify(f, null, 2),
    }
  }
  function markBackup(id: string) {
    setPrefs((prev) => storePrefs({ ...prev, backups: { ...prev.backups, [id]: todayNG() } }))
  }
  function exportFarm(f: Farm) {
    const b = backupFile(f)
    downloadFile(b.name, b.text, 'application/json')
    markBackup(f.id)
    tell('Backup downloaded')
  }
  async function shareFarm(f: Farm) {
    const b = backupFile(f)
    try {
      await navigator.share({
        files: [new File([b.text], b.name, { type: 'application/json' })],
        title: f.name + ' backup',
      })
      markBackup(f.id)
      tell('Backup shared')
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
      exportFarm(f) // sharing is unavailable after all: download instead
    }
  }
  const active = farm.fields.filter((f) => !f.closed)
  function openTask(t?: Task, date = today, f?: Field) {
    if (!t && !active.length) {
      open('newField')
      return
    }
    setFormField(f?.id)
    setDay(date)
    editTask(t?.id)
    open('task')
  }
  function openEntry(e?: { id: string }, f?: Field, h = false) {
    if (!farm.fields.length) {
      open('newField')
      return
    }
    setFormField(f?.id)
    setHarvest(h)
    editEntry(e?.id)
    open('entry')
  }
  function openField(f: Field) {
    chooseField(f.id)
    open('field')
  }
  function saveTask(t: Task | Task[]) {
    const items = Array.isArray(t) ? t : [t]
    const ids = new Set(items.map((x) => x.id))
    return commit(
      (f) => ({ ...f, tasks: [...items, ...f.tasks.filter((a) => !ids.has(a.id))] }),
      items.length > 1 ? plural(items.length, 'task') + ' saved' : 'Task saved',
    )
  }
  function deleteTask(id: string) {
    commit((f) => ({ ...f, tasks: f.tasks.filter((x) => x.id !== id) }), 'Task deleted', {
      undo: true,
    })
  }
  const putEntry = (e: Entry) => (f: Farm) => ({
    ...f,
    entries: [e, ...f.entries.filter((x) => x.id !== e.id)],
  })
  // `days` is relative to the task's own date; Tasks (views.tsx) already moves overdue tasks
  // from today when it is given `today`.
  function snooze(t: Task, days: number) {
    const date = add(t.date, days)
    commit(
      (f) => ({ ...f, tasks: f.tasks.map((a) => (a.id === t.id ? { ...a, date } : a)) }),
      'Moved to ' + fmt(date, { weekday: 'short', day: 'numeric', month: 'short' }),
      { undo: true, keepOpen: true },
    )
  }
  /** Plan the next crop cycle on a harvested field, then open it for checking the dates. */
  function startNextSeason(f: Field) {
    const next = nextSeason(f, add(today, 14))
    const ok = commit(
      (x) => ({ ...x, fields: [...x.fields, next], tasks: [...x.tasks, ...schedule(next)] }),
      'Next season planned. Check the planting date.',
      { undo: true, keepOpen: true },
    )
    if (!ok) return
    chooseField(next.id)
    setStack((s) => [...s, 'editField'])
  }
  const props = {
    farm,
    edit: (t: Task) => openTask(t),
    toggle: (t: Task) =>
      commit(
        (f) => ({ ...f, tasks: f.tasks.map((a) => (a.id === t.id ? { ...a, done: !a.done } : a)) }),
        t.done ? 'Marked not done' : 'Marked done',
        { undo: true, keepOpen: true },
      ),
    snooze,
  }
  const due = farm.tasks
    .filter((t) => t.date === today)
    .sort((a, b) => Number(a.done) - Number(b.done))
  const openToday = due.filter((t) => !t.done)
  const late = overdue(farm, today)
  const soon = upcoming(farm, today, 7)
  const alertCount = late.length + openToday.length
  const home = page === 'Overview'
  const harvested = farm.fields.filter((f) => f.closed)
  const shown = home
    ? active.slice(0, 3)
    : farm.fields.filter(
        (f) =>
          f.closed === closed &&
          (f.name + ' ' + f.crop + ' ' + f.location.label)
            .toLowerCase()
            .includes(search.toLowerCase()),
      )
  const lastBackup: string | undefined = prefs.backups?.[farm.id]
  // A new farm shows its first steps instead of empty task and field lists.
  const starting = !farm.demo && (!farm.fields.length || !farm.entries.length)
  const sampleFarm = farms.find((f) => f.demo && f.id !== farm.id)
  const remind = !starting && backupDue(lastBackup, farm, today)
  const titles: Record<Panel, string> = {
    farm: 'Your farms',
    settings: 'Farm settings',
    newFarm: 'Create a farm',
    field: field?.name || 'Field',
    editField: 'Edit field',
    newField: 'Add field',
    task: task ? 'Edit task' : 'Add task',
    entry: entry ? 'Edit activity' : 'Log activity',
    alerts: 'Due and overdue',
    forecast: '7-day forecast',
    calc: 'Farm calculators',
    confirm: 'Please confirm',
  }
  const fieldName = (id: string) => farm.fields.find((f) => f.id === id)?.name || 'Field'
  const addField = (
    <button className={home ? 'secondary' : 'primary'} onClick={() => open('newField')}>
      <Plus size={19} />
      Add field
    </button>
  )
  const log = (
    <button className="primary" onClick={() => openEntry()}>
      <NotebookPen size={17} />
      Log activity
    </button>
  )
  const addTask = (
    <button className="primary" onClick={() => openTask()}>
      <Plus size={18} />
      Add task
    </button>
  )
  const checklist = (
    <Checklist
      farm={farm}
      backedUp={!!lastBackup}
      sample={sampleFarm?.name}
      addField={() => open('newField')}
      logRecord={() => openEntry()}
      backup={() => exportFarm(farm)}
      removeSample={() => sampleFarm && askDeleteFarm(sampleFarm)}
    />
  )
  const summary = field && fieldSummary(farm, field)
  const fieldActions = field && {
    logActivity: () => openEntry(undefined, field),
    logHarvest: () => openEntry(undefined, field, true),
    addTask: () => openTask(undefined, today, field),
    calculators: () => open('calc'),
    edit: () => open('editField'),
    viewRecords: () => navigate('Records', { records: field.id }),
    nextSeason: () => startNextSeason(field),
    harvested: () => {
      const id = field.id
      ask(
        'Mark this season harvested and remove its open tasks? Activity records will be kept.',
        () =>
          commit(
            (f) => ({
              ...f,
              fields: f.fields.map((x) => (x.id === id ? { ...x, closed: true } : x)),
              tasks: f.tasks.filter((t) => t.field !== id || t.done),
            }),
            'Season marked harvested',
            { undo: true },
          ),
        'Mark harvested',
      )
    },
    reopen: () => {
      const id = field.id
      ask(
        'Reopen this field? Removed tasks will stay deleted.',
        () =>
          commit(
            (f) => ({
              ...f,
              fields: f.fields.map((x) => (x.id === id ? { ...x, closed: false } : x)),
            }),
            'Field reopened',
            { undo: true },
          ),
        'Reopen field',
      )
    },
    remove: () => {
      const id = field.id
      ask(
        'Permanently delete ' + field.name + ', all its tasks and its financial and harvest records?',
        () =>
          commit(
            (f) => ({
              ...f,
              fields: f.fields.filter((x) => x.id !== id),
              tasks: f.tasks.filter((x) => x.field !== id),
              entries: f.entries.filter((x) => x.field !== id),
            }),
            'Field deleted',
            { undo: true },
          ),
        'Delete field',
        true,
      )
    },
  }
  // An open dialog makes the rest of the page inert, so the toast has to live inside it.
  const toasts: ReactNode = (
    <div className="toasts" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          className="toast"
          // Touch has no "leave", so only a mouse pointer holds the toast open.
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHoldToast(true)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHoldToast(false)}
          onFocus={() => setHoldToast(true)}
          onBlur={() => setHoldToast(false)}
        >
          <Check size={18} aria-hidden="true" />
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              className="undo"
              onClick={() => {
                const undo = toast.undo!
                setToast(undefined)
                undo()
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  )
  const lateShown = late.slice(0, due.length ? 2 : 3)
  const listed = closed ? harvested : active
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to main content
      </a>
      <header>
        <div className="wrap top">
          <button className="brand" onClick={() => navigate('Overview')}>
            <img src="/leaf.svg" alt="" />
            Farmwise
          </button>
          <nav aria-label="Main">
            {(Object.keys(nav) as Page[]).map((p) => {
              const Icon = nav[p]
              return (
                <button
                  key={p}
                  aria-current={page === p ? 'page' : undefined}
                  onClick={() => navigate(p)}
                >
                  <Icon size={18} />
                  {p}
                </button>
              )
            })}
          </nav>
          <div className="account">
            <button
              aria-label={
                alertCount
                  ? 'Notifications: ' + plural(alertCount, 'task') + ' due or overdue'
                  : 'Notifications: nothing due'
              }
              className="icon bell"
              onClick={() => open('alerts')}
            >
              <Bell size={21} />
              {alertCount > 0 && (
                <span className={'count' + (late.length ? ' late' : '')} aria-hidden="true">
                  {alertCount > 9 ? '9+' : alertCount}
                </span>
              )}
            </button>
            <button
              onClick={() => open('farm')}
              className="profile"
              aria-label={'Farm menu: ' + farm.name}
            >
              <span className="avatar" aria-hidden="true">
                {farm.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((x) => Array.from(x)[0] || '') // whole characters, not UTF-16 halves
                  .join('')
                  .toUpperCase()}
              </span>
              <b>{farm.name}</b>
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap" id="main" tabIndex={-1}>
        {storage && (
          <div className="warning notice" role="alert">
            <p>
              {storage === 'read'
                ? 'Browser storage can’t be read, so saved farms may not have loaded and changes may not be kept. Export your farm before leaving.'
                : 'Your last change couldn’t be saved: browser storage is full or blocked. Export your farm to keep your changes.'}
            </p>
            <button className="secondary" onClick={() => exportFarm(farm)}>
              <Download size={16} />
              Export backup
            </button>
          </div>
        )}
        {foreign && (
          <div className="warning notice" role="alert">
            <p>
              Another tab saved farm data that this version of Farmwise cannot read, probably from a
              newer version. Changes in this tab are not being saved. Reload to continue.
            </p>
            <button className="secondary" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        )}
        {updated && (
          <div className="tip notice" role="status">
            <p>A new version of Farmwise is ready. Your saved records are kept.</p>
            <button className="secondary" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        )}
        {unsaved !== undefined && (
          <div className="warning notice" role="alert">
            <p>
              Some saved farm data could not be read, and there is no room to keep a copy of it.
              Changes are not being saved, so the original is safe. Download it to continue.
            </p>
            <button
              className="secondary"
              onClick={() => {
                downloadFile('farmwise-unreadable-' + todayNG() + '.json', unsaved, 'application/json')
                setUnsaved(undefined)
                setRecovered(0)
              }}
            >
              <Download size={16} />
              Download
            </button>
          </div>
        )}
        {recovered > 0 && unsaved === undefined && (
          <div className="warning notice" role="alert">
            <p>
              {plural(recovered, 'farm')} could not be read and{' '}
              {recovered === 1 ? 'was' : 'were'} set aside. The unreadable data was kept as a
              backup copy. You can download it from the farm menu.
            </p>
            <button className="icon" aria-label="Dismiss" onClick={() => setRecovered(0)}>
              <X size={18} />
            </button>
          </div>
        )}
        <div className="heading between">
          <div>
            <h1 tabIndex={-1}>{home ? 'Farm overview' : page}</h1>
            <div className="sub">
              {home
                ? fmt(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                : page === 'My fields'
                  ? plural(listed.length, closed ? 'harvested field' : 'active field') +
                    ' · ' +
                    num(listed.reduce((s, f) => s + f.area, 0)) +
                    ' ha'
                  : page === 'Calendar'
                    ? 'Manage your crop schedule and field tasks'
                    : page === 'Records'
                      ? 'Track your farm’s costs, sales and yield'
                      : 'Crop advice and planning assumptions'}
            </div>
          </div>
          <div className={'actions' + (home && farm.fields.length ? ' many' : '')}>
            {home
              ? farm.fields.length > 0 && (
                  <>
                    {log}
                    {addField}
                  </>
                )
              : page === 'My fields'
                ? addField
                : page === 'Calendar'
                  ? active.length
                    ? addTask
                    : addField
                  : page === 'Records'
                    ? farm.fields.length
                      ? log
                      : addField
                    : null}
          </div>
        </div>
        {home && (
          <>
            {farm.demo && !demoNoteHidden && (
              <DemoBanner
                setup={() => open('newFarm')}
                hide={() => {
                  hideDemoNote(true)
                  try {
                    sessionStorage.setItem(DEMO_NOTE_KEY, '1')
                  } catch {}
                }}
              />
            )}
            {remind && <BackupReminder last={lastBackup} backup={() => exportFarm(farm)} />}
            <div className="split overview">
              <WeatherCard
                weather={w}
                p={farm.location}
                location={() => open('settings')}
                forecast={() => open('forecast')}
              />
              {!farm.fields.length ? (
                checklist
              ) : (
                <section className={'card today' + (late.length ? ' attention' : '')}>
                  <div className="between">
                    <h2>
                      {late.length ? 'Needs attention' : 'Today’s tasks'}{' '}
                      <span className={'badge' + (late.length ? ' alert' : '')}>{alertCount}</span>
                    </h2>
                    <button className="link" onClick={() => navigate('Calendar')}>
                      View all <ArrowRight size={16} />
                    </button>
                  </div>
                  {late.length > 0 && (
                    <div className="late">
                      <button className="groupHead" onClick={() => open('alerts')}>
                        <AlertTriangle size={15} />
                        {plural(late.length, 'overdue task')}
                        {late.length > lateShown.length && (
                          <span>
                            · See all <ArrowRight size={14} />
                          </span>
                        )}
                      </button>
                      <Tasks {...props} today={today} dates items={lateShown} />
                    </div>
                  )}
                  {late.length > 0 && due.length > 0 && <div className="groupHead">Due today</div>}
                  {(due.length > 0 || !late.length) && (
                    <Tasks
                      {...props}
                      today={today}
                      items={due.slice(0, late.length ? 2 : 3)}
                      empty="No tasks scheduled for today."
                    />
                  )}
                  {!due.length && !late.length && (
                    <button
                      className="link addFirst"
                      onClick={() => (active.length ? openTask() : open('newField'))}
                    >
                      <Plus size={16} />
                      {active.length ? 'Add task' : 'Plan a new field'}
                    </button>
                  )}
                </section>
              )}
            </div>
            {starting && farm.fields.length > 0 && checklist}
            {/* After weather and tasks, so those stay in the first screen on a phone. */}
            {farm.fields.length > 0 && <Glance farm={farm} today={today} />}
            <div className="lower">
              {soon.length > 0 && (
                <section className="card upcoming" aria-labelledby="upcomingHead">
                  <div className="between">
                    <h2 id="upcomingHead">
                      Upcoming this week <span className="badge">{soon.length}</span>
                    </h2>
                    {soon.length > 4 && (
                      <button className="link" onClick={() => navigate('Calendar')}>
                        View all <ArrowRight size={16} />
                      </button>
                    )}
                  </div>
                  <ul>
                    {soon.slice(0, 4).map((t) => {
                      const days = diff(t.date, today)
                      return (
                        <li key={t.id}>
                          <button onClick={() => openTask(t)}>
                            <span className="when">
                              <b>{days === 1 ? 'Tmrw' : fmt(t.date, { weekday: 'short' })}</b>
                              {fmt(t.date)}
                            </span>
                            <span className="what">
                              <strong>{t.title}</strong>
                              <small>
                                {fieldName(t.field)} · {t.kind}
                              </small>
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
              {farm.fields.length > 0 && (
                <HarvestOutlook farm={farm} today={today} open={openField} />
              )}
            </div>
          </>
        )}
        {((home && farm.fields.length > 0) || page === 'My fields') && (
          <>
            <div className="between sectionHead">
              {home ? (
                <h2>
                  My fields <span className="badge">{active.length}</span>
                </h2>
              ) : (
                <div className="tools">
                  <input
                    aria-label="Find field"
                    type="search"
                    placeholder="Search fields"
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                  <select
                    aria-label="Field status"
                    value={closed ? 'Harvested' : 'Active'}
                    onChange={(e) => archive(e.target.value === 'Harvested')}
                  >
                    <option>Active</option>
                    <option>Harvested</option>
                  </select>
                </div>
              )}
              <div className="tools">
                {home && active.length > 3 && (
                  <button className="link" onClick={() => navigate('My fields')}>
                    View all <ArrowRight size={16} />
                  </button>
                )}
                <div className="switch" role="group" aria-label="Field layout">
                  <button
                    aria-label="Grid view"
                    aria-pressed={!list}
                    onClick={() => setPref({ view: 'grid' })}
                  >
                    <Grid2x2 size={17} />
                  </button>
                  <button
                    aria-label="List view"
                    aria-pressed={list}
                    onClick={() => setPref({ view: 'list' })}
                  >
                    <List size={19} />
                  </button>
                </div>
              </div>
            </div>
            {!home && <h2 className="fw-sr">{closed ? 'Harvested fields' : 'Active fields'}</h2>}
            <section className={list ? 'fields rows' : 'fields'}>
              {shown.map((f) => (
                <FieldCard key={f.id} field={f} farm={farm} today={today} open={() => openField(f)} />
              ))}
            </section>
            {!shown.length && (
              <div className="card empty">
                {!active.length && !closed
                  ? 'Add a field to create a crop plan.'
                  : closed && !harvested.length
                    ? 'No harvested fields yet. Mark a season harvested from its field page.'
                    : 'No matching fields.'}
              </div>
            )}
          </>
        )}
        {page === 'Calendar' && (
          <Calendar {...props} today={today} create={(d) => openTask(undefined, d)} />
        )}
        {page === 'Records' && (
          <Records
            key={recordsFor || 'all'}
            farm={farm}
            field={recordsFor}
            edit={(e) => openEntry(e)}
            create={() => openEntry()}
          />
        )}
        {page === 'Guides' && (
          <Guides key={guideTopic || 'all'} farm={farm} today={today} topic={guideTopic} />
        )}
        <footer>
          {farm.demo ? (
            <button className="link" onClick={() => open('newFarm')}>
              Using sample data · Create your farm <ArrowRight size={15} />
            </button>
          ) : (
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Weather by Open-Meteo ↗
            </a>
          )}
          <button onClick={() => open('farm')}>Farm settings & backups</button>
        </footer>
      </main>
      {current && (
        <Modal key={current} title={titles[current]} close={back}>
          {error && (
            <p className="warning" role="alert">
              {error}
            </p>
          )}
          {current === 'farm' && (
            <FarmMenu
              farms={farms}
              farm={farm}
              theme={prefs.theme}
              setTheme={(theme) => setPref({ theme })}
              lastBackup={lastBackup}
              canShare={canShareFiles}
              copies={copies}
              switchFarm={switchFarm}
              askDelete={askDeleteFarm}
              create={() => open('newFarm')}
              settings={() => open('settings')}
              exportFarm={() => exportFarm(farm)}
              shareFarm={() => shareFarm(farm)}
              importFile={restore}
              downloadCopy={(key) => {
                const text = readCorruptCopy(key)
                if (text) downloadFile(key + '.json', text, 'application/json')
              }}
              deleteCopy={(key) =>
                ask(
                  'Delete this copy of unreadable data? Download it first if you may want it repaired. This cannot be undone.',
                  () => {
                    removeCorruptCopy(key)
                    setCopies(corruptCopies())
                    back()
                  },
                  'Delete copy',
                  true,
                )
              }
            />
          )}
          {current === 'newFarm' && <FarmForm save={createFarm} />}
          {current === 'settings' && (
            <>
              {farm.demo && (
                <p className="tip">
                  This farm has sample fields. Saving activates local weather and keeps the sample
                  fields.{' '}
                  <button className="link" onClick={() => open('newFarm')}>
                    Start with an empty farm
                  </button>
                </p>
              )}
              <FarmForm
                farm={farm}
                save={(f) => {
                  const wasDemo = farm.demo
                  if (commit(() => f, 'Settings saved') && wasDemo) keepStorage()
                }}
              />
            </>
          )}
          {current === 'forecast' && <ForecastPanel w={w} p={farm.location} />}
          {current === 'alerts' && (
            <>
              {late.length > 0 && (
                <div className="late">
                  <h3 className="groupHead">
                    <AlertTriangle size={15} />
                    Overdue · {late.length}
                  </h3>
                  <Tasks {...props} today={today} dates items={late} />
                </div>
              )}
              <h3 className="groupHead">Due today · {openToday.length}</h3>
              <Tasks
                {...props}
                today={today}
                items={openToday}
                empty={late.length ? 'Nothing else due today.' : 'You’re all caught up.'}
              />
              <button className="link" onClick={() => navigate('Calendar')}>
                Open calendar <ArrowRight size={16} />
              </button>
            </>
          )}
          {(current === 'newField' || current === 'editField') && (
            <FieldForm
              current={current === 'editField' ? field : undefined}
              today={today}
              farm={farm}
              save={(f) => {
                if (current === 'editField') return commit(() => f, 'Field saved')
                if (!commit(() => f, 'Field added', { keepOpen: true })) return false
                navigate('My fields')
                return true
              }}
            />
          )}
          {current === 'task' && (
            <TaskForm
              fields={task ? farm.fields : active}
              t={task}
              field={formField}
              date={day}
              save={saveTask}
              remove={() => task && deleteTask(task.id)}
            />
          )}
          {current === 'entry' && (
            <EntryForm
              fields={farm.fields}
              entry={entry}
              field={formField}
              today={today}
              harvest={harvest}
              save={(e) => commit(putEntry(e), 'Activity saved')}
              saveMore={(e) => commit(putEntry(e), 'Activity saved', { keepOpen: true })}
              remove={() =>
                entry &&
                commit(
                  (f) => ({ ...f, entries: f.entries.filter((x) => x.id !== entry.id) }),
                  'Activity deleted',
                  { undo: true },
                )
              }
            />
          )}
          {current === 'calc' && field && (
            <Calculator f={field} farm={farm} today={today} create={saveTask} />
          )}
          {current === 'field' && field && summary && fieldActions && (
            <div className="fieldPanel">
              <FieldHead field={field} today={today} summary={summary} actions={fieldActions} />
              {!field.closed && (
                <section className="fieldTasks" aria-labelledby="fieldTasksHead">
                  <h3 id="fieldTasksHead">Field tasks</h3>
                  <Tasks
                    {...props}
                    today={today}
                    dates
                    hideField
                    items={farm.tasks.filter((t) => t.field === field.id && !t.done).sort(byDate)}
                    empty="No open tasks for this field."
                  />
                </section>
              )}
              <Guidance
                f={field}
                today={today}
                sample={farm.demo && field.id.startsWith('sample')}
                openGuide={(topic) => navigate('Guides', { topic })}
              />
              <FieldFoot field={field} actions={fieldActions} />
            </div>
          )}
          {current === 'confirm' && (
            <div className="stack">
              <p>{confirmation.message}</p>
              <div className="two">
                <button className="secondary" onClick={back}>
                  Cancel
                </button>
                <button
                  className={'primary' + (confirmation.destructive ? ' destructive' : '')}
                  onClick={confirmation.action}
                >
                  {confirmation.label}
                </button>
              </div>
            </div>
          )}
          {toasts}
        </Modal>
      )}
      {!current && toasts}
    </>
  )
}
applyTheme(loadPrefs().theme)
createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline cache unavailable'))
