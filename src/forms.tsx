import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X, LocateFixed, Trash2 } from 'lucide-react'
import {
  cities,
  place,
  uid,
  crops,
  cropNames,
  schedule,
  plantingAdvice,
  add,
  full,
  kinds,
  categories,
  num,
  totalProduct,
  todayNG,
  type Place,
  type Field,
  type Task,
  type Farm,
  type Entry,
  type Crop,
} from './model'

let restoreTo: HTMLElement | null = null

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
/** Plain-language reason a control failed native validation. */
function describe(el: Control) {
  const label =
    (el.closest('label')?.firstChild?.textContent || el.getAttribute('aria-label') || 'This field')
      .trim()
      .replace(/\s*\(optional\)$/, '')
  const v = el.validity
  const reason = v.valueMissing
    ? el instanceof HTMLSelectElement
      ? 'choose an option'
      : 'this is required'
    : v.patternMismatch
      ? 'enter some text, not just spaces'
      : v.rangeUnderflow
        ? el.type === 'date'
          ? 'use a date on or after ' + (el as HTMLInputElement).min
          : 'must be at least ' + (el as HTMLInputElement).min
        : v.rangeOverflow
          ? el.type === 'date'
            ? 'use a date on or before ' + (el as HTMLInputElement).max
            : 'must be at most ' + (el as HTMLInputElement).max
          : v.stepMismatch
            ? 'use at most two decimal places'
            : v.badInput || v.typeMismatch
              ? 'enter a valid ' + (el.type === 'date' ? 'date' : 'number')
              : el.validationMessage
  return label + ': ' + reason
}
/**
 * Inline feedback for native constraint validation: marks invalid controls with aria-invalid
 * and shows the first problem next to the submit button (announced to screen readers).
 */
function useValidation() {
  const [message, setMessage] = useState('')
  const batch = useRef<string[] | null>(null)
  const form = {
    onInvalidCapture: (e: FormEvent) => {
      const el = e.target as Control
      el.setAttribute('aria-invalid', 'true')
      if (!batch.current) {
        batch.current = []
        queueMicrotask(() => {
          const list = batch.current || []
          batch.current = null
          setMessage(list[0] + (list.length > 1 ? ' (and ' + (list.length - 1) + ' more)' : ''))
        })
      }
      batch.current.push(describe(el))
    },
    onInputCapture: (e: FormEvent) => {
      const el = e.target as Control
      if (el.getAttribute('aria-invalid') && el.validity?.valid) {
        el.removeAttribute('aria-invalid')
        if (!e.currentTarget.querySelector('[aria-invalid="true"]')) setMessage('')
      }
    },
  }
  const feedback = message ? (
    <p className="formError" role="alert">
      {message}
    </p>
  ) : null
  return { form, feedback }
}

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    // When one panel replaces another, keep returning focus to the control that opened the first.
    const active = document.activeElement
    const opener =
      restoreTo ?? (active instanceof HTMLElement && active !== document.body ? active : null)
    restoreTo = null
    dialog.showModal()
    dialog
      .querySelector<HTMLElement>(
        'form input:not([type=hidden]):not([type=checkbox]):not(.file), form select, form textarea',
      )
      ?.focus()
    return () => {
      dialog.close()
      restoreTo = opener
      setTimeout(() => {
        if (restoreTo !== opener) return // another panel opened and took over
        restoreTo = null
        if (document.querySelector('dialog[open]')) return
        const target = opener?.isConnected
          ? opener
          : document.querySelector<HTMLElement>('main h1')
        target?.focus()
      })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inside">
        <div className="modalHead between">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function LocationInputs({ value, onChange }: { value: Place; onChange: (v: Place) => void }) {
  const [custom, setCustom] = useState(
    !cities.some(([n, a, b]) => value.label === n && a === value.lat && b === value.lon),
  )
  const [status, set] = useState('')
  function gps() {
    if (!navigator.geolocation) return set('GPS unavailable. Enter coordinates manually.')
    set('Locating…')
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (c.latitude < 4 || c.latitude > 14 || c.longitude < 2.5 || c.longitude > 15)
          return set('Outside the supported Nigerian coordinate range.')
        setCustom(true)
        set('')
        onChange({
          label: 'My location',
          lat: +c.latitude.toFixed(4),
          lon: +c.longitude.toFixed(4),
        })
      },
      () => set('Location unavailable. Choose a town or enter coordinates.'),
      { timeout: 10000 },
    )
  }
  return (
    <div className="stack">
      <div className="between">
        <strong>Location</strong>
        <button className="link" type="button" onClick={gps}>
          <LocateFixed size={16} /> Use GPS
        </button>
      </div>
      <select
        aria-label="Location"
        value={custom ? 'custom' : value.label}
        onChange={(e) => {
          const city = cities.find((c) => c[0] === e.target.value)
          setCustom(!city)
          set('')
          if (city) onChange(place(city))
        }}
      >
        {cities.map(([c]) => (
          <option key={c}>{c}</option>
        ))}
        <option value="custom">Custom coordinates</option>
      </select>
      {custom && (
        <>
          <label>
            Location name
            <input
              required
              pattern=".*\S.*"
              maxLength={60}
              value={value.label}
              onChange={(e) => onChange({ ...value, label: e.target.value })}
            />
          </label>
          <div className="two">
            {(['lat', 'lon'] as const).map((k) => (
              <label key={k}>
                {k === 'lat' ? 'Latitude' : 'Longitude'}
                <input
                  type="number"
                  required
                  step="any"
                  min={k === 'lat' ? 4 : 2.5}
                  max={k === 'lat' ? 14 : 15}
                  value={value[k] || ''}
                  onChange={(e) => onChange({ ...value, [k]: +e.target.value })}
                />
              </label>
            ))}
          </div>
        </>
      )}
      <small>
        {status || 'Forecasts use these coordinates. Town coordinates are approximate.'}
      </small>
    </div>
  )
}
export function FarmForm({ farm, save }: { farm?: Farm; save: (f: Farm) => unknown }) {
  const [location, set] = useState(farm?.location || place(cities[0]))
  const v = useValidation()
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        const name = String(new FormData(e.currentTarget).get('name')).trim()
        save({
          ...(farm || { id: uid(), fields: [], tasks: [], entries: [] }),
          name,
          location,
          demo: false,
        })
      }}
    >
      <label>
        Farm name
        <input
          name="name"
          required
          maxLength={50}
          pattern=".*\S.*"
          defaultValue={farm?.name}
          placeholder="e.g. Bello Farms"
        />
      </label>
      <LocationInputs value={location} onChange={set} />
      <small>
        {farm ? 'Changing the dashboard location leaves field locations unchanged. ' : ''}
        Coordinates are sent to the weather provider. Farm records stay in this browser.
      </small>
      {v.feedback}
      <button className="primary">{farm ? 'Save settings' : 'Create farm'}</button>
    </form>
  )
}
export function FieldForm({
  farm,
  current,
  today,
  save,
}: {
  farm: Farm
  current?: Field
  today: string
  save: (f: Farm) => boolean | void
}) {
  const v = useValidation()
  const [f, set] = useState<Field>(
    () =>
      current || {
        id: uid(),
        name: '',
        crop: 'Maize',
        variety: '',
        area: 0,
        soil: 'Unknown',
        start: today,
        water: 'Rainfed',
        days: 105,
        location: farm.location,
        closed: false,
      },
  )
  const patch = (p: Partial<Field>) => set({ ...f, ...p })
  const [plan, enable] = useState(true)
  const changePlan =
    !current ||
    ['days', 'start', 'crop', 'location', 'soil', 'water'].some(
      (k) => JSON.stringify(f[k as keyof Field]) !== JSON.stringify(current[k as keyof Field]),
    )
  function submit() {
    let tasks = farm.tasks
    if (changePlan && plan) {
      const generated = schedule(f)
      tasks = tasks.filter((t) => t.done || !generated.some((g) => g.id === t.id))
      tasks = tasks.concat(
        generated.filter((t) => t.date >= today && !tasks.some((a) => a.id === t.id)),
      )
    }
    save({
      ...farm,
      tasks,
      fields: current ? farm.fields.map((a) => (a.id === f.id ? f : a)) : [f, ...farm.fields],
    })
  }
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="two">
        <label>
          Field name
          <input
            required
            maxLength={50}
            pattern=".*\S.*"
            placeholder="e.g. West Plot"
            value={f.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          Area (ha)
          <input
            type="number"
            required
            step="0.01"
            min="0.01"
            max="100000"
            placeholder="Hectares"
            value={f.area || ''}
            onChange={(e) => patch({ area: +e.target.value })}
          />
        </label>
      </div>
      <div className="two">
        <label>
          Crop
          <select
            value={f.crop}
            onChange={(e) => {
              const crop = e.target.value as Crop
              patch({ crop, days: crops[crop].days })
            }}
          >
            {cropNames.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Variety (optional)
          <input
            maxLength={60}
            value={f.variety}
            onChange={(e) => patch({ variety: e.target.value })}
          />
        </label>
      </div>
      <div className="two">
        <label>
          Planting or sowing date
          <input
            type="date"
            min="2000-01-01"
            max="2099-12-31"
            required
            value={f.start}
            onChange={(e) => patch({ start: e.target.value })}
          />
        </label>
        <label>
          Days to maturity
          <input
            type="number"
            required
            min={30}
            max={730}
            value={f.days || ''}
            onChange={(e) => patch({ days: +e.target.value })}
          />
        </label>
      </div>
      <small>
        Replace the example duration with your variety’s days from sowing. Choose a future date to
        plan a crop.
      </small>
      <div className="two">
        <label>
          Soil texture
          <select value={f.soil} onChange={(e) => patch({ soil: e.target.value as Field['soil'] })}>
            {['Unknown', 'Loam', 'Clay', 'Sand'].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Water source
          <select
            value={f.water}
            onChange={(e) => patch({ water: e.target.value as Field['water'] })}
          >
            <option>Rainfed</option>
            <option>Irrigated</option>
          </select>
        </label>
      </div>
      <LocationInputs value={f.location} onChange={(location) => patch({ location })} />
      {f.start && f.days >= 30 && f.days <= 730 && (
        <div className="tip">
          <b>Estimated harvest · {full(add(f.start, f.days))}</b>
          <p>{plantingAdvice(f)}</p>
        </div>
      )}
      {changePlan && (
        <div className="check">
          <label className="checklabel">
            <input
              type="checkbox"
              checked={plan}
              aria-describedby="planHelp"
              onChange={(e) => enable(e.target.checked)}
            />
            {current
              ? 'Replace pending automatic reminders with the new schedule'
              : 'Schedule crop tasks from today onwards'}
          </label>
          <small id="planHelp">
            {current
              ? plan
                ? 'Open reminders Farmwise created for this field are rebuilt from the new dates, from today onwards. Tasks you added yourself and completed tasks are not changed.'
                : 'Existing reminders keep their current dates. You can edit them in the calendar.'
              : plan
                ? 'Adds reminders for land preparation, establishment checks, fertilizer review, soil moisture and harvest. Reminders dated before today are skipped. You can edit or delete them later.'
                : 'No reminders will be added. You can add tasks yourself in the calendar.'}
          </small>
        </div>
      )}
      {v.feedback}
      <button className="primary">{current ? 'Save field' : 'Add field'}</button>
    </form>
  )
}
function FieldSelect({ fields, id }: { fields: Field[]; id?: string }) {
  return (
    <label>
      Field
      <select name="field" required defaultValue={id}>
        {fields.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name} · {f.crop}
            {f.closed ? ' (harvested)' : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
export function TaskForm({
  fields,
  t,
  field,
  date,
  save,
  remove,
}: {
  fields: Field[]
  t?: Task
  field?: string
  date: string
  save: (t: Task) => unknown
  remove: () => void
}) {
  const v = useValidation()
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        const d = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        save({
          id: t?.id || uid(),
          done: t?.done || false,
          field: d.field,
          kind: d.kind as Task['kind'],
          title: d.title.trim(),
          note: d.note,
          date: d.date,
        })
      }}
    >
      <label>
        Task
        <input name="title" required maxLength={80} pattern=".*\S.*" defaultValue={t?.title} />
      </label>
      <FieldSelect fields={fields} id={t?.field || field} />
      <div className="two">
        <label>
          Category
          <select name="kind" defaultValue={t?.kind || 'Other'}>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Due date
          <input
            type="date"
            name="date"
            required
            defaultValue={t?.date || date}
            min="2000-01-01"
            max="2102-12-31"
          />
        </label>
      </div>
      <label>
        Notes
        <textarea name="note" maxLength={1000} rows={4} defaultValue={t?.note} />
      </label>
      {v.feedback}
      <button className="primary">Save task</button>
      {t && (
        <button type="button" className="danger" onClick={remove}>
          <Trash2 size={16} />
          Delete task
        </button>
      )}
    </form>
  )
}
export function EntryForm({
  fields,
  entry,
  field,
  today,
  save,
  remove,
  harvest,
}: {
  fields: Field[]
  entry?: Entry
  field?: string
  today: string
  save: (e: Entry) => unknown
  remove: () => void
  harvest?: boolean
}) {
  const v = useValidation()
  const [cat, set] = useState<Entry['category']>(
    entry?.category || (harvest ? 'Harvest' : 'Expense'),
  )
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        const d = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        save({
          id: entry?.id || uid(),
          category: cat,
          field: d.field,
          date: d.date,
          note: d.note,
          amount: Number(d.amount || 0),
          kg: Number(d.kg || 0),
        })
      }}
    >
      <FieldSelect fields={fields} id={entry?.field || field} />
      <div className="two">
        <label>
          Activity
          <select value={cat} onChange={(e) => set(e.target.value as Entry['category'])}>
            {categories.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input
            required
            type="date"
            name="date"
            defaultValue={entry?.date || today}
            min="2000-01-01"
            max={today}
          />
        </label>
      </div>
      {cat === 'Harvest' ? (
        <label>
          Harvested weight (kg)
          <input
            name="kg"
            type="number"
            step=".01"
            min=".01"
            required
            defaultValue={entry?.kg || ''}
          />
        </label>
      ) : (
        cat !== 'Observation' && (
          <label>
            Total amount (₦)
            <input
              type="number"
              name="amount"
              step=".01"
              min=".01"
              required
              defaultValue={entry?.amount || ''}
            />
          </label>
        )
      )}
      <label>
        Notes
        <textarea
          rows={3}
          name="note"
          maxLength={1000}
          required={cat === 'Observation'}
          defaultValue={entry?.note}
        />
      </label>
      {cat === 'Harvest' && (
        <small>
          Log each picking separately. Mark the season complete on the field page after the final
          harvest.
        </small>
      )}
      {v.feedback}
      <button className="primary">Save activity</button>
      {entry && (
        <button type="button" className="danger" onClick={remove}>
          <Trash2 size={16} />
          Delete activity
        </button>
      )}
    </form>
  )
}
export function Calculator({
  f,
  today = todayNG(),
  create,
}: {
  f: Field
  today?: string
  create: (t: Task) => unknown
}) {
  const [rate, R] = useState(0),
    [size, S] = useState(50),
    [product, P] = useState(''),
    [date, D] = useState(today)
  const { bags, kg } = totalProduct(f, rate, size)
  const v = useValidation()
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        create({
          id: uid(),
          field: f.id,
          date,
          done: false,
          title: 'Check ' + product.trim() + ' application',
          kind: 'Fertilizer',
          note:
            num(kg) +
            ' kg total at ' +
            rate +
            ' kg/ha for ' +
            f.area +
            ' ha. Confirm rate, crop stage and weather before applying.',
        })
      }}
    >
      <div className="tip">{crops[f.crop].feed}</div>
      <p>
        Use a locally approved <b>product weight</b> per hectare for one application. Nutrient
        weight differs from product weight.
      </p>
      <label>
        Product
        <input
          required
          maxLength={40}
          pattern=".*\S.*"
          value={product}
          onChange={(e) => P(e.target.value)}
          placeholder="Product name and grade"
        />
      </label>
      <div className="two">
        <label>
          Product rate (kg/ha)
          <input
            type="number"
            step=".01"
            min=".01"
            required
            value={rate || ''}
            onChange={(e) => R(+e.target.value)}
          />
        </label>
        <label>
          Bag size (kg)
          <input
            type="number"
            step=".01"
            min=".01"
            required
            value={size || ''}
            onChange={(e) => S(+e.target.value)}
          />
        </label>
      </div>
      {size > 0 && rate > 0 && (
        <div className="tip">
          <strong>
            {num(kg)} kg for {num(f.area)} ha
          </strong>
          <p>
            Buy {num(bags)} whole bags if starting from zero. Weigh out only the recommended
            quantity.
          </p>
        </div>
      )}
      <label>
        Task date
        <input
          type="date"
          required
          min="2000-01-01"
          max="2099-12-31"
          value={date}
          onChange={(e) => D(e.target.value)}
        />
      </label>
      {v.feedback}
      <button className="primary">
        {date === today ? 'Create task for today' : 'Create task'}
      </button>
    </form>
  )
}
