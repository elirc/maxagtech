import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  Sprout,
  Droplets,
  Bug,
  Wheat,
  Leaf,
  ClipboardList,
  Check,
  CalendarDays,
  CalendarClock,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  BookOpen,
  Receipt,
  Banknote,
  Eye,
  Search,
  Download,
  TriangleAlert,
  Lightbulb,
  X,
} from 'lucide-react'
import {
  growth,
  fmt,
  byDate,
  full,
  add,
  diff,
  num,
  money,
  crops,
  categories,
  plantingAdvice,
  totals,
  fieldSummary,
  entriesCsv,
  safeFilename,
  todayNG,
  type Farm,
  type Field,
  type Task,
  type Crop,
  type Entry,
} from './model'
import { downloadFile } from './storage'
import { weatherTip, useWeather, ForecastPanel } from './weather'
import './views.css'

/** Open tasks for a field dated before `today`. */
function lateCount(farm: Farm, field: string, today: string) {
  return farm.tasks.filter((t) => t.field === field && !t.done && t.date < today).length
}
/** "Today", "Tomorrow", "Yesterday", "In 3 days", "5 days ago". */
function relative(d: string, today: string) {
  const n = diff(d, today)
  return n === 0
    ? 'Today'
    : n === 1
      ? 'Tomorrow'
      : n === -1
        ? 'Yesterday'
        : n > 0
          ? 'In ' + n + ' days'
          : -n + ' days ago'
}
const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')

export function FieldCard({
  field: f,
  today,
  open,
  farm,
}: {
  field: Field
  today: string
  open: () => void
  /** Optional: when given, the card shows a badge for open overdue tasks on this field. */
  farm?: Farm
}) {
  const id = useId()
  const { stage, pct, age, target } = growth(f, today)
  const late = farm && !f.closed ? lateCount(farm, f.id, today) : 0
  return (
    <button
      onClick={open}
      className="card field"
      aria-labelledby={id + 'n'}
      aria-describedby={[id + 'm', late ? id + 'l' : '', id + 'b'].filter(Boolean).join(' ')}
    >
      <div
        className="photo"
        style={{
          backgroundImage:
            'linear-gradient(0deg,rgba(6,23,12,.77),transparent 75%), url(/' + f.crop + '.webp)',
        }}
      >
        {late > 0 && (
          <span className="fw-late" id={id + 'l'}>
            <TriangleAlert size={14} aria-hidden />
            {late} overdue
          </span>
        )}
        <span className="jump" aria-hidden>
          <ArrowUpRight size={18} />
        </span>
        <div>
          <h3 id={id + 'n'}>{f.name}</h3>
          <span id={id + 'm'}>
            {f.crop} <i aria-hidden>•</i> {num(f.area)} ha
          </span>
        </div>
      </div>
      <div className="fieldbody" id={id + 'b'}>
        <div className="between">
          <b className={'stage ' + (pct >= 85 ? 'gold' : '')}>
            <span />
            {stage}
          </b>
          <small>
            {age < 0
              ? 'Starts ' + fmt(f.start)
              : f.closed
                ? 'Season complete'
                : 'Day ' + age + ' of ' + f.days}
          </small>
        </div>
        <div className="track" aria-hidden>
          <div style={{ width: (f.closed ? 100 : pct) + '%' }} />
        </div>
        <div className="between harvest">
          <span>
            <CalendarDays size={16} aria-hidden />
            Est. harvest
          </span>
          <b>{full(target)}</b>
        </div>
      </div>
    </button>
  )
}
const taskIcons = {
  Fertilizer: Sprout,
  Water: Droplets,
  Scouting: Bug,
  Harvest: Wheat,
  Planting: Leaf,
  Other: ClipboardList,
}
export type TaskProps = {
  farm: Farm
  toggle: (t: Task) => void
  edit: (t: Task) => void
  /** Move a task by `days` relative to its current date. */
  snooze?: (t: Task, days: number) => void
}
export function Tasks({
  farm,
  toggle,
  edit,
  snooze,
  items,
  dates = false,
  empty = 'No tasks scheduled.',
  today,
}: TaskProps & { items: Task[]; dates?: boolean; empty?: string; today?: string }) {
  const [menu, setMenu] = useState<string>()
  const toggles = useRef(new Map<string, HTMLButtonElement | null>())
  const shut = (id: string) => {
    setMenu(undefined)
    toggles.current.get(id)?.focus()
  }
  const root = useRef<HTMLDivElement>(null)
  // Close on an outside press. Blur alone is not enough: Safari does not focus clicked buttons.
  useEffect(() => {
    if (!menu) return
    const press = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.('.fw-snooze')) setMenu(undefined)
    }
    document.addEventListener('pointerdown', press)
    return () => document.removeEventListener('pointerdown', press)
  }, [menu])
  // The moved task may have left this list; keep keyboard focus near where it was.
  function refocus(id: string, index: number) {
    setTimeout(() => {
      const left = root.current?.querySelectorAll<HTMLElement>('.fw-snooze-btn')
      const own = toggles.current.get(id)
      const target = own?.isConnected ? own : left?.[Math.min(index, left.length - 1)]
      ;(
        target ||
        document.querySelector<HTMLElement>('dialog[open] .modalHead button') ||
        document.querySelector<HTMLElement>('main h1')
      )?.focus()
    })
  }
  return (
    <div className="tasks" ref={root}>
      {items.length ? (
        items.map((t, index) => {
          const f = farm.fields.find((x) => x.id === t.field),
            Icon = taskIcons[t.kind] ?? ClipboardList
          const late = today !== undefined && !t.done && t.date < today
          // Overdue tasks move relative to today, not to their stale date.
          const base = late && today ? today : t.date
          const choices: [string, number][] = [
            [late ? 'Tomorrow' : '+1 day', 1],
            [late ? 'Next week' : '+1 week', 7],
          ]
          const menuId = 'snooze-' + t.id
          return (
            <div key={t.id} className={'task' + (t.done ? ' done' : '') + (late ? ' fw-due' : '')}>
              <button onClick={() => edit(t)}>
                <span className={'tile ' + t.kind}>
                  <Icon size={21} aria-hidden />
                </span>
                <div>
                  <strong>{t.title}</strong>
                  <small>
                    {late && (
                      <span className="fw-tag">
                        Overdue{today ? ' ' + diff(today, t.date) + 'd' : ''}
                      </span>
                    )}
                    {f ? f.name : 'Unknown field'} ·{' '}
                    <span className="fw-nowrap">{dates ? full(t.date) : f ? f.crop : t.kind}</span>
                  </small>
                </div>
              </button>
              {snooze && !t.done && (
                <div
                  className="fw-snooze"
                  onBlur={(e) => {
                    const to = e.relatedTarget as Node | null
                    if (menu === t.id && to && !e.currentTarget.contains(to)) setMenu(undefined)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && menu === t.id) {
                      e.stopPropagation()
                      e.preventDefault()
                      shut(t.id)
                    }
                  }}
                >
                  <button
                    ref={(el) => {
                      toggles.current.set(t.id, el)
                    }}
                    className="fw-snooze-btn"
                    aria-label={'Reschedule ' + t.title}
                    title="Reschedule"
                    aria-expanded={menu === t.id}
                    aria-controls={menuId}
                    onClick={() => setMenu(menu === t.id ? undefined : t.id)}
                  >
                    <CalendarClock size={19} aria-hidden />
                  </button>
                  {menu === t.id && (
                    <div
                      className="fw-snooze-menu"
                      id={menuId}
                      role="group"
                      aria-label={'Move ' + t.title}
                    >
                      {choices.map(([label, n]) => {
                        const next = add(base, n)
                        return (
                          <button
                            key={n}
                            className="fw-snz"
                            aria-label={label + ', move to ' + full(next)}
                            autoFocus={n === 1}
                            onClick={() => {
                              snooze(t, diff(next, t.date))
                              setMenu(undefined)
                              refocus(t.id, index)
                            }}
                          >
                            {label}
                            <small aria-hidden>{fmt(next)}</small>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
              <button
                role="checkbox"
                aria-label={t.title}
                aria-checked={t.done}
                onClick={() => toggle(t)}
              >
                <span>{t.done && <Check size={15} />}</span>
              </button>
            </div>
          )
        })
      ) : (
        <p className="empty">{empty}</p>
      )}
    </div>
  )
}
type Mode = 'open' | 'day' | 'week' | 'overdue' | 'done'
const modes: [Mode, string][] = [
  ['open', 'Open tasks'],
  ['day', 'Selected day'],
  ['week', 'Next 7 days'],
  ['overdue', 'Overdue'],
  ['done', 'Completed'],
]
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** Same day-of-month `n` months away, clamped to the month's length. */
function shiftMonth(day: string, n: number) {
  const y = +day.slice(0, 4),
    m = +day.slice(5, 7) - 1 + n
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(+day.slice(8, 10), last))).toISOString().slice(0, 10)
}
export function Calendar({
  today,
  create,
  ...props
}: TaskProps & { today: string; create: (date: string) => void }) {
  const [day, pick] = useState(today),
    [mode, set] = useState<Mode>('open'),
    [field, choose] = useState('')
  const titleId = useId()
  const grid = useRef<HTMLDivElement>(null),
    refocus = useRef(false)
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    grid.current?.querySelector<HTMLElement>('[data-day="' + day + '"]')?.focus()
  }, [day])
  const month = day.slice(0, 7) + '-01'
  const weekday = (d: string) => (new Date(d).getUTCDay() + 6) % 7
  const first = add(month, -weekday(month))
  const tasks = props.farm.tasks.filter((t) => !field || t.field === field).sort(byDate)
  const counts = new Map<string, { late: number; open: number; done: number }>()
  for (const t of tasks) {
    const c = counts.get(t.date) ?? { late: 0, open: 0, done: 0 }
    if (t.done) c.done++
    else if (t.date < today) c.late++
    else c.open++
    counts.set(t.date, c)
  }
  const weekEnd = add(today, 6)
  const filtered = tasks.filter((t) =>
    mode === 'day'
      ? t.date === day
      : mode === 'done'
        ? t.done
        : mode === 'overdue'
          ? !t.done && t.date < today
          : mode === 'week'
            ? t.date >= today && t.date <= weekEnd
            : !t.done,
  )
  if (mode === 'done') filtered.reverse()
  const groups: [string, Task[]][] = []
  for (const t of filtered) {
    const last = groups[groups.length - 1]
    if (last && last[0] === t.date) last[1].push(t)
    else groups.push([t.date, [t]])
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = (
      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>
    )[e.key]
    const next = step
      ? add(day, step)
      : e.key === 'Home'
        ? add(day, -weekday(day))
        : e.key === 'End'
          ? add(day, 6 - weekday(day))
          : e.key === 'PageUp'
            ? shiftMonth(day, -1)
            : e.key === 'PageDown'
              ? shiftMonth(day, 1)
              : ''
    if (!next) return
    e.preventDefault()
    refocus.current = true
    pick(next)
  }
  const label = modes.find((m) => m[0] === mode)![1]
  const empty = {
    open: 'No open tasks. Add a task to plan field work.',
    day: 'No tasks on ' + full(day) + '.',
    week: 'Nothing scheduled for the next 7 days.',
    overdue: 'No overdue tasks.',
    done: 'No completed tasks yet.',
  }[mode]
  const list = { ...props, today }
  return (
    <div className="split calendar">
      <section className="card pad">
        <div className="between">
          <button
            className="icon fw-44"
            aria-label="Previous month"
            onClick={() => pick(shiftMonth(day, -1))}
          >
            <ChevronLeft aria-hidden />
          </button>
          <h2 id={titleId} className="fw-cal-title" aria-live="polite">
            {fmt(month, { month: 'long', year: 'numeric' })}
          </h2>
          <button
            className="icon fw-44"
            aria-label="Next month"
            onClick={() => pick(shiftMonth(day, 1))}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
        <div
          className="month fw-grid"
          role="grid"
          aria-labelledby={titleId}
          ref={grid}
          onKeyDown={onKey}
        >
          <div role="row" className="fw-row">
            {weekdays.map((d) => (
              <b key={d} role="columnheader" aria-label={d}>
                <span aria-hidden>{d[0]}</span>
              </b>
            ))}
          </div>
          {Array.from({ length: 6 }, (_, w) => (
            <div role="row" className="fw-row" key={w}>
              {Array.from({ length: 7 }, (_, i) => {
                const d = add(first, w * 7 + i),
                  c = counts.get(d)
                const parts = c
                  ? [
                      c.late && plural(c.late, 'overdue task'),
                      c.open && plural(c.open, 'open task'),
                      c.done && plural(c.done, 'completed task'),
                    ].filter(Boolean)
                  : []
                return (
                  <button
                    key={d}
                    role="gridcell"
                    data-day={d}
                    tabIndex={d === day ? 0 : -1}
                    aria-selected={d === day}
                    aria-current={d === today ? 'date' : undefined}
                    aria-label={
                      full(d) +
                      (d === today ? ', today' : '') +
                      (parts.length ? ', ' + parts.join(', ') : '')
                    }
                    onClick={() => {
                      pick(d)
                      set('day')
                    }}
                    className={[
                      month.slice(0, 7) !== d.slice(0, 7) ? 'faded' : '',
                      d === today ? 'now' : '',
                      day === d ? 'active' : '',
                    ].join(' ')}
                  >
                    {+d.slice(-2)}
                    {c && (
                      <span className="fw-marks" aria-hidden>
                        {c.late > 0 && <i className="fw-m-late" />}
                        {c.open > 0 && <i className="fw-m-open" />}
                        {c.done > 0 && <i className="fw-m-done" />}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
        <ul className="fw-legend" aria-label="Calendar key">
          <li>
            <i className="fw-m-late" aria-hidden /> Overdue
          </li>
          <li>
            <i className="fw-m-open" aria-hidden /> Open
          </li>
          <li>
            <i className="fw-m-done" aria-hidden /> Completed
          </li>
        </ul>
        <p className="fw-hint muted">Tip: use arrow keys to move between days, Enter to select.</p>
        <div className="between">
          <button
            className="link fw-44"
            onClick={() => {
              pick(today)
              set('day')
            }}
          >
            Today
          </button>
          <button className="link fw-44" onClick={() => create(day)}>
            <Plus size={16} aria-hidden />
            Task for {fmt(day)}
          </button>
        </div>
      </section>
      <section className="card pad">
        <div className="two">
          <select
            aria-label="Show tasks"
            value={mode}
            onChange={(e) => set(e.target.value as Mode)}
          >
            {modes.map(([m, l]) => (
              <option key={m} value={m}>
                {l}
              </option>
            ))}
          </select>
          <Filter farm={props.farm} field={field} choose={choose} />
        </div>
        <h3 className="spaced fw-listhead">
          {mode === 'day' ? full(day) : label}
          <span className="badge">{filtered.length}</span>
        </h3>
        {mode === 'day' ? (
          <Tasks {...list} items={filtered} empty={empty} />
        ) : groups.length ? (
          groups.map(([d, items]) => (
            <div key={d} className="fw-group">
              <h4 className={'fw-dhead' + (d < today && mode !== 'done' ? ' fw-dhead-late' : '')}>
                <span>
                  {/* Built from parts: en-GB adds a comma after the weekday only when a year is
                      included, which made "Thu 3 Dec" and "Fri, 8 Jan 2027" inconsistent. */}
                  {fmt(d, { weekday: 'short' }) +
                    ' ' +
                    (d.slice(0, 4) === today.slice(0, 4) ? fmt(d) : full(d))}
                </span>
                <small>{relative(d, today)}</small>
              </h4>
              <Tasks {...list} items={items} />
            </div>
          ))
        ) : (
          <p className="empty">{empty}</p>
        )}
      </section>
    </div>
  )
}
function Filter({
  farm,
  field,
  choose,
}: {
  farm: Farm
  field: string
  choose: (field: string) => void
}) {
  return (
    <select aria-label="Filter by field" value={field} onChange={(e) => choose(e.target.value)}>
      <option value="">All fields</option>
      {farm.fields.map((f) => (
        <option value={f.id} key={f.id}>
          {f.name}
        </option>
      ))}
    </select>
  )
}
type Period = 'all' | 'month' | '90' | 'year' | 'custom'
const periods: [Period, string][] = [
  ['all', 'All time'],
  ['month', 'This month'],
  ['90', 'Last 90 days'],
  ['year', 'This year'],
  ['custom', 'Custom dates'],
]
const categoryIcons = { Expense: Receipt, Sale: Banknote, Harvest: Wheat, Observation: Eye }
/** Amount with an explicit sign for money in (+) and out (−). */
function amountText(e: Entry) {
  if (!e.amount) return ''
  return (e.category === 'Sale' ? '+' : e.category === 'Expense' ? '−' : '') + money(e.amount)
}
function Balance({ n }: { n: number }) {
  return n < 0 ? (
    <span className="fw-neg">
      {money(n)}
      <small>Loss</small>
    </span>
  ) : (
    <>{money(n)}</>
  )
}
export function Records({
  farm,
  edit,
  field: initial = '',
}: {
  farm: Farm
  edit: (e: Entry) => void
  /** Optional initial field filter (field id). */
  field?: string
}) {
  const [field, choose] = useState(initial)
  useEffect(() => choose(initial), [initial])
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState<Period>('all')
  const [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const today = todayNG()
  const [start, end] =
    period === 'month'
      ? [today.slice(0, 7) + '-01', '']
      : period === '90'
        ? [add(today, -89), '']
        : period === 'year'
          ? [today.slice(0, 4) + '-01-01', '']
          : period === 'custom'
            ? [from, to]
            : ['', '']
  const names = new Map(farm.fields.map((f) => [f.id, f.name]))
  const q = query.trim().toLowerCase()
  const entries = farm.entries
    .filter(
      (e) =>
        (!field || e.field === field) &&
        (!category || e.category === category) &&
        (!start || e.date >= start) &&
        (!end || e.date <= end) &&
        (!q ||
          (e.note + ' ' + (names.get(e.field) ?? '') + ' ' + e.category).toLowerCase().includes(q)),
    )
    .sort((a, b) => byDate(b, a))
  const sum = totals(entries)
  const active = [field, category, q, period !== 'all'].filter(Boolean).length
  const clear = () => {
    choose('')
    setCategory('')
    setQuery('')
    setPeriod('all')
    setFrom('')
    setTo('')
  }
  const months: [string, Entry[]][] = []
  for (const e of entries) {
    const last = months[months.length - 1]
    if (last && last[0] === e.date.slice(0, 7)) last[1].push(e)
    else months.push([e.date.slice(0, 7), [e]])
  }
  function exportCsv() {
    downloadFile(
      safeFilename(farm.name) + '-records-' + todayNG() + '.csv',
      entriesCsv(farm, entries),
      'text/csv;charset=utf-8',
    )
  }
  return (
    <>
      <section className="card pad">
        <div className="between fw-rechead">
          <h2>Activity log</h2>
          <button
            className="secondary fw-csv"
            onClick={exportCsv}
            disabled={!entries.length}
            title={'Download ' + plural(entries.length, 'record') + ' as a spreadsheet file'}
          >
            <Download size={16} aria-hidden />
            Export CSV
          </button>
        </div>
        <div className="fw-filters" role="search" aria-label="Filter records">
          <div className="fw-search">
            <Search size={17} aria-hidden />
            <input
              type="search"
              aria-label="Search records"
              placeholder="Search notes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <Filter farm={farm} field={field} choose={choose} />
          <select
            aria-label="Date range"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
          >
            {periods.map(([p, l]) => (
              <option key={p} value={p}>
                {l}
              </option>
            ))}
          </select>
          {period === 'custom' && (
            <>
              <input
                type="date"
                aria-label="From date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
              />
              <input
                type="date"
                aria-label="To date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
              />
            </>
          )}
        </div>
        {active > 0 && (
          <p className="fw-active" role="status">
            {plural(entries.length, 'record')} {entries.length === 1 ? 'matches' : 'match'}{' '}
            {active === 1 ? 'this filter' : 'these filters'}.
            <button className="link fw-44" onClick={clear}>
              <X size={15} aria-hidden />
              Clear filters
            </button>
          </p>
        )}
        <div className="stats">
          <div>
            <small>Total sales</small>
            <h3>{money(sum.sales)}</h3>
          </div>
          <div>
            <small>Expenses</small>
            <h3>{money(sum.expense)}</h3>
          </div>
          <div>
            <small>Cash balance</small>
            <h3>
              <Balance n={sum.balance} />
            </h3>
          </div>
          <div>
            <small>Harvested</small>
            <h3>{num(sum.kg) + ' kg'}</h3>
          </div>
        </div>
        {months.map(([m, list]) => {
          const t = totals(list)
          return (
            <section
              key={m}
              className="fw-month-group"
              aria-label={fmt(m + '-01', { month: 'long', year: 'numeric' })}
            >
              <h3 className="fw-mhead">
                <span>{fmt(m + '-01', { month: 'long', year: 'numeric' })}</span>
                <small>
                  {plural(t.count, 'record')}
                  {t.sales || t.expense ? ' · net ' : ''}
                  {t.sales || t.expense ? <Balance n={t.balance} /> : null}
                </small>
              </h3>
              {list.map((e) => {
                const Icon = categoryIcons[e.category] ?? ClipboardList
                const amt = amountText(e)
                return (
                  <button key={e.id} className="record fw-rec" onClick={() => edit(e)}>
                    <span className={'fw-cat fw-cat-' + e.category} aria-hidden>
                      <Icon size={19} />
                    </span>
                    <div>
                      <strong>
                        {e.category} · {names.get(e.field) ?? 'Unknown field'}
                      </strong>
                      <small>
                        {full(e.date)} {e.note && '· ' + e.note}
                      </small>
                    </div>
                    <b
                      className={
                        'fw-amt' +
                        (e.category === 'Sale'
                          ? ' fw-in'
                          : e.category === 'Expense'
                            ? ' fw-out'
                            : '')
                      }
                    >
                      {amt && <span>{amt}</span>}
                      {e.kg > 0 && <span>{num(e.kg)} kg</span>}
                    </b>
                    <ChevronRight size={18} aria-hidden />
                  </button>
                )
              })}
            </section>
          )
        })}
        {!entries.length && (
          <div className="empty">
            {farm.entries.length ? (
              <>
                <p>No records match these filters.</p>
                <button className="secondary" onClick={clear}>
                  Clear filters
                </button>
              </>
            ) : (
              <p>
                No records yet. Use <b>Log activity</b> to record an expense, sale, harvest or
                observation.
              </p>
            )}
          </div>
        )}
      </section>
      {farm.fields.length > 0 && farm.entries.length > 0 && (
        <section className="card pad fw-byfield">
          <h2>By field</h2>
          <p className="muted">
            All-time totals for each field. kg/ha is harvested weight per hectare.
          </p>
          <table className="fw-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Costs</th>
                <th scope="col">Sales</th>
                <th scope="col">Balance</th>
                <th scope="col">Harvested</th>
                <th scope="col">kg/ha</th>
              </tr>
            </thead>
            <tbody>
              {farm.fields.map((f) => {
                const s = fieldSummary(farm, f)
                return (
                  <tr key={f.id} className={field === f.id ? 'fw-picked' : undefined}>
                    <th scope="row">
                      {f.name}
                      <small>
                        {f.crop} · {num(f.area)} ha{f.closed ? ' · Harvested' : ''}
                      </small>
                    </th>
                    <td data-label="Costs">{money(s.expense)}</td>
                    <td data-label="Sales">{money(s.sales)}</td>
                    <td data-label="Balance">
                      <Balance n={s.balance} />
                    </td>
                    <td data-label="Harvested">{num(s.kg)} kg</td>
                    <td data-label="kg/ha">{s.kg ? num(s.yieldPerHa) : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
export function Source({ crop }: { crop: Crop }) {
  return (
    <a href={crops[crop].url} target="_blank" rel="noreferrer">
      {crops[crop].source} ↗
    </a>
  )
}
export function Guidance({ f, today, sample }: { f: Field; today: string; sample: boolean }) {
  const w = useWeather(f.location, today, sample)
  const { target, stage, age } = growth(f, today)
  const crop = crops[f.crop]
  return (
    <>
      <div
        className="banner"
        style={{
          backgroundImage: 'linear-gradient(90deg,#0b261de6,transparent),url(/' + f.crop + '.webp)',
        }}
      >
        <h2>
          {f.crop} {f.variety && '· ' + f.variety}
        </h2>
        {num(f.area)} ha · {f.water} · {f.soil} soil
        <br />
        {f.location.label}
      </div>
      <div className="stats">
        <div>
          <small>Sowing</small>
          <strong>{full(f.start)}</strong>
        </div>
        <div>
          <small>Est. stage</small>
          <strong>{stage}</strong>
        </div>
        <div>
          <small>Est. harvest</small>
          <strong>{full(target)}</strong>
        </div>
      </div>
      <div className="tip">
        <b>
          {age < 0 ? 'Before planting' : age >= f.days - 7 ? 'Harvest check' : 'Field conditions'}
        </b>
        <p>
          {age < 0
            ? plantingAdvice(f)
            : age >= f.days - 7
              ? crop.harvest + ' ' + weatherTip(w.data)
              : weatherTip(w.data)}
        </p>
        {sample && <small>Sample weather · Demo farm</small>}
      </div>
      <details>
        <summary>Local forecast</summary>
        <ForecastPanel w={w} p={f.location} />
      </details>
      <details open={age >= 0 && age < f.days - 7}>
        <summary>Crop plan</summary>
        <p>
          <b>Planting</b> · {plantingAdvice(f)}
        </p>
        <p>
          <b>Fertilizer</b> · {crop.feed}
        </p>
        <p>
          <b>Harvest</b> · {crop.harvest}
        </p>
        <Source crop={f.crop} />
      </details>
    </>
  )
}
export function Guides() {
  return (
    <section className="card pad prose">
      <h2>
        <Lightbulb size={22} aria-hidden /> How to use Farmwise
      </h2>
      <ol className="fw-steps">
        <li>
          <b>Set up your farm.</b> Open the farm menu (your initials, top right) to create a farm
          and choose the nearest town for local weather.
        </li>
        <li>
          <b>Add your fields.</b> Use <i>Add field</i> for each plot with its crop, area, sowing
          date and the maturity period from your seed supplier. Farmwise drafts a task plan from
          these details. Adjust it to your situation.
        </li>
        <li>
          <b>Work through tasks.</b> Tick a task when it is done or move it to another day. Overdue
          tasks are marked in the calendar and on field cards.
        </li>
        <li>
          <b>Keep records.</b> Use <i>Log activity</i> for expenses, sales, harvests and
          observations. On the Records page you can filter them, see totals per field and export a
          CSV file for a spreadsheet.
        </li>
        <li>
          <b>Back up regularly.</b> Your farm is stored only in this browser. Export a backup from
          the farm menu, especially before clearing browser data or changing phones.
        </li>
      </ol>
      <h2 className="spaced">
        <BookOpen size={22} aria-hidden /> Planning guidance
      </h2>
      <p>
        Growth stages are estimates based on elapsed time. Check plants across the field before
        acting. Enter your own maturity period from the seed supplier and confirm nutrient rates
        with an extension officer.
      </p>
      <p>
        Rainfed planning uses approximate latitude bands for an initial rain check. Local seasons
        vary. Confirm rainfall onset and cessation with the{' '}
        <a href="https://nimet.gov.ng/" target="_blank" rel="noreferrer">
          Nigerian Meteorological Agency ↗
        </a>
        . A short forecast cannot establish the start of a growing season.
      </p>
      {(Object.keys(crops) as Crop[]).map((k) => (
        <details key={k}>
          <summary>{k}</summary>
          <p>{crops[k].plant}</p>
          <p>{crops[k].feed}</p>
          <p>{crops[k].harvest}</p>
          <Source crop={k} />
        </details>
      ))}
      <details>
        <summary>Offline use and farm backups</summary>
        <p>
          After the first online visit to the installed production app, you can open fields and keep
          records offline. The forecast needs connectivity for updates. Each farm is stored only in
          this browser. Use the farm menu to export backups regularly and before clearing browser
          data. Import adds a separate farm copy.
        </p>
      </details>
      <details>
        <summary>Glossary</summary>
        <dl className="fw-glossary">
          <dt>Est. stage</dt>
          <dd>
            An estimated growth stage worked out only from days since sowing and the maturity period
            you entered. It does not see your plants, so check the field before acting.
          </dd>
          <dt>Est. harvest</dt>
          <dd>
            Sowing date plus the maturity period. Weather, variety and management can move the real
            date by weeks.
          </dd>
          <dt>Overdue</dt>
          <dd>An open task whose date is before today (Nigerian time).</dd>
          <dt>Cash balance</dt>
          <dd>
            Sales minus expenses for the records shown. A negative balance (shown with a minus sign
            and marked “Loss”) means recorded costs are higher than recorded sales. It only covers
            what you have logged.
          </dd>
          <dt>kg/ha</dt>
          <dd>
            Kilograms harvested per hectare: total harvest weight logged for a field divided by its
            area. Useful for comparing your own seasons and fields.
          </dd>
          <dt>Rainfed / Irrigated</dt>
          <dd>
            Rainfed fields depend on rainfall; irrigated fields have a managed water supply. This
            changes the planting advice shown.
          </dd>
          <dt>Maturity period</dt>
          <dd>
            Days from sowing (or nursery sowing) to harvest for your variety. Use the figure from
            your seed supplier.
          </dd>
        </dl>
      </details>
    </section>
  )
}
