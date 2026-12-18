import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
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
  NotebookPen,
  Plus,
  Settings2,
  Upload,
  Grid2x2,
  List,
  Calculator as Calc,
  Trash2,
  PenLine,
} from 'lucide-react'
import {
  byDate,
  demo,
  farmSchema,
  fmt,
  num,
  todayNG,
  uid,
  type Farm,
  type Field,
  type Entry,
  type Task,
} from './model'
import { Modal, Calculator, EntryForm, TaskForm, FarmForm, FieldForm } from './forms'
import { Calendar, Guidance, FieldCard, Records, Tasks, Guides } from './views'
import { ForecastPanel, WeatherCard, useWeather } from './weather'
import './style.css'

const nav = {
  Overview: LayoutDashboard,
  'My fields': Layers,
  Calendar: CalendarDays,
  Records: NotebookPen,
  Guides: BookOpen,
}
type Page = keyof typeof nav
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
const key = 'farmwise-v1'
function load() {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const list = JSON.parse(raw)
      if (!Array.isArray(list) || !list.length) throw Error()
      return { farms: list.map((x) => farmSchema.parse(x)), failure: false }
    }
  } catch {
    return { farms: [demo(todayNG())], failure: true }
  }
  return { farms: [demo(todayNG())], failure: false }
}
function exportFarm(f: Farm) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: 'application/json' }))
  a.download = f.name + '-' + todayNG() + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function App() {
  const [initial] = useState(load)
  const [farms, setFarms] = useState(initial.farms),
    farm = farms[0]
  const [failed, fail] = useState(initial.failure)
  const [today, setToday] = useState(todayNG())
  const [page, go] = useState<Page>('Overview'),
    [panel, show] = useState<Panel>()
  const [field, choose] = useState<Field>(),
    [task, editTask] = useState<Task>(),
    [entry, editEntry] = useState<Entry>()
  const [harvest, setHarvest] = useState(false)
  const [day, setDay] = useState(today)
  const [list, asList] = useState(false),
    [search, find] = useState(''),
    [closed, archive] = useState(false)
  const [notice, tell] = useState(''),
    [error, setError] = useState('')
  const [confirmation, confirm] = useState({ message: '', action: () => {} })
  const w = useWeather(farm.location, today, farm.demo)
  useEffect(() => {
    const i = setInterval(() => setToday(todayNG()), 30000)
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    if (initial.failure) return
    try {
      localStorage.setItem(key, JSON.stringify(farms))
      fail(false)
    } catch {
      fail(true)
    }
  }, [farms])
  useEffect(() => {
    if (!notice) return
    const i = setTimeout(() => tell(''), 3000)
    return () => clearTimeout(i)
  }, [notice])
  useEffect(() => {
    document.title = (page === 'Overview' ? 'Farm overview' : page) + ' · Farmwise'
  }, [page])
  const close = () => {
    show(undefined)
    setError('')
  }
  function navigate(p: Page) {
    go(p)
    close()
    find('')
    archive(false)
    window.scrollTo(0, 0)
  }
  function switchFarm(f: Farm) {
    setFarms([f, ...farms.filter((x) => x.id !== f.id)])
    navigate('Overview')
  }
  function save(next: Farm, message: string) {
    if (!farmSchema.safeParse(next).success) {
      setError('Check all fields and try again.')
      return
    }
    setFarms([next, ...farms.slice(1)])
    tell(message)
    close()
  }
  function ask(message: string, action: () => void) {
    confirm({ message, action })
    show('confirm')
  }
  async function restore(file: File) {
    try {
      if (file.size > 5000000) throw Error()
      const f = farmSchema.parse(JSON.parse(await file.text()))
      switchFarm({ ...f, name: f.name.slice(0, 65) + ' (copy)', id: uid() })
      tell('Farm imported')
    } catch {
      setError('Select a valid Farmwise JSON backup up to 5 MB.')
    }
  }
  const active = farm.fields.filter((f) => !f.closed)
  function openTask(t?: Task, date = today, f?: Field) {
    if (!t && !active.length) {
      show('newField')
      return
    }
    choose(f)
    setDay(date)
    editTask(t)
    show('task')
  }
  function openEntry(e?: Entry, f?: Field, h = false) {
    if (!farm.fields.length) {
      show('newField')
      return
    }
    choose(f)
    setHarvest(h)
    editEntry(e)
    show('entry')
  }
  function saveTask(t: Task) {
    save({ ...farm, tasks: [t, ...farm.tasks.filter((a) => a.id !== t.id)] }, 'Task saved')
  }
  function openField(f: Field) {
    choose(f)
    show('field')
  }
  const props = {
    farm,
    edit: (t: Task) => openTask(t),
    toggle: (t: Task) =>
      setFarms([
        { ...farm, tasks: farm.tasks.map((a) => (a.id === t.id ? { ...a, done: !a.done } : a)) },
        ...farms.slice(1),
      ]),
  }
  const due = farm.tasks
    .filter((t) => t.date === today)
    .sort((a, b) => Number(a.done) - Number(b.done))
  const alerts = farm.tasks.filter((t) => !t.done && t.date <= today).sort(byDate)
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
  const addField = (
    <button className="primary" onClick={() => show('newField')}>
      <Plus size={19} />
      Add field
    </button>
  )
  const log = (
    <button className={home ? 'secondary log' : 'primary'} onClick={() => openEntry()}>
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
  return (
    <>
      <header>
        <div className="wrap top">
          <button className="brand" onClick={() => navigate('Overview')}>
            <img src="/leaf.svg" alt="" />
            Farmwise
          </button>
          <nav>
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
            <button aria-label="Notifications" className="icon bell" onClick={() => show('alerts')}>
              <Bell size={21} />
              {alerts.length > 0 && <i />}
            </button>
            <button onClick={() => show('farm')} className="profile">
              <span className="avatar">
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
        {failed && (
          <p className="warning">
            Browser storage is unavailable or full. Changes may be lost. Export your farm before
            leaving.
          </p>
        )}
        <div className="heading between">
          <div>
            <h1>{home ? 'Farm overview' : page}</h1>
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
          <div className="actions">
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
          <div className="split overview">
            <WeatherCard
              weather={w}
              p={farm.location}
              location={() => show('settings')}
              forecast={() => show('forecast')}
            />
            <section className="card today">
              <div className="between">
                <h2>
                  Today’s tasks <span className="badge">{due.filter((t) => !t.done).length}</span>
                </h2>
                <button className="link" onClick={() => navigate('Calendar')}>
                  View all <ArrowRight size={16} />
                </button>
              </div>
              <Tasks {...props} items={due.slice(0, 3)} empty="No tasks scheduled for today." />
              {!due.length && (
                <button
                  className="link"
                  onClick={() => (active.length ? openTask() : show('newField'))}
                >
                  <Plus size={16} />
                  {active.length ? 'Add task' : 'Add your first field'}
                </button>
              )}
            </section>
          </div>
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
                <div className="switch">
                  <button aria-label="Grid view" aria-pressed={!list} onClick={() => asList(false)}>
                    <Grid2x2 size={17} />
                  </button>
                  <button aria-label="List view" aria-pressed={list} onClick={() => asList(true)}>
                    <List size={19} />
                  </button>
                </div>
              </div>
            </div>
            <section className={list ? 'fields rows' : 'fields'}>
              {shown.map((f) => (
                <FieldCard key={f.id} field={f} today={today} open={() => openField(f)} />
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
        {page === 'Records' && <Records farm={farm} edit={(e) => openEntry(e)} />}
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
      {panel && (
        <Modal key={panel} title={titles[panel]} close={close}>
          {error && <p className="warning">{error}</p>}
          {panel === 'farm' && (
            <div className="stack">
              {farms.map((f) => (
                <button key={f.id} className="farmRow" onClick={() => switchFarm(f)}>
                  <span>
                    {f.name}
                    <small>
                      {f.location.label} · {f.fields.length} fields{f.demo ? ' · Sample data' : ''}
                    </small>
                  </span>
                  {f === farm ? <Check /> : <ChevronRight />}
                </button>
              ))}
              <button className="primary" onClick={() => show('newFarm')}>
                <Plus size={18} />
                Create farm
              </button>
              <button className="secondary" onClick={() => show('settings')}>
                <Settings2 size={17} />
                Farm settings
              </button>
              <p>
                Records are stored in this browser only. Export regularly to protect against device
                loss or cleared data.
              </p>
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
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) restore(file)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
              {farms.length > 1 && (
                <button
                  className="danger"
                  onClick={() =>
                    ask('Delete ' + farm.name + ' and all its records from this browser?', () => {
                      setFarms(farms.slice(1))
                      navigate('Overview')
                    })
                  }
                >
                  Delete current farm
                </button>
              )}
            </div>
          )}
          {panel === 'newFarm' && <FarmForm save={switchFarm} />}
          {panel === 'settings' && (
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
              <FarmForm farm={farm} save={(f) => save(f, 'Settings saved')} />
            </>
          )}
          {panel === 'forecast' && <ForecastPanel w={w} p={farm.location} />}
          {panel === 'alerts' && (
            <>
              <Tasks {...props} dates items={alerts} empty="You’re all caught up." />
              <button className="link" onClick={() => navigate('Calendar')}>
                Open calendar <ArrowRight size={16} />
              </button>
            </>
          )}
          {(panel === 'newField' || panel === 'editField') && (
            <FieldForm
              current={panel === 'editField' ? field : undefined}
              today={today}
              farm={farm}
              save={(f) => {
                save(f, 'Field saved')
                navigate('My fields')
              }}
            />
          )}
          {panel === 'task' && (
            <TaskForm
              fields={task ? farm.fields : active}
              t={task}
              field={field?.id}
              date={day}
              save={saveTask}
              remove={() =>
                ask('Delete this task?', () =>
                  save({ ...farm, tasks: farm.tasks.filter((x) => x !== task) }, 'Task deleted'),
                )
              }
            />
          )}
          {panel === 'entry' && (
            <EntryForm
              fields={farm.fields}
              entry={entry}
              field={field?.id}
              today={today}
              harvest={harvest}
              save={(e) =>
                save(
                  { ...farm, entries: [e, ...farm.entries.filter((x) => x.id !== e.id)] },
                  'Activity saved',
                )
              }
              remove={() =>
                ask('Delete this activity?', () =>
                  save(
                    { ...farm, entries: farm.entries.filter((x) => x !== entry) },
                    'Activity deleted',
                  ),
                )
              }
            />
          )}
          {panel === 'calc' && field && <Calculator f={field} create={saveTask} />}
          {panel === 'field' && field && (
            <>
              <Guidance
                f={field}
                today={today}
                sample={farm.demo && field.id.startsWith('sample')}
              />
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
                  onClick={() =>
                    ask(
                      field.closed
                        ? 'Reopen this field? Removed tasks will stay deleted.'
                        : 'Mark this season harvested and remove its open tasks? Activity records will be kept.',
                      () =>
                        save(
                          {
                            ...farm,
                            fields: farm.fields.map((x) =>
                              x === field ? { ...x, closed: !field.closed } : x,
                            ),
                            tasks: farm.tasks.filter((t) => t.field !== field.id || t.done),
                          },
                          'Field updated',
                        ),
                    )
                  }
                >
                  {field.closed ? 'Reopen field' : 'Mark season harvested'}
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    ask(
                      'Permanently delete this field, all its tasks and its financial and harvest records?',
                      () =>
                        save(
                          {
                            ...farm,
                            fields: farm.fields.filter((x) => x !== field),
                            tasks: farm.tasks.filter((x) => x.field !== field.id),
                            entries: farm.entries.filter((x) => x.field !== field.id),
                          },
                          'Field deleted',
                        ),
                    )
                  }
                >
                  <Trash2 size={16} />
                  Delete field
                </button>
              </div>
            </>
          )}
          {panel === 'confirm' && (
            <div className="stack">
              <p>{confirmation.message}</p>
              <div className="two">
                <button className="secondary" onClick={close}>
                  Cancel
                </button>
                <button className="primary" onClick={confirmation.action}>
                  Confirm
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          <Check size={18} />
          {notice}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline cache unavailable'))
