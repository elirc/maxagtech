import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import Sprout from 'lucide-react/icons/sprout'
import Droplets from 'lucide-react/icons/droplets'
import Bug from 'lucide-react/icons/bug'
import Wheat from 'lucide-react/icons/wheat'
import Leaf from 'lucide-react/icons/leaf'
import ClipboardList from 'lucide-react/icons/clipboard-list'
import Check from 'lucide-react/icons/check'
import CalendarDays from 'lucide-react/icons/calendar-days'
import CalendarClock from 'lucide-react/icons/calendar-clock'
import ArrowRight from 'lucide-react/icons/arrow-right'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import ChevronLeft from 'lucide-react/icons/chevron-left'
import ChevronRight from 'lucide-react/icons/chevron-right'
import Plus from 'lucide-react/icons/plus'
import BookOpen from 'lucide-react/icons/book-open'
import Receipt from 'lucide-react/icons/receipt'
import Banknote from 'lucide-react/icons/banknote'
import Eye from 'lucide-react/icons/eye'
import Search from 'lucide-react/icons/search'
import Download from 'lucide-react/icons/download'
import Printer from 'lucide-react/icons/printer'
import SlidersHorizontal from 'lucide-react/icons/sliders-horizontal'
import TriangleAlert from 'lucide-react/icons/triangle-alert'
import Lightbulb from 'lucide-react/icons/lightbulb'
import X from 'lucide-react/icons/x'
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
  cropNames,
  cropImage,
  categories,
  plantingAdvice,
  seasonal,
  totals,
  fieldSummary,
  expenseBreakdown,
  upcoming,
  entriesCsv,
  safeFilename,
  todayNG,
  type Farm,
  type Field,
  type Task,
  type Crop,
  type Entry,
} from './model'
import {
  bands,
  cropGuideId,
  cropNotes,
  guideText,
  guides,
  months as monthNames,
  topics,
  type Band,
  type Block,
  type Guide as GuideData,
  type Topic,
} from './content'
import { downloadFile } from './storage'
import { weatherTip, useWeather, ForecastPanel } from './weather'
import './views.css'

/** Shown behind crop photos while they load, or if one is missing: keeps white text readable. */
const PHOTO_FALLBACK = '#1f4a33'
const MINUS = '\u2212'
/** Money with a true minus sign for negative values: "−₦500". */
export const signedMoney = (n: number) => (n < 0 ? MINUS : '') + money(Math.abs(n))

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
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const PHONE = '(max-width: 760px)'
const phone = () => !!window.matchMedia?.(PHONE).matches
/** Whether a media query matches, kept up to date. */
function useMedia(query: string) {
  const [on, set] = useState(() => !!window.matchMedia?.(query).matches)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const update = () => set(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [query])
  return on
}
/** A number with exactly `d` decimals, for table columns that should line up. */
const fixed = (n: number, d: number) =>
  n.toLocaleString('en-NG', { minimumFractionDigits: d, maximumFractionDigits: d })
/** Naira per kg, always with kobo: "₦30.00". */
const perKg = (n: number) => (n < 0 ? '\u2212' : '') + '₦' + fixed(Math.abs(n), 2)
/** Background for a crop photo with a dark gradient and a solid fallback colour. */
function photo(crop: Crop, gradient: string) {
  return { backgroundImage: gradient + ', url(' + cropImage(crop) + ')', backgroundColor: PHOTO_FALLBACK }
}

export function FieldCard({
  field: f,
  today,
  open,
  farm,
}: {
  field: Field
  today: string
  open: () => void
  /** Optional: when given, the card shows overdue and next-task details for this field. */
  farm?: Farm
}) {
  const id = useId()
  const { stage, pct, age, target } = growth(f, today)
  const late = farm && !f.closed ? lateCount(farm, f.id, today) : 0
  const next =
    farm && !f.closed
      ? farm.tasks.filter((t) => t.field === f.id && !t.done && t.date >= today).sort(byDate)[0]
      : undefined
  const left = diff(target, today)
  const soon = f.closed || age < 0 ? '' : left < 0 ? 'Harvest date passed' : left === 0 ? 'Harvest due today' : left <= 14 ? 'Harvest in ' + plural(left, 'day') : ''
  const progress = f.closed ? 100 : pct
  return (
    <button
      onClick={open}
      className="card field"
      aria-labelledby={id + 'n'}
      aria-describedby={[id + 'm', late ? id + 'l' : '', id + 'b'].filter(Boolean).join(' ')}
    >
      <div className="photo" style={photo(f.crop, 'linear-gradient(0deg,rgba(6,23,12,.77),transparent 75%)')}>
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
            {f.closed
              ? 'Season complete'
              : age < 0
                ? 'Starts ' + fmt(f.start)
                : 'Day ' + age + ' of ' + f.days}
          </small>
        </div>
        <div
          className="track"
          role="progressbar"
          aria-label="Season progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div style={{ width: progress + '%' }} />
        </div>
        <div className="between harvest">
          <span>
            <CalendarDays size={16} aria-hidden />
            Est. harvest
          </span>
          <b>{full(target)}</b>
        </div>
        {soon && <span className={'fw-soon' + (left < 0 ? ' fw-soon-late' : '')}>{soon}</span>}
        {next && (
          <span className="fw-next">
            <span className="fw-next-what">
              <ClipboardList size={15} aria-hidden />
              <span>Next: {next.title}</span>
            </span>
            <b>{relative(next.date, today)}</b>
          </span>
        )}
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
  hideField = false,
}: TaskProps & {
  items: Task[]
  dates?: boolean
  empty?: string
  today?: string
  /** Leave the field name out of each row, e.g. in a list for one field. */
  hideField?: boolean
}) {
  const [menu, setMenu] = useState<string>()
  const ids = useId()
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
      if (!(e.target as Element).closest?.('.fw-snooze-menu, .fw-snooze-btn')) setMenu(undefined)
    }
    document.addEventListener('pointerdown', press)
    return () => document.removeEventListener('pointerdown', press)
  }, [menu])
  /**
   * After a task is moved or ticked its row may leave this list, or this whole list may unmount
   * (a calendar date group). If focus was lost, put it back near where it was without scrolling
   * the page to the top.
   */
  function refocus(id: string, index: number, kind: 'move' | 'check') {
    const box = root.current
    setTimeout(() => {
      const active = document.activeElement
      if (active && active !== document.body && active.isConnected) return
      const sel = kind === 'move' ? '.fw-snooze-btn' : '.fw-check'
      const mine = '[data-task="' + CSS.escape(id) + '"]'
      const scope = box?.isConnected ? box : null
      const own = scope?.querySelector<HTMLElement>(sel + mine)
      const rest = scope ? [...scope.querySelectorAll<HTMLElement>(sel)] : []
      const near = rest[Math.min(index, rest.length - 1)]
      const area = document.querySelector('dialog[open]') ?? document.querySelector('main')
      const moved = area?.querySelector<HTMLElement>(sel + mine)
      const target =
        own ||
        near ||
        moved ||
        document.querySelector<HTMLElement>('dialog[open] .modalHead button') ||
        document.querySelector<HTMLElement>('main h1')
      target?.focus({ preventScroll: !(own || near) })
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
          const menuId = ids + 'menu' + index
          const metaId = ids + 'meta' + index
          const where = hideField ? t.kind : f ? f.name : 'Unknown field'
          const what = dates ? full(t.date) : hideField ? '' : f ? f.crop : t.kind
          const lateBy = late && today ? diff(today, t.date) : 0
          return (
            <div
              key={t.id}
              className={'task' + (t.done ? ' done' : '') + (late ? ' fw-due' : '') + (menu === t.id ? ' fw-moving' : '')}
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
              <button onClick={() => edit(t)}>
                <span className={'tile ' + t.kind}>
                  <Icon size={21} aria-hidden />
                </span>
                <div>
                  <strong>{t.title}</strong>
                  <small id={metaId}>
                    {late && (
                      <span className="fw-tag">
                        Overdue
                        {lateBy > 0 && (
                          <>
                            {' '}
                            <span aria-hidden>{lateBy}d</span>
                            <span className="fw-sr">by {plural(lateBy, 'day')}</span>
                          </>
                        )}
                      </span>
                    )}
                    {where}
                    {what && (
                      <>
                        {' · '}
                        <span className="fw-nowrap">{what}</span>
                      </>
                    )}
                  </small>
                </div>
              </button>
              {snooze && !t.done && (
                <button
                  ref={(el) => {
                    toggles.current.set(t.id, el)
                  }}
                  data-task={t.id}
                  className="fw-snooze-btn"
                  aria-label={'Move ' + t.title}
                  aria-describedby={metaId}
                  aria-expanded={menu === t.id}
                  aria-controls={menu === t.id ? menuId : undefined}
                  onClick={() => setMenu(menu === t.id ? undefined : t.id)}
                >
                  <CalendarClock size={18} aria-hidden />
                  <span aria-hidden>Move</span>
                </button>
              )}
              <button
                role="checkbox"
                data-task={t.id}
                className="fw-check"
                aria-label={t.title + (f && !hideField ? ', ' + f.name : '')}
                aria-checked={t.done}
                onClick={() => {
                  toggle(t)
                  refocus(t.id, index, 'check')
                }}
              >
                <span>{t.done && <Check size={15} />}</span>
              </button>
              {snooze && !t.done && menu === t.id && (
                <div className="fw-snooze-menu" id={menuId} role="group" aria-label={'New date for ' + t.title}>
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
                          refocus(t.id, index, 'move')
                        }}
                      >
                        {label}
                        <small aria-hidden>{fmt(next, { weekday: 'short', day: 'numeric', month: 'short' })}</small>
                      </button>
                    )
                  })}
                  <button
                    className="fw-snz fw-pick"
                    onClick={() => {
                      setMenu(undefined)
                      edit(t)
                    }}
                  >
                    Pick a date…
                  </button>
                </div>
              )}
            </div>
          )
        })
      ) : (
        <p className="empty">{empty}</p>
      )}
    </div>
  )
}
type Mode = 'open' | 'week' | 'overdue' | 'done' | 'day'
const modes: [Mode, string][] = [
  ['open', 'Open tasks'],
  ['week', 'Next 7 days'],
  ['overdue', 'Overdue'],
  ['done', 'Completed'],
  ['day', 'Selected day'],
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
  // Phones show one week (the selected day's) so the task list starts near the top of the
  // screen; the whole month is one tap away.
  const narrow = useMedia(PHONE),
    [monthOpen, setMonthOpen] = useState(false)
  const strip = narrow && !monthOpen
  const titleId = useId()
  const grid = useRef<HTMLDivElement>(null),
    list = useRef<HTMLElement>(null),
    refocus = useRef(false)
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    grid.current?.querySelector<HTMLElement>('[data-day="' + day + '"]')?.focus()
  }, [day])
  const month = day.slice(0, 7) + '-01'
  const weekday = (d: string) => (new Date(d).getUTCDay() + 6) % 7
  const first = add(month, -weekday(month))
  const mine = (t: Task) => !field || t.field === field
  const tasks = props.farm.tasks.filter(mine).sort(byDate)
  const counts = new Map<string, { late: number; open: number; done: number }>()
  for (const t of tasks) {
    const c = counts.get(t.date) ?? { late: 0, open: 0, done: 0 }
    if (t.done) c.done++
    else if (t.date < today) c.late++
    else c.open++
    counts.set(t.date, c)
  }
  // One meaning of "next 7 days" across the app: tomorrow to a week from today, open tasks only.
  const week = upcoming(props.farm, today, 7).filter(mine)
  const lists: Record<Mode, Task[]> = {
    open: tasks.filter((t) => !t.done),
    week,
    overdue: tasks.filter((t) => !t.done && t.date < today),
    done: tasks.filter((t) => t.done).reverse(),
    day: tasks.filter((t) => t.date === day),
  }
  const filtered = lists[mode]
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
  /** Select a day and, on phones, bring its task list into view if it is below the fold. */
  function show(d: string) {
    pick(d)
    set('day')
    if (phone())
      requestAnimationFrame(() => {
        const top = list.current?.getBoundingClientRect().top ?? 0
        if (top > window.innerHeight * 0.6)
          list.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
      })
  }
  const shown = Math.floor(diff(day, first) / 7)
  const step = strip ? 7 : 0
  const label = modes.find((m) => m[0] === mode)![1]
  const empty = {
    open: 'No open tasks.',
    day: 'No tasks on ' + full(day) + '.',
    week: 'Nothing scheduled from tomorrow to ' + fmt(add(today, 7)) + '.',
    overdue: 'No overdue tasks.',
    done: 'No completed tasks yet.',
  }[mode]
  const taskList = { ...props, today, hideField: !!field }
  return (
    <div className="split calendar">
      <section className={'card pad' + (strip ? ' fw-strip' : '')}>
        <div className="between">
          <button
            className="icon fw-44"
            aria-label={strip ? 'Previous week' : 'Previous month'}
            onClick={() => pick(step ? add(day, -step) : shiftMonth(day, -1))}
          >
            <ChevronLeft aria-hidden />
          </button>
          <h2 id={titleId} className="fw-cal-title" aria-live="polite">
            {fmt(month, { month: 'long', year: 'numeric' })}
          </h2>
          <button
            className="icon fw-44"
            aria-label={strip ? 'Next week' : 'Next month'}
            onClick={() => pick(step ? add(day, step) : shiftMonth(day, 1))}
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
          {Array.from({ length: 6 }, (_, w) => w).filter((w) => !strip || w === shown).map((w) => (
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
                    onClick={() => show(d)}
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
          <button className="link fw-44" onClick={() => show(today)}>
            Today
          </button>
          {narrow && (
            <button
              className="link fw-44"
              aria-expanded={monthOpen}
              onClick={() => setMonthOpen(!monthOpen)}
            >
              {monthOpen ? 'Show week' : 'Show month'}
            </button>
          )}
          <button className="link fw-44" onClick={() => create(day)}>
            <Plus size={16} aria-hidden />
            Task for {fmt(day)}
          </button>
        </div>
      </section>
      <section className="card pad fw-callist" ref={list} aria-labelledby={titleId + 'list'}>
        <div className="fw-modes" role="group" aria-label="Show tasks">
          {modes.map(([m, l]) => (
            <button
              key={m}
              aria-pressed={mode === m}
              className={m === 'overdue' && lists.overdue.length ? 'fw-mode-late' : undefined}
              onClick={() => set(m)}
            >
              {m === 'day' ? fmt(day) : m === 'open' ? 'Open' : m === 'done' ? 'Done' : l}
              <span className="fw-mode-n">{lists[m].length}</span>
            </button>
          ))}
        </div>
        <Filter farm={props.farm} field={field} choose={choose} />
        <h3 className="spaced fw-listhead" id={titleId + 'list'}>
          {mode === 'day' ? full(day) : label}
          <span className="badge">{filtered.length}</span>
        </h3>
        {mode === 'week' && (
          <p className="muted fw-range">
            Tomorrow to {fmt(add(today, 7), { weekday: 'short', day: 'numeric', month: 'short' })}
          </p>
        )}
        {mode === 'day' ? (
          filtered.length ? (
            <Tasks {...taskList} items={filtered} />
          ) : null
        ) : (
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
              <Tasks {...taskList} items={items} />
            </div>
          ))
        )}
        {!filtered.length && (
          <div className="empty">
            <p>{empty}</p>
            {mode !== 'done' && mode !== 'overdue' && (
              <button className="secondary" onClick={() => create(mode === 'day' ? day : today)}>
                <Plus size={16} aria-hidden />
                Add a task
              </button>
            )}
          </div>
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
    <select
      className="fw-fieldfilter"
      aria-label="Filter by field"
      value={field}
      onChange={(e) => choose(e.target.value)}
    >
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
  return (e.category === 'Sale' ? '+' : e.category === 'Expense' ? MINUS : '') + money(e.amount)
}
/**
 * A balance. Negative values are red with a word: "Loss" once every season involved is closed,
 * "So far" while one is still open (costs usually come before sales).
 */
function Balance({ n, open = false }: { n: number; open?: boolean }) {
  return n < 0 ? (
    <span className="fw-neg">
      {signedMoney(n)}
      <small>{open ? 'So far' : 'Loss'}</small>
    </span>
  ) : (
    <>{signedMoney(n)}</>
  )
}
const PAGE = 60
/** "Jan", or "Jan 27" when the chart spans more than one year. */
function monthLabel(m: string, years: boolean) {
  return fmt(m + '-01', { month: 'short' }) + (years ? ' ' + m.slice(2, 4) : '')
}
function MonthChart({ entries }: { entries: Entry[] }) {
  const by = new Map<string, { sales: number; expense: number }>()
  for (const e of entries) {
    if (!e.amount || (e.category !== 'Sale' && e.category !== 'Expense')) continue
    const k = e.date.slice(0, 7)
    const v = by.get(k) ?? { sales: 0, expense: 0 }
    if (e.category === 'Sale') v.sales += e.amount
    else v.expense += e.amount
    by.set(k, v)
  }
  const keys = [...by.keys()].sort().slice(-12)
  if (keys.length < 2) return null
  const max = Math.max(1, ...keys.flatMap((k) => [by.get(k)!.sales, by.get(k)!.expense]))
  const years = keys[0].slice(0, 4) !== keys[keys.length - 1].slice(0, 4)
  const h = (n: number) => (n ? Math.max(2, Math.round((n / max) * 100)) : 0) + '%'
  return (
    <figure className="fw-chart">
      <figcaption>
        Money in and out by month
        <span className="fw-key" aria-hidden>
          <i className="fw-bar-in" /> Sales <i className="fw-bar-out" /> Expenses
        </span>
      </figcaption>
      <div className="fw-bars" aria-hidden>
        {keys.map((k) => {
          const v = by.get(k)!
          return (
            <div key={k} className="fw-bar-col">
              <div className="fw-bar-pair">
                <span className="fw-bar-in" style={{ height: h(v.sales) }} />
                <span className="fw-bar-out" style={{ height: h(v.expense) }} />
              </div>
              <small>{monthLabel(k, years)}</small>
            </div>
          )
        })}
      </div>
      {/* A table ignores width: 1px, so the wrapper keeps it from widening the page. */}
      <div className="fw-sr">
        <table>
          <caption>Money in and out by month</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Sales</th>
              <th scope="col">Expenses</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const v = by.get(k)!
              return (
                <tr key={k}>
                  <th scope="row">{fmt(k + '-01', { month: 'long', year: 'numeric' })}</th>
                  <td>{money(v.sales)}</td>
                  <td>{money(v.expense)}</td>
                  <td>{signedMoney(Math.round((v.sales - v.expense) * 100) / 100)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
function CostBreakdown({ entries }: { entries: Entry[] }) {
  const parts = expenseBreakdown(entries).filter((p) => p.amount > 0)
  const total = parts.reduce((s, p) => s + p.amount, 0)
  if (!total) return null
  const untyped = parts.length === 1 && parts[0].sub === 'Other'
  return (
    <figure className="fw-chart">
      <figcaption>Where the money went</figcaption>
      {untyped ? (
        <p className="muted fw-chart-note">
          Choose an expense type when you log a cost to see what your money is spent on.
        </p>
      ) : (
        <ul className="fw-break">
          {parts.map((p) => {
            const pct = Math.round((p.amount / total) * 100)
            return (
              <li key={p.sub}>
                <span className="fw-break-label">{p.sub}</span>
                <span className="fw-break-val">
                  {money(p.amount)} <small>· {pct < 1 ? '<1' : pct}%</small>
                </span>
                <span className="fw-break-bar" aria-hidden>
                  <i style={{ width: Math.max(1, pct) + '%' }} />
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </figure>
  )
}
export function Records({
  farm,
  edit,
  field: initial = '',
  create,
}: {
  farm: Farm
  edit: (e: Entry) => void
  /** Optional initial field filter (field id). */
  field?: string
  /** Opens Log activity; used by the empty state. */
  create?: () => void
}) {
  const [field, choose] = useState(initial)
  useEffect(() => choose(initial), [initial])
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [period, setPeriod] = useState<Period>('all')
  const [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  // While printing, every filtered row is rendered, not just the first page.
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  function print() {
    flushSync(() => setPrinting(true))
    window.print()
  }
  const panelId = useId()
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
  const fields = new Map(farm.fields.map((f) => [f.id, f]))
  const q = query.trim().toLowerCase()
  const haystack = (e: Entry) => {
    const f = fields.get(e.field)
    return [
      e.note,
      f?.name,
      f?.crop,
      e.category,
      e.sub,
      e.amount ? String(e.amount) + ' ' + num(e.amount) : '',
      e.kg ? num(e.kg) + ' kg' : '',
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
  }
  const entries = farm.entries
    .filter(
      (e) =>
        (!field || e.field === field) &&
        (!category || e.category === category) &&
        (!start || e.date >= start) &&
        (!end || e.date <= end) &&
        (!q || haystack(e).includes(q)),
    )
    .sort((a, b) => byDate(b, a))
  const sum = totals(entries)
  // "So far" rather than "Loss" while any season in these records is still open.
  const open = entries.some((e) => fields.get(e.field)?.closed === false)
  const panelFilters = [field, category, period !== 'all'].filter(Boolean).length
  const active = panelFilters + (q ? 1 : 0)
  const clear = () => {
    choose('')
    setCategory('')
    setQuery('')
    setPeriod('all')
    setFrom('')
    setTo('')
  }
  const shown = printing ? entries : entries.slice(0, limit)
  const months: [string, Entry[]][] = []
  for (const e of shown) {
    const last = months[months.length - 1]
    if (last && last[0] === e.date.slice(0, 7)) last[1].push(e)
    else months.push([e.date.slice(0, 7), [e]])
  }
  // Month totals cover the whole month, not just the rows shown so far.
  const monthTotals = new Map<string, Entry[]>()
  for (const e of entries) {
    const k = e.date.slice(0, 7)
    const list = monthTotals.get(k)
    if (list) list.push(e)
    else monthTotals.set(k, [e])
  }
  function exportCsv() {
    downloadFile(
      safeFilename(farm.name) + '-records-' + todayNG() + '.csv',
      entriesCsv(farm, entries),
      'text/csv;charset=utf-8',
    )
  }
  const showCharts = !category || category === 'Sale' || category === 'Expense'
  const filterText = [
    q && 'search “' + query.trim() + '”',
    category && category,
    field && (fields.get(field)?.name ?? 'Unknown field'),
    period === 'custom'
      ? (from ? 'from ' + full(from) : '') + (from && to ? ' ' : '') + (to ? 'to ' + full(to) : '') || ''
      : period !== 'all' && periods.find((p) => p[0] === period)![1],
  ].filter(Boolean)
  return (
    <div className="fw-records">
      <div className="fw-print-head">
        <p className="fw-print-farm">{farm.name}</p>
        <h2>Records</h2>
        <p>
          {filterText.length ? 'Filtered by ' + filterText.join(', ') : 'All records'} ·{' '}
          {plural(entries.length, 'record')}
        </p>
        <p>Printed {fmt(todayNG(), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </div>
      <section className="card pad">
        <div className="between fw-rechead fw-toolbar">
          <h2>Activity log</h2>
          <div className="fw-tools">
            <button
              className="secondary fw-csv"
              onClick={exportCsv}
              disabled={!entries.length}
              title={'Download ' + plural(entries.length, 'record') + ' as a spreadsheet file'}
            >
              <Download size={16} aria-hidden />
              Export CSV
            </button>
            <button className="secondary fw-print" onClick={print} disabled={!entries.length}>
              <Printer size={16} aria-hidden />
              Print
            </button>
          </div>
        </div>
        <div className="fw-filters" role="search" aria-label="Filter records">
          <div className="fw-search">
            <Search size={17} aria-hidden />
            <input
              type="search"
              aria-label="Search records"
              placeholder="Search notes, fields, amounts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            className="secondary fw-filter-btn"
            aria-expanded={filtersOpen}
            aria-controls={panelId}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={16} aria-hidden />
            Filters
            {panelFilters > 0 && <span className="badge">{panelFilters}</span>}
          </button>
          <div id={panelId} className={'fw-filter-panel' + (filtersOpen ? ' fw-shown' : '')}>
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
              className="fw-period"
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
          {!category && (
            <div>
              <small>Cash balance</small>
              <h3>
                <Balance n={sum.balance} open={open} />
              </h3>
            </div>
          )}
          <div>
            <small>Harvested</small>
            <h3>{num(sum.kg) + ' kg'}</h3>
          </div>
          {sum.pricePerKg != null && (!category || category === 'Sale') && (
            <div>
              <small>Price per kg sold</small>
              <h3>{perKg(sum.pricePerKg)}</h3>
            </div>
          )}
        </div>
        {showCharts && entries.length > 0 && (
          <div className="fw-charts">
            <MonthChart entries={entries} />
            {(!category || category === 'Expense') && <CostBreakdown entries={entries} />}
          </div>
        )}
        {months.map(([m, list]) => {
          const t = totals(monthTotals.get(m) ?? list)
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
                  {!category && (t.sales || t.expense) ? ' · net ' : ''}
                  {!category && (t.sales || t.expense) ? <Balance n={t.balance} open={open} /> : null}
                </small>
              </h3>
              {list.map((e) => {
                const Icon = categoryIcons[e.category] ?? ClipboardList
                const amt = amountText(e)
                const f = fields.get(e.field)
                return (
                  <button key={e.id} className="record fw-rec" onClick={() => edit(e)}>
                    <span className={'fw-cat fw-cat-' + e.category} aria-hidden>
                      <Icon size={19} />
                    </span>
                    <div>
                      <strong>
                        {e.category === 'Expense' && e.sub ? e.sub : e.category}
                        {e.category === 'Expense' && e.sub && <span className="fw-sr"> expense</span>}
                      </strong>
                      <small>
                        {f?.name ?? 'Unknown field'} · {full(e.date)}
                      </small>
                      {e.note && <small className="fw-recnote">{e.note}</small>}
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
        {entries.length > shown.length && (
          <div className="fw-more">
            <button className="secondary" onClick={() => setLimit(limit + PAGE)}>
              Show more records
            </button>
            <small className="muted">
              Showing {shown.length} of {entries.length}
            </small>
          </div>
        )}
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
              <>
                <p>
                  No records yet. Log expenses, sales, harvests and observations to see where your
                  money goes and what each field yields.
                </p>
                {create && (
                  <button className="primary" onClick={create}>
                    <Plus size={17} aria-hidden />
                    Log your first activity
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </section>
      {farm.fields.length > 0 && farm.entries.length > 0 && (
        <section className="card pad fw-byfield">
          <h2>By field</h2>
          <p className="muted">
            All-time totals for each field. kg/ha is harvested weight per hectare; cost/kg is costs
            divided by the weight harvested.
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
                <th scope="col">Cost/kg</th>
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
                      <Balance n={s.balance} open={!f.closed} />
                    </td>
                    <td data-label="Harvested">{num(s.kg)} kg</td>
                    <td data-label="kg/ha">{s.kg ? fixed(s.yieldPerHa, 1) : '–'}</td>
                    <td data-label="Cost/kg">{s.costPerKg != null ? perKg(s.costPerKg) : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
export function Source({ crop }: { crop: Crop }) {
  return (
    <a href={crops[crop].url} target="_blank" rel="noreferrer">
      {crops[crop].source} ↗
    </a>
  )
}
export function Guidance({
  f,
  today,
  sample,
  openGuide,
}: {
  f: Field
  today: string
  sample: boolean
  /** Opens the Guides page at a guide id, e.g. 'crop-maize'. */
  openGuide?: (topic: string) => void
}) {
  const w = useWeather(f.location, today, sample)
  const { target, stage, age } = growth(f, today)
  const crop = crops[f.crop]
  const harvestSoon = !f.closed && age >= f.days - 7
  const growing = !f.closed && age >= 0 && age < f.days - 7
  const [lo, hi] = crop.range
  return (
    <>
      <div className="banner" style={photo(f.crop, 'linear-gradient(90deg,#0b261de6,transparent)')}>
        <h2>
          {f.crop} {f.variety && '· ' + f.variety}
        </h2>
        {num(f.area)} ha · {f.water} · {f.soil} soil
        <br />
        {f.location.label}
      </div>
      <div className="stats">
        <div>
          <small>Planting</small>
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
          {f.closed
            ? 'Season complete'
            : age < 0
              ? 'Before planting'
              : harvestSoon
                ? 'Harvest check'
                : 'Field conditions'}
        </b>
        <p>
          {f.closed
            ? 'This season is marked harvested. Its records stay on the Records page. Reopen the field if it was marked by mistake.'
            : age < 0
              ? plantingAdvice(f)
              : harvestSoon
                ? crop.harvest + ' ' + weatherTip(w.data)
                : weatherTip(w.data)}
        </p>
        {sample && !f.closed && <small>Sample weather · Demo farm</small>}
      </div>
      {!f.closed && (
        <details>
          <summary>Local forecast</summary>
          <ForecastPanel w={w} p={f.location} />
        </details>
      )}
      <details open={growing}>
        <summary>Crop plan</summary>
        {age >= 0 && (
          <p>
            <b>Planting</b> · {plantingAdvice(f)}
          </p>
        )}
        <p>
          <b>Maturity</b> · You entered {f.days} days. Common varieties take about {lo}–{hi} days;
          use your seed supplier’s figure.
        </p>
        <p>
          <b>Feeding</b> · {crop.feed}
        </p>
        <p>
          <b>Scouting</b> · {crop.scout}
        </p>
        <p>
          <b>Harvest</b> · {crop.harvest}
        </p>
        <p>
          <b>Storage</b> · {crop.store}
        </p>
        <div className="fw-guidelinks">
          {openGuide && (
            <button className="link fw-44" onClick={() => openGuide(cropGuideId(f.crop))}>
              <BookOpen size={16} aria-hidden />
              Read the {f.crop} guide
            </button>
          )}
          {openGuide && !f.closed && (
            <button className="link fw-44" onClick={() => openGuide('pests-scouting')}>
              <Bug size={16} aria-hidden />
              How to scout a field
            </button>
          )}
          <Source crop={f.crop} />
        </div>
      </details>
    </>
  )
}

/* ---------------------------------------------------------------- Guides */

type Item = {
  id: string
  topic: Topic
  title: string
  summary: string
  text: string
  crop?: Crop
  guide?: GuideData
  mine?: boolean
}
const monthList = (ms: number[]) => {
  // Group consecutive months: [3,4,8] -> "March–April, August".
  const runs: number[][] = []
  for (const m of [...ms].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1]
    if (last && last[last.length - 1] === m - 1) last.push(m)
    else runs.push([m])
  }
  return runs
    .map((r) => monthNames[r[0] - 1] + (r.length > 1 ? '–' + monthNames[r[r.length - 1] - 1] : ''))
    .join(', ')
}
const toBand = (region: string): Band =>
  (bands.find((b) => b.id === region)?.id ?? 'central') as Band

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => (
        <div key={i} className="fw-block">
          {b.h && <h4>{b.h}</h4>}
          {b.p && <p>{b.p}</p>}
          {b.list && (
            <ul>
              {b.list.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          )}
          {b.terms && (
            <dl className="fw-glossary">
              {b.terms.map(([term, text]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          )}
          {b.warn && (
            <p className="fw-warn" role="note">
              <TriangleAlert size={17} aria-hidden />
              <span>{b.warn}</span>
            </p>
          )}
        </div>
      ))}
    </>
  )
}

function SeasonTable({ band, setBand, today }: { band: Band; setBand: (b: Band) => void; today: string }) {
  const now = +today.slice(5, 7)
  const info = bands.find((b) => b.id === band)!
  const notes = cropNames.filter((c) => cropNotes[c].calendar[band].note)
  return (
    <div className="fw-season">
      <div className="fw-chips" role="group" aria-label="Region">
        {bands.map((b) => (
          <button key={b.id} aria-pressed={band === b.id} onClick={() => setBand(b.id)}>
            {b.label}
          </button>
        ))}
      </div>
      <p className="muted fw-season-hint">{info.hint}.</p>
      <div className="fw-scroll" role="region" aria-label="Planting calendar table" tabIndex={0}>
        <table className="fw-cal">
          <caption className="fw-sr">
            Sowing and harvest months in the {info.label} region. A broad planning guide; confirm locally.
          </caption>
          <thead>
            <tr>
              <th scope="col">Crop</th>
              {monthNames.map((m, i) => (
                <th key={m} scope="col" className={i + 1 === now ? 'fw-now' : undefined}>
                  <span aria-hidden>{m[0]}</span>
                  <span className="fw-sr">{m}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cropNames.map((c) => {
              const m = cropNotes[c].calendar[band]
              return (
                <tr key={c}>
                  <th scope="row">{c}</th>
                  {m.sow.length ? (
                    monthNames.map((name, i) => {
                      const sow = m.sow.includes(i + 1),
                        cut = m.harvest.includes(i + 1)
                      return (
                        <td key={name} className={i + 1 === now ? 'fw-now' : undefined}>
                          {sow && <i className="fw-sow" aria-hidden />}
                          {cut && <i className="fw-cut" aria-hidden />}
                          {(sow || cut) && (
                            <span className="fw-sr">
                              {sow && cut ? 'Sow and harvest' : sow ? 'Sow' : 'Harvest'}
                            </span>
                          )}
                        </td>
                      )
                    })
                  ) : (
                    <td colSpan={12} className="fw-cal-none">
                      Not commonly grown
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="fw-legend fw-cal-key" aria-hidden>
        <span>
          <i className="fw-sow" /> Sow
        </span>
        <span>
          <i className="fw-cut" /> Harvest
        </span>
        <span>
          <i className="fw-nowkey" /> This month
        </span>
      </p>
      {notes.length > 0 && (
        <ul className="fw-cal-notes">
          {notes.map((c) => (
            <li key={c}>
              <b>{c}:</b> {cropNotes[c].calendar[band].note}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CropGuide({ c, band, link }: { c: Crop; band: Band; link: (id: string) => ReactNode }) {
  const crop = crops[c],
    n = cropNotes[c]
  const [lo, hi] = crop.range
  return (
    <>
      <div className="fw-guide-photo" style={photo(c, 'linear-gradient(90deg,#0b261dd9,#0b261d33)')}>
        <b>{c}</b>
        <span>
          {n.group} · about {lo}–{hi} days
        </span>
      </div>
      <p>{n.intro}</p>
      <h4>Land and planting</h4>
      <p>{n.land}</p>
      <p>{crop.plant}</p>
      <p>{n.spacing}</p>
      <h4>Weeds</h4>
      <p>{n.weeds}</p>
      <h4>Feeding</h4>
      <p>{crop.feed} Confirm rates with a soil test and an extension worker.</p>
      <h4>Pests and disease to watch</h4>
      <p>{crop.scout}</p>
      <h4>Harvest</h4>
      <p>{crop.harvest}</p>
      <h4>After harvest and storage</h4>
      <p>{crop.store}</p>
      <h4>Common mistakes</h4>
      <ul>
        {n.mistakes.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <h4>When to plant</h4>
      <ul>
        {bands.map((b) => {
          const m = n.calendar[b.id]
          return (
            <li key={b.id} className={b.id === band ? 'fw-here' : undefined}>
              <b>{b.label}</b>
              {b.id === band ? ' (your area)' : ''}:{' '}
              {m.sow.length ? 'sow ' + monthList(m.sow) : 'not commonly grown'}
              {m.harvest.length ? '; harvest ' + monthList(m.harvest) : ''}
              {m.note ? '. ' + m.note : '.'}
            </li>
          )
        })}
      </ul>
      <p className="muted">
        A broad guide only. Confirm planting dates and varieties with your extension service.
      </p>
      <div className="fw-guidelinks">
        {link('season-calendar')}
        {(n.related ?? []).map((r) => link(r))}
        <Source crop={c} />
      </div>
    </>
  )
}

export function Guides({ farm, today, topic }: { farm: Farm; today: string; topic?: string }) {
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState<Topic | ''>('')
  const [open, setOpen] = useState<Set<string>>(() => new Set(topic ? [topic] : []))
  const [band, setBand] = useState<Band>(() => toBand(seasonal(farm.location).region))
  const grown = new Set(farm.fields.map((f) => f.crop))
  const items: Item[] = [
    ...[...cropNames]
      .sort((a, b) => Number(grown.has(b)) - Number(grown.has(a)))
      .map((c) => {
        const n = cropNotes[c],
          crop = crops[c]
        return {
          id: cropGuideId(c),
          topic: 'crops' as Topic,
          title: c,
          summary: n.group + ' · ' + n.intro.split('. ')[0].replace(/\.$/, '') + '.',
          text: [
            c,
            n.group,
            n.intro,
            n.land,
            n.spacing,
            n.weeds,
            ...n.mistakes,
            crop.plant,
            crop.feed,
            crop.scout,
            crop.harvest,
            crop.store,
          ]
            .join(' ')
            .toLowerCase(),
          crop: c,
          mine: grown.has(c),
        }
      }),
    ...guides.map((g) => ({
      id: g.id,
      topic: g.topic,
      title: g.title,
      summary: g.summary,
      text: guideText(g),
      guide: g,
    })),
  ]
  const titles = new Map(items.map((i) => [i.id, i.title]))
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = items.filter(
    (i) => (!only || i.topic === only) && words.every((w) => i.text.includes(w)),
  )

  function reveal(id: string) {
    requestAnimationFrame(() => {
      const el = document.getElementById(id)
      if (!el) return
      el.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
      el.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true })
    })
  }
  function jump(id: string) {
    setQuery('')
    setOnly('')
    setOpen((s) => new Set(s).add(id))
    reveal(id)
  }
  useEffect(() => {
    if (topic) jump(topic)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic])
  const link = (id: string) =>
    titles.has(id) ? (
      <button key={id} className="link fw-44" onClick={() => jump(id)}>
        <ArrowRight size={15} aria-hidden />
        {titles.get(id)}
      </button>
    ) : null
  const toggle = (id: string, isOpen: boolean) =>
    setOpen((s) => {
      if (s.has(id) === isOpen) return s
      const next = new Set(s)
      if (isOpen) next.add(id)
      else next.delete(id)
      return next
    })

  return (
    <div className="fw-guides">
      <section className="card pad fw-guidebar" aria-label="Find a guide">
        <div className="fw-search">
          <Search size={17} aria-hidden />
          <input
            type="search"
            aria-label="Search guides"
            placeholder="Search guides, e.g. armyworm, drying, backup"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="fw-chips" role="group" aria-label="Topic">
          <button aria-pressed={!only} onClick={() => setOnly('')}>
            All
          </button>
          {topics.map((t) => (
            <button key={t.id} aria-pressed={only === t.id} onClick={() => setOnly(only === t.id ? '' : t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="muted fw-guide-note" role="status">
          {words.length || only
            ? plural(shown.length, 'guide') + (shown.length === 1 ? ' matches.' : ' match.')
            : 'Planning guidance to read offline. Check plants in the field and confirm with your extension service before acting.'}
        </p>
      </section>
      <div className="fw-guide-main">
        {topics.map((t) => {
          const list = shown.filter((i) => i.topic === t.id)
          if (!list.length) return null
          return (
            <section key={t.id} className="card pad prose fw-topic" aria-labelledby={'topic-' + t.id}>
              <h2 id={'topic-' + t.id}>
                {t.id === 'start' ? <Lightbulb size={22} aria-hidden /> : <BookOpen size={22} aria-hidden />}
                {t.label}
              </h2>
              {list.map((i) => (
                <details
                  key={i.id}
                  id={i.id}
                  className="fw-guide"
                  open={open.has(i.id)}
                  onToggle={(e) => toggle(i.id, e.currentTarget.open)}
                >
                  <summary>
                    <h3>
                      {i.title}
                      {i.mine && <span className="badge">On your farm</span>}
                    </h3>
                    <small>{i.summary}</small>
                  </summary>
                  <div className="fw-guide-body">
                    {i.crop ? (
                      <CropGuide c={i.crop} band={band} link={link} />
                    ) : (
                      i.guide && (
                        <>
                          <Blocks blocks={i.guide.blocks} />
                          {i.id === 'season-calendar' && (
                            <SeasonTable band={band} setBand={setBand} today={today} />
                          )}
                          {!!(i.guide.related?.length || i.guide.sources?.length) && (
                            <div className="fw-guidelinks">
                              {(i.guide.related ?? []).map((r) => link(r))}
                              {(i.guide.sources ?? []).map((s) => (
                                <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                                  {s.label} ↗
                                </a>
                              ))}
                            </div>
                          )}
                        </>
                      )
                    )}
                  </div>
                </details>
              ))}
            </section>
          )
        })}
        {!shown.length && (
          <div className="card empty">
            <p>No guides match “{query.trim()}”.</p>
            <button
              className="secondary"
              onClick={() => {
                setQuery('')
                setOnly('')
              }}
            >
              Show all guides
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
