import { useState } from 'react'
import {
  Sprout,
  Droplets,
  Bug,
  Wheat,
  Leaf,
  ClipboardList,
  Check,
  CalendarDays,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowRight,
  BookOpen,
  NotebookPen,
} from 'lucide-react'
import {
  growth,
  fmt,
  byDate,
  full,
  add,
  num,
  money,
  crops,
  plantingAdvice,
  type Farm,
  type Field,
  type Task,
  type Crop,
  type Entry,
} from './model'
import { weatherTip, useWeather, ForecastPanel } from './weather'

export function FieldCard({
  field: f,
  today,
  open,
}: {
  field: Field
  today: string
  open: () => void
}) {
  const { stage, pct, age, target } = growth(f, today)
  return (
    <button onClick={open} className="card field">
      <div
        className="photo"
        style={{
          backgroundImage:
            'linear-gradient(0deg,rgba(6,23,12,.77),transparent 75%), url(/' + f.crop + '.webp)',
        }}
      >
        <span className="jump">
          <ArrowUpRight size={18} />
        </span>
        <div>
          <h3>{f.name}</h3>
          <span>
            {f.crop} <i>•</i> {num(f.area)} ha
          </span>
        </div>
      </div>
      <div className="fieldbody">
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
        <div className="track">
          <div style={{ width: (f.closed ? 100 : pct) + '%' }} />
        </div>
        <div className="between harvest">
          <span>
            <CalendarDays size={16} />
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
export type TaskProps = { farm: Farm; toggle: (t: Task) => void; edit: (t: Task) => void }
export function Tasks({
  farm,
  toggle,
  edit,
  items,
  dates = false,
  empty = 'No tasks scheduled.',
}: TaskProps & { items: Task[]; dates?: boolean; empty?: string }) {
  return (
    <div className="tasks">
      {items.length ? (
        items.map((t) => {
          const f = farm.fields.find((x) => x.id === t.field)!,
            Icon = taskIcons[t.kind]
          return (
            <div key={t.id} className={'task ' + (t.done ? 'done' : '')}>
              <button onClick={() => edit(t)}>
                <span className={'tile ' + t.kind}>
                  <Icon size={21} />
                </span>
                <div>
                  <strong>{t.title}</strong>
                  <small>
                    {f.name} · {dates ? full(t.date) : f.crop}
                  </small>
                </div>
              </button>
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
export function Calendar({
  today,
  create,
  ...props
}: TaskProps & { today: string; create: (date: string) => void }) {
  const [day, pick] = useState(today),
    [mode, set] = useState('All dates'),
    [field, choose] = useState('')
  const month = day.slice(0, 7) + '-01'
  const shift = (n: number) => {
    const d = new Date(month)
    d.setUTCMonth(d.getUTCMonth() + n)
    return d.toISOString().slice(0, 10)
  }
  const first = add(month, -((new Date(month).getUTCDay() + 6) % 7))
  const tasks = props.farm.tasks.filter((t) => !field || t.field === field).sort(byDate)
  const filtered = tasks.filter((t) =>
    mode === 'Selected day'
      ? t.date === day
      : mode === 'Completed'
        ? t.done
        : mode === 'Overdue'
          ? !t.done && t.date < today
          : !t.done,
  )
  return (
    <div className="split calendar">
      <section className="card pad">
        <div className="between">
          <button className="icon" aria-label="Previous month" onClick={() => pick(shift(-1))}>
            <ChevronLeft />
          </button>
          <h3>{fmt(month, { month: 'long', year: 'numeric' })}</h3>
          <button className="icon" aria-label="Next month" onClick={() => pick(shift(1))}>
            <ChevronRight />
          </button>
        </div>
        <div className="month">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <b key={i}>{d}</b>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const d = add(first, i),
              events = tasks.filter((t) => t.date === d)
            return (
              <button
                key={d}
                aria-label={full(d)}
                onClick={() => {
                  pick(d)
                  set('Selected day')
                }}
                className={[
                  month.slice(0, 7) !== d.slice(0, 7) ? 'faded' : '',
                  d === today ? 'now' : '',
                  day === d ? 'active' : '',
                ].join(' ')}
              >
                {+d.slice(-2)}
                {events.length > 0 && (
                  <em className={events.every((t) => t.done) ? 'complete' : ''} />
                )}
              </button>
            )
          })}
        </div>
        <div className="between">
          <button
            className="link"
            onClick={() => {
              pick(today)
              set('Selected day')
            }}
          >
            Today
          </button>
          <button className="link" onClick={() => create(day)}>
            <Plus size={16} />
            Task for {fmt(day)}
          </button>
        </div>
      </section>
      <section className="card pad">
        <div className="two">
          <select aria-label="Task dates" value={mode} onChange={(e) => set(e.target.value)}>
            {['All dates', 'Selected day', 'Overdue', 'Completed'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <Filter farm={props.farm} field={field} choose={choose} />
        </div>
        <h3 className="spaced">
          {mode === 'Selected day' ? full(day) : mode === 'All dates' ? 'Open tasks' : mode}
        </h3>
        <Tasks {...props} items={filtered} dates />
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
export function Records({ farm, edit }: { farm: Farm; edit: (e: Entry) => void }) {
  const [field, choose] = useState('')
  const entries = farm.entries
    .filter((e) => !field || e.field === field)
    .sort((a, b) => byDate(b, a))
  const expense = entries.reduce((n, e) => (e.category === 'Expense' ? n + e.amount : n), 0)
  const sales = entries.reduce((n, e) => (e.category === 'Sale' ? n + e.amount : n), 0)
  const weight = entries.reduce((n, e) => n + e.kg, 0)
  return (
    <section className="card pad">
      <div className="between">
        <h2>Activity log</h2>
        <div className="filter">
          <Filter farm={farm} field={field} choose={choose} />
        </div>
      </div>
      <div className="stats">
        {[
          ['Total sales', money(sales)],
          ['Expenses', money(expense)],
          ['Cash balance', money(sales - expense)],
          ['Harvested', num(weight) + ' kg'],
        ].map(([a, b]) => (
          <div key={a}>
            <small>{a}</small>
            <h3>{b}</h3>
          </div>
        ))}
      </div>
      {entries.map((e) => (
        <button key={e.id} className="record" onClick={() => edit(e)}>
          <NotebookPen size={19} />
          <div>
            <strong>
              {e.category} · {farm.fields.find((f) => f.id === e.field)?.name}
            </strong>
            <small>
              {full(e.date)} {e.note && '· ' + e.note}
            </small>
          </div>
          <b>{e.amount ? money(e.amount) : e.kg ? num(e.kg) + ' kg' : ''}</b>
          <ChevronRight size={18} />
        </button>
      ))}
      {!entries.length && (
        <p className="empty">Log an expense, sale, observation or harvest to start your records.</p>
      )}
    </section>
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
        <BookOpen size={22} /> Planning guidance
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
    </section>
  )
}
