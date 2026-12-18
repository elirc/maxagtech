import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  LayoutDashboard,
  Layers,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  Settings2,
  Sun,
  Upload,
  Grid2x2,
  List,
  Calculator as Calc,
  Trash2,
  PenLine,
  X,
} from 'lucide-react'
import {
  add,
  byDate,
  demo,
  diff,
  farmSchema,
  fieldSummary,
  fmt,
  full,
  money,
  num,
  overdue,
  safeFilename,
  todayNG,
  uid,
  undoChange,
  upcoming,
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
import './style.css'

const nav = {
  Overview: LayoutDashboard,
  'My fields': Layers,
  Calendar: CalendarDays,
  Records: NotebookPen,
  Guides: BookOpen,
}
type Page = keyof typeof nav
// Short names used by manifest shortcuts, e.g. /?page=calendar
const pageParams: Record<string, Page> = {
  overview: 'Overview',
  fields: 'My fields',
  calendar: 'Calendar',
  records: 'Records',
  guides: 'Guides',
}
type Panel =
  | 'farm'
  | 'newFarm'
  | 'settings'
  | 'field'
  | 'editField'
  | 'newField'
  | 'task'
  | 'entry'
  | 'calc'
  | 'alerts'
  | 'forecast'
  | 'confirm'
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
    ?.setAttribute('content', t === 'dark' ? '#17211b' : '#136441')
}
const signed = (n: number) => (n < 0 ? '−' : '') + money(Math.abs(n))
const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')

function App() {
  const [initial] = useState(loadFarms)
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
  const [copies, setCopies] = useState(corruptCopies)
  const [updated, setUpdated] = useState(false)
  const [prefs, setPrefs] = useState(loadPrefs)
  const [today, setToday] = useState(todayNG())
  const [page, go] = useState<Page>('Overview'),
    [panel, show] = useState<Panel>()
  const [fieldId, chooseField] = useState<string>(),
    [taskId, editTask] = useState<string>(),
    [entryId, editEntry] = useState<string>()
  const [harvest, setHarvest] = useState(false)
  const [day, setDay] = useState(today)
  const [search, find] = useState(''),
    [closed, archive] = useState(false)
  const [toast, setToast] = useState<Toast>(),
    [holdToast, setHoldToast] = useState(false)
  const [error, setError] = useState('')
  const [confirmation, confirm] = useState({
    message: '',
    label: 'Confirm',
    destructive: false,
    action: () => {},
  })
  // Field preselected in Records when opened from a field's summary.
  const [recordsFor, setRecordsFor] = useState<string>()
  const w = useWeather(farm.location, today, farm.demo)
  const list = prefs.view === 'list'

  // Derive the selected records from the latest farm so open panels never show stale data.
  const field = farm.fields.find((x) => x.id === fieldId)
  const task = farm.tasks.find((x) => x.id === taskId)
  const entry = farm.entries.find((x) => x.id === entryId)

  function setAll(next: Farm[]) {
    farmsRef.current = next
    setFarms(next)
  }

  useEffect(() => {
    const i = setInterval(() => setToday(todayNG()), 30000)
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    if (unsaved !== undefined) return
    if (skipSave.current) {
      skipSave.current = false
      return
    }
    setStorage(saveFarms(farms) ? '' : 'write')
  }, [farms, unsaved])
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
      onExternalChange((next) => {
        if (!next.length) return
        // Keep this tab on the farm it is showing if it still exists.
        const mine = next.find((f) => f.id === farmsRef.current[0]?.id)
        skipSave.current = true
        setAll(mine ? [mine, ...next.filter((f) => f !== mine)] : next)
        tell('Updated from another tab')
      }),
    [],
  )
  useEffect(() => {
    pruneWeatherCache(
      farmsRef.current
        .flatMap((f) => [f.location, ...f.fields.map((x) => x.location)])
        .map(weatherUrl),
    )
    // Manifest shortcuts: /?page=calendar, /?action=log|task|field
    const q = new URLSearchParams(location.search)
    const wanted = q.get('page') || ''
    if (Object.hasOwn(pageParams, wanted)) go(pageParams[wanted])
    const action = q.get('action')
    if (action === 'log') openEntry()
    else if (action === 'task') openTask()
    else if (action === 'field') show('newField')
    if (location.search) history.replaceState(null, '', location.pathname)
  }, [])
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
  useEffect(() => {
    document.title = (page === 'Overview' ? 'Farm overview' : page) + ' · Farmwise'
  }, [page])

  function tell(message: string, undo?: () => void) {
    setHoldToast(false)
    setToast({ id: Date.now() + Math.random(), message, undo })
  }
  function setPref(p: Partial<Prefs>) {
    const next = { ...prefs, ...p }
    setPrefs(next)
    savePrefs(next)
  }
  const close = () => {
    show(undefined)
    setError('')
  }
  function navigate(p: Page) {
    go(p)
    close()
    setRecordsFor(undefined)
    find('')
    archive(false)
    window.scrollTo(0, 0)
  }
  function switchFarm(f: Farm) {
    setAll([f, ...farmsRef.current.filter((x) => x.id !== f.id)])
    navigate('Overview')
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
   * Apply a change to the current farm using the latest state. Returns false (and shows an
   * error in the open panel) when the result does not validate; nothing is saved then.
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
    if (!keepOpen) close()
    return true
  }
  function ask(message: string, action: () => void, label = 'Confirm', destructive = false) {
    confirm({ message, label, destructive, action })
    show('confirm')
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
    else show('farm')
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
    const r = farmSchema.safeParse(data)
    if (!r.success) {
      const issue = r.error.issues[0]
      return fail(
        issue
          ? 'Problem: ' + issue.message + (issue.path.length ? ' (' + issue.path.join('.') + ')' : '') + '.'
          : undefined,
      )
    }
    const f = r.data
    switchFarm({ ...f, name: f.name.slice(0, 65) + ' (copy)', id: uid() })
    tell('Farm imported')
  }
  function exportFarm(f: Farm) {
    downloadFile(
      safeFilename(f.name) + '-' + todayNG() + '.json',
      JSON.stringify(f, null, 2),
      'application/json',
    )
    tell('Backup downloaded')
  }
  const active = farm.fields.filter((f) => !f.closed)
  function openTask(t?: Task, date = today, f?: Field) {
    if (!t && !active.length) {
      show('newField')
      return
    }
    setError('')
    chooseField(f?.id)
    setDay(date)
    editTask(t?.id)
    show('task')
  }
  function openEntry(e?: { id: string }, f?: Field, h = false) {
    if (!farm.fields.length) {
      show('newField')
      return
    }
    setError('')
    chooseField(f?.id)
    setHarvest(h)
    editEntry(e?.id)
    show('entry')
  }
  function openField(f: Field) {
    setError('')
    chooseField(f.id)
    show('field')
  }
  function saveTask(t: Task) {
    return commit(
      (f) => ({ ...f, tasks: [t, ...f.tasks.filter((a) => a.id !== t.id)] }),
      'Task saved',
    )
  }
  function deleteTask(id: string) {
    commit((f) => ({ ...f, tasks: f.tasks.filter((x) => x.id !== id) }), 'Task deleted', {
      undo: true,
    })
  }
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
  const props = {
    farm,
    edit: (t: Task) => openTask(t),
    toggle: (t: Task) =>
      commit(
        (f) => ({ ...f, tasks: f.tasks.map((a) => (a.id === t.id ? { ...a, done: !a.done } : a)) }),
        undefined,
        { keepOpen: true },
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
  const shown = home
    ? active.slice(0, 3)
    : farm.fields.filter(
        (f) =>
          f.closed === closed &&
          (f.name + ' ' + f.crop + ' ' + f.location.label)
            .toLowerCase()
            .includes(search.toLowerCase()),
      )
  // A panel about a field that no longer exists (deleted here or in another tab) closes itself.
  const current =
    panel && ['field', 'editField', 'calc'].includes(panel) && !field ? undefined : panel
  useEffect(() => {
    if (panel && !current) show(undefined)
  }, [panel, current])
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
    calc: 'Fertilizer calculator',
    confirm: 'Please confirm',
  }
  const fieldName = (id: string) => farm.fields.find((f) => f.id === id)?.name || 'Field'
  const addField = (
    <button className="primary" onClick={() => show('newField')}>
      <Plus size={19} />
      Add field
    </button>
  )
  const log = (
    <button className={home ? 'secondary' : 'primary'} onClick={() => openEntry()}>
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
  const summary = field && fieldSummary(farm, field)
  // An open dialog makes the rest of the page inert, so the toast has to live inside it.
  const toasts: ReactNode = (
    <div className="toasts" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          className="toast"
          onMouseEnter={() => setHoldToast(true)}
          onMouseLeave={() => setHoldToast(false)}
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
  return (
    <>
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
              onClick={() => show('alerts')}
            >
              <Bell size={21} />
              {alertCount > 0 && (
                <span className={'count' + (late.length ? ' late' : '')} aria-hidden="true">
                  {alertCount > 9 ? '9+' : alertCount}
                </span>
              )}
            </button>
            <button onClick={() => show('farm')} className="profile" aria-label={'Farm menu: ' + farm.name}>
              <span className="avatar" aria-hidden="true">
                {farm.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((x) => x[0])
                  .join('')
                  .toUpperCase()}
              </span>
              <b>{farm.name}</b>
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {storage && (
          <p className="warning" role="alert">
            {storage === 'read'
              ? 'Browser storage can’t be read, so saved farms may not have loaded and changes may not be kept. Export your farm before leaving.'
              : 'Your last change couldn’t be saved: browser storage is full or blocked. Export your farm to keep your changes.'}
          </p>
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
                downloadFile('farmwise-unreadable-' + todayNG() + '.txt', unsaved, 'text/plain')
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
                  ? active.length +
                    ' active fields · ' +
                    num(active.reduce((s, f) => s + f.area, 0)) +
                    ' ha'
                  : page === 'Calendar'
                    ? 'Manage your crop schedule and field tasks'
                    : page === 'Records'
                      ? 'Track your farm’s costs, sales and yield'
                      : 'Crop advice and planning assumptions'}
            </div>
          </div>
          <div className={'actions' + (home && farm.fields.length ? ' many' : '')}>
            {home && farm.fields.length > 0 && log}
            {home || page === 'My fields'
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
            <div className="split overview">
              <WeatherCard
                weather={w}
                p={farm.location}
                location={() => show('settings')}
                forecast={() => show('forecast')}
              />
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
                    <button className="groupHead" onClick={() => show('alerts')}>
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
                    onClick={() => (active.length ? openTask() : show('newField'))}
                  >
                    <Plus size={16} />
                    {active.length ? 'Add task' : 'Add your first field'}
                  </button>
                )}
              </section>
            </div>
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
                            <b>
                              {days === 1 ? 'Tmrw' : fmt(t.date, { weekday: 'short' })}
                            </b>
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
          </>
        )}
        {(home || page === 'My fields') && (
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
          />
        )}
        {page === 'Guides' && <Guides />}
        <footer>
          {farm.demo ? (
            <button className="link" onClick={() => show('newFarm')}>
              Using sample data · Create your farm <ArrowRight size={15} />
            </button>
          ) : (
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Weather by Open-Meteo ↗
            </a>
          )}
          <button onClick={() => show('farm')}>Farm settings & backups</button>
        </footer>
      </main>
      {current && (
        <Modal key={current} title={titles[current]} close={close}>
          {error && (
            <p className="warning" role="alert">
              {error}
            </p>
          )}
          {current === 'farm' && (
            <div className="stack">
              {farms.map((f) => (
                <div key={f.id} className="farmItem">
                  <button
                    className="farmRow"
                    aria-current={f.id === farm.id ? 'true' : undefined}
                    onClick={() => switchFarm(f)}
                  >
                    <span>
                      {f.name}
                      <small>
                        {f.location.label} · {plural(f.fields.length, 'field')}
                        {f.demo ? ' · Sample data' : ''}
                      </small>
                    </span>
                    {f.id === farm.id ? <Check /> : <ChevronRight />}
                  </button>
                  <button
                    className="icon danger"
                    aria-label={'Delete ' + f.name}
                    onClick={() =>
                      ask(
                        'Delete ' +
                          f.name +
                          ' and all its fields, tasks and records from this browser?' +
                          (farms.length === 1
                            ? ' A new sample farm will be created so you can start again.'
                            : ''),
                        () => deleteFarm(f.id),
                        'Delete farm',
                        true,
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
              <button className="primary" onClick={() => show('newFarm')}>
                <Plus size={18} />
                Create farm
              </button>
              <button className="secondary" onClick={() => show('settings')}>
                <Settings2 size={17} />
                Rename or change location
              </button>
              <div className="setting">
                <strong id="themeLabel">Appearance</strong>
                <div className="segmented" role="group" aria-labelledby="themeLabel">
                  {(
                    [
                      ['system', 'System', Monitor],
                      ['light', 'Light', Sun],
                      ['dark', 'Dark', Moon],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <button
                      key={value}
                      aria-pressed={prefs.theme === value}
                      onClick={() => setPref({ theme: value })}
                    >
                      <Icon size={16} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p>
                Records are stored in this browser only. Export regularly to protect against device
                loss or cleared data.
              </p>
              {copies.map((c) => (
                <div key={c.key} className="farmItem">
                  <button
                    className="farmRow"
                    onClick={() => {
                      const text = readCorruptCopy(c.key)
                      if (text) downloadFile(c.key + '.txt', text, 'text/plain')
                    }}
                  >
                    <span>
                      Unreadable data
                      <small>
                        Set aside{' '}
                        {c.time ? full(todayNG(new Date(c.time))) : 'earlier'} · Tap to download
                      </small>
                    </span>
                    <Download size={18} />
                  </button>
                  <button
                    className="icon danger"
                    aria-label="Delete unreadable data"
                    onClick={() =>
                      ask(
                        'Delete this copy of unreadable data? Download it first if you may want it repaired. This cannot be undone.',
                        () => {
                          removeCorruptCopy(c.key)
                          setCopies(corruptCopies())
                          show('farm')
                        },
                        'Delete copy',
                        true,
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
              <div className="two">
                <button className="secondary" onClick={() => exportFarm(farm)}>
                  <Download size={16} />
                  Export backup
                </button>
                <label className="secondary">
                  <Upload size={16} />
                  Import copy
                  <input
                    className="file"
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) restore(file)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
            </div>
          )}
          {current === 'newFarm' && <FarmForm save={switchFarm} />}
          {current === 'settings' && (
            <>
              {farm.demo && (
                <p className="tip">
                  This farm has sample fields. Saving activates local weather and keeps the sample
                  fields.{' '}
                  <button className="link" onClick={() => show('newFarm')}>
                    Start with an empty farm
                  </button>
                </p>
              )}
              <FarmForm farm={farm} save={(f) => commit(() => f, 'Settings saved')} />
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
                if (current === 'editField') {
                  if (!commit(() => f, 'Field saved', { keepOpen: true })) return false
                  setError('')
                  show('field')
                  return true
                }
                if (!commit(() => f, 'Field added')) return false
                navigate('My fields')
                return true
              }}
            />
          )}
          {current === 'task' && (
            <TaskForm
              fields={task ? farm.fields : active}
              t={task}
              field={fieldId}
              date={day}
              save={saveTask}
              remove={() => task && deleteTask(task.id)}
            />
          )}
          {current === 'entry' && (
            <EntryForm
              fields={farm.fields}
              entry={entry}
              field={fieldId}
              today={today}
              harvest={harvest}
              save={(e) =>
                commit(
                  (f) => ({ ...f, entries: [e, ...f.entries.filter((x) => x.id !== e.id)] }),
                  'Activity saved',
                )
              }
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
            <Calculator f={field} today={today} create={saveTask} />
          )}
          {current === 'field' && field && summary && (
            <>
              <Guidance
                f={field}
                today={today}
                sample={farm.demo && field.id.startsWith('sample')}
              />
              <section className="season" aria-labelledby="seasonHead">
                <div className="between">
                  <h3 id="seasonHead">Field records</h3>
                  <button
                    className="link"
                    onClick={() => {
                      const id = field.id
                      navigate('Records')
                      setRecordsFor(id)
                    }}
                  >
                    View records <ArrowRight size={16} />
                  </button>
                </div>
                <dl className="summary">
                  <div>
                    <dt>Costs</dt>
                    <dd>{money(summary.expense)}</dd>
                  </div>
                  <div>
                    <dt>Sales</dt>
                    <dd>{money(summary.sales)}</dd>
                  </div>
                  <div>
                    <dt>Balance</dt>
                    <dd className={summary.balance < 0 ? 'negative' : ''}>
                      {signed(summary.balance)}
                    </dd>
                  </div>
                  <div>
                    <dt>Harvested</dt>
                    <dd>{num(summary.kg)} kg</dd>
                  </div>
                  <div>
                    <dt>Yield</dt>
                    <dd>{summary.kg ? num(summary.yieldPerHa) + ' kg/ha' : '—'}</dd>
                  </div>
                </dl>
                {!summary.count && (
                  <small>
                    No records yet. Log costs, sales and harvests to see this field’s balance.
                  </small>
                )}
              </section>
              {!field.closed && (
                <>
                  <div className="two">
                    <button className="secondary" onClick={() => show('calc')}>
                      <Calc size={16} />
                      Fertilizer calculator
                    </button>
                    <button className="secondary" onClick={() => openEntry(undefined, field, true)}>
                      Log harvest
                    </button>
                  </div>
                  <div className="between spaced">
                    <h3>Field tasks</h3>
                    <button className="link" onClick={() => openTask(undefined, today, field)}>
                      <Plus size={16} />
                      Add task
                    </button>
                  </div>
                  <Tasks
                    {...props}
                    today={today}
                    dates
                    items={farm.tasks.filter((t) => t.field === field.id && !t.done).sort(byDate)}
                  />
                </>
              )}
              <div className="stack spaced">
                {!field.closed && (
                  <button className="primary" onClick={() => show('editField')}>
                    <PenLine size={16} />
                    Edit field
                  </button>
                )}
                <button
                  className="secondary"
                  onClick={() => {
                    const id = field.id,
                      reopen = field.closed
                    ask(
                      reopen
                        ? 'Reopen this field? Removed tasks will stay deleted.'
                        : 'Mark this season harvested and remove its open tasks? Activity records will be kept.',
                      () =>
                        commit(
                          (f) => ({
                            ...f,
                            fields: f.fields.map((x) =>
                              x.id === id ? { ...x, closed: !reopen } : x,
                            ),
                            tasks: f.tasks.filter((t) => t.field !== id || t.done),
                          }),
                          reopen ? 'Field reopened' : 'Season marked harvested',
                          { undo: true },
                        ),
                      reopen ? 'Reopen field' : 'Mark harvested',
                    )
                  }}
                >
                  {field.closed ? 'Reopen field' : 'Mark season harvested'}
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    const id = field.id
                    ask(
                      'Permanently delete ' +
                        field.name +
                        ', all its tasks and its financial and harvest records?',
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
                  }}
                >
                  <Trash2 size={16} />
                  Delete field
                </button>
              </div>
            </>
          )}
          {current === 'confirm' && (
            <div className="stack">
              <p>{confirmation.message}</p>
              <div className="two">
                <button className="secondary" onClick={close}>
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
