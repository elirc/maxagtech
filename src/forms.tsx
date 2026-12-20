import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import X from 'lucide-react/icons/x'
import LocateFixed from 'lucide-react/icons/locate-fixed'
import Trash2 from 'lucide-react/icons/trash-2'
import Check from 'lucide-react/icons/check'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import {
  cities,
  place,
  uid,
  crops,
  cropNames,
  plantingAdvice,
  replan,
  add,
  full,
  fmt,
  kinds,
  categories,
  expenseTypes,
  fertilizers,
  fieldSummary,
  money,
  num,
  todayNG,
  type ExpenseType,
  type Place,
  type Field,
  type Task,
  type Farm,
  type Entry,
  type Crop,
} from './model'
import {
  areaUnits,
  breakEven,
  fertilizerNeed,
  gramsPerStand,
  hectares,
  nutrientsSupplied,
  plantPopulation,
  productForNutrient,
  rectangleHa,
  repeatDates,
  round,
  seedKg,
  sprayMix,
  toNum,
  type Repeat,
} from './calc'
import './forms.css'

let restoreTo: HTMLElement | null = null

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
const isControl = (el: Element): el is Control =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
const isDateInput = (el: Control) => el instanceof HTMLInputElement && el.type === 'date'
/** A date attribute as "18 Dec 2026" (falls back to the raw value). */
const shownDate = (s: string) => full(s) || s

/** Plain-language reason a control failed validation. */
function describe(el: Control) {
  const label = (el.closest('label')?.firstChild?.textContent || el.getAttribute('aria-label') || 'This field')
    .trim()
    .replace(/\s*\(optional\)$/, '')
  const v = el.validity
  const input = el as HTMLInputElement
  const step = Number(input.step)
  const reason = v.valueMissing
    ? el instanceof HTMLSelectElement
      ? 'choose an option'
      : 'this is required'
    : v.badInput || v.typeMismatch
      ? 'enter a valid ' + (isDateInput(el) ? 'date' : 'number')
      : v.patternMismatch
        ? 'enter some text, not just spaces'
        : v.rangeUnderflow
          ? isDateInput(el)
            ? 'use a date on or after ' + shownDate(input.min)
            : 'must be at least ' + input.min
          : v.rangeOverflow
            ? isDateInput(el)
              ? 'use a date on or before ' + shownDate(input.max)
              : 'must be at most ' + input.max
            : v.stepMismatch
              ? !input.step || step === 1
                ? 'use a whole number'
                : 'use at most two decimal places'
              : v.tooLong
                ? 'use at most ' + input.maxLength + ' characters'
                : el.validationMessage
  return label + ': ' + reason
}
/**
 * Validation with the app's own messages (the browser's bubbles are turned off with noValidate):
 * `check(form)` marks invalid controls with aria-invalid, shows the first problem next to the
 * submit button (announced to screen readers), opens a folded section that hides it and focuses it.
 */
function useValidation() {
  const [message, setMessage] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const summary = (list: Control[]) =>
    describe(list[0]) + (list.length > 1 ? ' (and ' + (list.length - 1) + ' more)' : '')
  function check(form: HTMLFormElement): boolean {
    const controls = Array.from(form.elements).filter(isControl).filter((el) => el.willValidate)
    const bad = controls.filter((el) => !el.validity.valid)
    for (const el of controls)
      if (el.validity.valid) el.removeAttribute('aria-invalid')
      else el.setAttribute('aria-invalid', 'true')
    if (!bad.length) {
      setMessage('')
      return true
    }
    setMessage(summary(bad))
    const fold = bad[0].closest('details')
    if (fold) fold.open = true
    bad[0].focus()
    return false
  }
  const form = {
    noValidate: true,
    onInputCapture: (e: FormEvent<HTMLFormElement>) => {
      const el = e.target as Control
      if (el.getAttribute?.('aria-invalid') && el.validity?.valid) el.removeAttribute('aria-invalid')
      const f = e.currentTarget
      // After React re-renders (an invalid control may have been removed), refresh the message.
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        const left = Array.from(f.querySelectorAll<Control>('[aria-invalid="true"]')).filter((x) => {
          if (x.validity.valid) x.removeAttribute('aria-invalid')
          return !x.validity.valid
        })
        setMessage((m) => (!m ? m : left.length ? summary(left) : ''))
      })
    },
  }
  const feedback = message ? (
    <p className="formError" role="alert">
      {message}
    </p>
  ) : null
  return { form, feedback, check }
}

/** Number inputs: decimal keypad on phones, and the mouse wheel never changes a value. */
const decimal = {
  type: 'number',
  inputMode: 'decimal',
  onWheel: (e: { currentTarget: HTMLInputElement }) => e.currentTarget.blur(),
} as const
const whole = { ...decimal, inputMode: 'numeric' } as const

/** A text input with a visible character count once it gets close to its limit. */
function TextInput({
  label,
  max,
  value,
  onChange,
  ...rest
}: {
  label: string
  max: number
  value: string
  onChange: (s: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'maxLength'>) {
  const id = useId()
  const near = value.length >= Math.floor(max * 0.8)
  return (
    <label>
      {label}
      <input
        {...rest}
        maxLength={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={near ? id : undefined}
      />
      {near && (
        <small id={id} className={'fw-count' + (value.length >= max ? ' fw-full' : '')} aria-hidden="true">
          {value.length}/{max}
          {value.length >= max ? ' · limit reached' : ''}
        </small>
      )}
    </label>
  )
}
/** Small buttons that set a date: Today, Tomorrow… */
function DateChips({
  value,
  set,
  options,
}: {
  value: string
  set: (d: string) => void
  options: [string, string][]
}) {
  return (
    <div className="fw-chips" role="group" aria-label="Date shortcuts">
      {options.map(([label, date]) => (
        <button
          key={label}
          type="button"
          className="fw-chip"
          aria-pressed={value === date}
          aria-label={label + ', ' + fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })}
          onClick={() => set(date)}
        >
          {label}
        </button>
      ))}
    </div>
  )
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
  const head = useId()
  // Backdrop clicks close only when the press also started on the backdrop (not a text
  // selection dragged out of the dialog), and never while a form has unsaved input.
  const pressed = useRef(false)
  const dirty = useRef(false)
  const [hint, setHint] = useState(false)
  useLayoutEffect(() => {
    const dialog = ref.current!
    // When one panel replaces another, keep returning focus to the control that opened the first.
    const active = document.activeElement
    const opener =
      restoreTo ?? (active instanceof HTMLElement && active !== document.body ? active : null)
    restoreTo = null
    dialog.showModal()
    // On touch screens focusing a text box opens the keyboard over half the form: focus the title.
    const fine = window.matchMedia?.('(pointer: fine)').matches ?? true
    const first = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'form input:not([type=hidden]):not([type=checkbox]):not(.file), form select, form textarea',
      ),
    ).find((el) => el.getClientRects().length)
    if (fine && first) first.focus()
    else dialog.querySelector<HTMLElement>('.modalHead h2')?.focus()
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
  useEffect(() => {
    if (!hint) return
    const i = setTimeout(() => setHint(false), 4000)
    return () => clearTimeout(i)
  }, [hint])
  const onBackdrop = (e: MouseEvent) => {
    const d = ref.current
    if (!d || e.target !== d) return false
    const r = d.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby={head}
      onPointerDown={(e) => {
        pressed.current = onBackdrop(e)
      }}
      onInput={(e) => {
        if ((e.target as Element).closest?.('form')) dirty.current = true
      }}
      onClick={(e) => {
        const started = pressed.current
        pressed.current = false
        if (!started || !onBackdrop(e)) return
        if (dirty.current) setHint(true)
        else close()
      }}
    >
      <div className="inside">
        <div className="modalHead between">
          <h2 id={head} tabIndex={-1}>
            {title}
          </h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X size={21} />
          </button>
        </div>
        {hint && (
          <p className="fw-unsaved" role="status">
            You have unsaved changes. Use Close (×) to discard them.
          </p>
        )}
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
        set('Location found.')
        // Keep a name the user typed for their own coordinates.
        const named = custom && value.label.trim() && value.label !== 'My location'
        onChange({
          label: named ? value.label : 'My location',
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
          <TextInput
            label="Location name"
            required
            pattern=".*\S.*"
            max={60}
            value={value.label}
            onChange={(label) => onChange({ ...value, label })}
          />
          <div className="two">
            {(['lat', 'lon'] as const).map((k) => (
              <label key={k}>
                {k === 'lat' ? 'Latitude' : 'Longitude'}
                <input
                  {...decimal}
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
      <small role="status">
        {status || 'Forecasts use these coordinates. Town coordinates are approximate.'}
      </small>
    </div>
  )
}
export function FarmForm({ farm, save }: { farm?: Farm; save: (f: Farm) => unknown }) {
  const [location, set] = useState(farm?.location || place(cities[0]))
  const [name, setName] = useState(farm?.name ?? '')
  const v = useValidation()
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (!v.check(e.currentTarget)) return
        save({
          ...(farm || { id: uid(), fields: [], tasks: [], entries: [] }),
          name: name.trim(),
          location,
          demo: false,
        })
      }}
    >
      <TextInput
        label="Farm name"
        name="name"
        required
        max={50}
        pattern=".*\S.*"
        value={name}
        onChange={setName}
        placeholder="e.g. Bello Farms"
      />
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

type AreaMode = 'acre' | 'm2' | 'ft2' | 'rect-m' | 'rect-ft' | 'plot'
const areaModes: [AreaMode, string][] = [
  ['acre', 'Acres'],
  ['plot', 'Plots'],
  ['rect-m', 'Length × width in metres'],
  ['rect-ft', 'Length × width in feet'],
  ['m2', 'Square metres'],
  ['ft2', 'Square feet'],
]
/** Converts acres, plots or measured sides to hectares; `onUse` offers the result to a form. */
function AreaConverter({ onUse }: { onUse?: (ha: number) => void }) {
  const [mode, setMode] = useState<AreaMode>('acre')
  const [a, setA] = useState(''),
    [b, setB] = useState('')
  const [plotL, setPlotL] = useState('100'),
    [plotW, setPlotW] = useState('50')
  const ha =
    mode === 'acre' || mode === 'm2' || mode === 'ft2'
      ? hectares(toNum(a), mode)
      : mode === 'plot'
        ? rectangleHa(toNum(plotL), toNum(plotW), 'ft') * Math.max(0, toNum(a))
        : rectangleHa(toNum(a), toNum(b), mode === 'rect-m' ? 'm' : 'ft')
  const u = areaUnits(ha)
  const unit = mode === 'rect-m' ? 'm' : 'ft'
  return (
    <div className="stack fw-converter">
      <label>
        Measured in
        <select value={mode} onChange={(e) => setMode(e.target.value as AreaMode)}>
          {areaModes.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {mode === 'rect-m' || mode === 'rect-ft' ? (
        <div className="two">
          <label>
            Length ({unit})
            <input {...decimal} step="any" value={a} onChange={(e) => setA(e.target.value)} />
          </label>
          <label>
            Width ({unit})
            <input {...decimal} step="any" value={b} onChange={(e) => setB(e.target.value)} />
          </label>
        </div>
      ) : (
        <label>
          {mode === 'plot' ? 'Number of plots' : areaModes.find((m) => m[0] === mode)![1]}
          <input {...decimal} step="any" value={a} onChange={(e) => setA(e.target.value)} />
        </label>
      )}
      {mode === 'plot' && (
        <>
          <div className="two">
            <label>
              Plot length (ft)
              <input {...decimal} step="any" value={plotL} onChange={(e) => setPlotL(e.target.value)} />
            </label>
            <label>
              Plot width (ft)
              <input {...decimal} step="any" value={plotW} onChange={(e) => setPlotW(e.target.value)} />
            </label>
          </div>
          <small>Plot sizes differ between places and sellers. Measure yours or check your papers.</small>
        </>
      )}
      {ha > 0 && (
        <div className="fw-result" aria-live="polite">
          <strong>{num(round(u.ha, 4))} ha</strong>
          <span>
            {num(round(u.acres, 3))} acres · {num(round(u.m2, 0))} m²
          </span>
          {onUse && ha >= 0.01 && (
            <button type="button" className="secondary" onClick={() => onUse(round(ha, 2))}>
              Use {num(round(ha, 2))} ha
            </button>
          )}
        </div>
      )}
    </div>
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
        days: crops.Maize.days,
        location: farm.location,
        closed: false,
      },
  )
  // Numbers are kept as typed so "0.05" survives the "0" and "0." steps.
  const [area, setArea] = useState(current ? String(current.area) : '')
  const [days, setDays] = useState(String(f.days))
  const patch = (p: Partial<Field>) => set((x) => ({ ...x, ...p }))
  const [plan, enable] = useState(true)
  const next: Field = { ...f, area: toNum(area), days: toNum(days) }
  const changePlan =
    !current ||
    (['days', 'start', 'crop', 'location', 'soil', 'water'] as const).some(
      (k) => JSON.stringify(next[k]) !== JSON.stringify(current[k]),
    )
  const range = crops[f.crop].range
  function submit() {
    const tasks = changePlan && plan ? replan(farm.tasks, current, next, today) : farm.tasks
    save({
      ...farm,
      tasks,
      fields: current ? farm.fields.map((a) => (a.id === next.id ? next : a)) : [next, ...farm.fields],
    })
  }
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (v.check(e.currentTarget)) submit()
      }}
    >
      <div className="two">
        <TextInput
          label="Field name"
          required
          max={50}
          pattern=".*\S.*"
          placeholder="e.g. West Plot"
          value={f.name}
          onChange={(name) => patch({ name })}
        />
        <label>
          Area (ha)
          <input
            {...decimal}
            required
            step="0.01"
            min="0.01"
            max="100000"
            placeholder="Hectares"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </label>
      </div>
      <details className="fw-helper">
        <summary>Know the size in acres, plots or metres?</summary>
        <AreaConverter onUse={(ha) => setArea(String(ha))} />
      </details>
      <div className="two">
        <label>
          Crop
          <select
            value={f.crop}
            onChange={(e) => {
              const crop = e.target.value as Crop
              patch({ crop })
              // A new field takes the crop's example duration; an existing one keeps its own.
              if (!current) setDays(String(crops[crop].days))
            }}
          >
            {cropNames.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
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
      </div>
      <label>
        Days to maturity
        <input
          {...whole}
          required
          min={30}
          max={730}
          step={1}
          value={days}
          onChange={(e) => setDays(e.target.value)}
        />
      </label>
      <small>
        {range ? 'Typical for ' + f.crop + ': ' + range[0] + '–' + range[1] + ' days. ' : ''}
        Use your variety’s days from sowing. Choose a future date to plan a crop.
      </small>
      <details className="fw-helper fw-more">
        <summary>
          More details
          <small>
            {[f.variety.trim(), f.soil === 'Unknown' ? 'Soil not set' : f.soil + ' soil', f.water]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </summary>
        <div className="stack">
          <TextInput
            label="Variety (optional)"
            max={60}
            value={f.variety}
            onChange={(variety) => patch({ variety })}
          />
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
        </div>
      </details>
      <LocationInputs value={f.location} onChange={(location) => patch({ location })} />
      {f.start && next.days >= 30 && next.days <= 730 && Number.isInteger(next.days) && (
        <div className="tip">
          <b>Estimated harvest · {full(add(f.start, next.days))}</b>
          <p>{plantingAdvice(next)}</p>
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
                ? 'Open reminders Farmwise created for this field follow the new dates. Reminders you moved or edited, tasks you added and completed tasks are kept.'
                : 'Existing reminders keep their current dates. You can edit them in the calendar.'
              : plan
                ? 'Adds reminders for land preparation, establishment checks, fertilizer review, scouting, soil moisture and harvest. Reminders dated before today are skipped. You can edit or delete them later.'
                : 'No reminders will be added. You can add tasks yourself in the calendar.'}
          </small>
        </div>
      )}
      {v.feedback}
      <button className="primary">{current ? 'Save field' : 'Add field'}</button>
    </form>
  )
}
function FieldSelect({
  fields,
  id,
  value,
  onChange,
}: {
  fields: Field[]
  id?: string
  value?: string
  onChange?: (id: string) => void
}) {
  return (
    <label>
      Field
      <select
        name="field"
        required
        {...(onChange
          ? { value, onChange: (e: { target: HTMLSelectElement }) => onChange(e.target.value) }
          : { defaultValue: id })}
      >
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
/** The first open field, else the first field. */
const firstField = (fields: Field[]) => (fields.find((f) => !f.closed) ?? fields[0])?.id ?? ''

/** Common jobs offered as suggestions, with the category they usually belong to. */
const jobs: [string, Task['kind']][] = [
  ['Weeding', 'Other'],
  ['Scouting for pests and disease', 'Scouting'],
  ['Fertilizer application', 'Fertilizer'],
  ['Irrigation', 'Water'],
  ['Spraying', 'Other'],
  ['Gap filling', 'Planting'],
  ['Thinning', 'Planting'],
  ['Ridging or earthing up', 'Other'],
  ['Bird scaring', 'Scouting'],
  ['Harvesting', 'Harvest'],
  ['Drying and threshing', 'Harvest'],
  ['Hire labour', 'Other'],
  ['Buy inputs', 'Other'],
  ['Market visit', 'Other'],
]
const repeats: ['' | Repeat, string][] = [
  ['', 'Does not repeat'],
  ['week', 'Every week'],
  ['2weeks', 'Every 2 weeks'],
  ['month', 'Every month'],
]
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
  /** An array when a new task repeats: one separate task per date. */
  save: (t: Task | Task[]) => unknown
  remove: () => void
}) {
  const v = useValidation()
  const today = todayNG()
  const listId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [title, setTitle] = useState(t?.title ?? '')
  const [kind, setKind] = useState<Task['kind']>(t?.kind ?? 'Other')
  const [kindChosen, setKindChosen] = useState(!!t)
  const [due, setDue] = useState(t?.date || date)
  const [repeat, setRepeat] = useState<'' | Repeat>('')
  const [times, setTimes] = useState('4')
  const dates = !t && repeat ? repeatDates(due, repeat, toNum(times)) : []
  function submit(form: HTMLFormElement, done = t?.done ?? false) {
    if (!v.check(form)) return
    const d = new FormData(form)
    const base = {
      field: String(d.get('field')),
      kind,
      title: title.trim(),
      note: String(d.get('note') ?? ''),
    }
    if (dates.length > 1) save(dates.map((x) => ({ ...base, id: uid(), date: x, done: false })))
    else save({ ...base, id: t?.id || uid(), date: due, done })
  }
  return (
    <form
      ref={formRef}
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        submit(e.currentTarget)
      }}
    >
      <TextInput
        label="Task"
        name="title"
        required
        max={80}
        pattern=".*\S.*"
        list={listId}
        autoComplete="off"
        value={title}
        onChange={(s) => {
          setTitle(s)
          const job = jobs.find(([j]) => j.toLowerCase() === s.trim().toLowerCase())
          if (job && !kindChosen) setKind(job[1])
        }}
      />
      <datalist id={listId}>
        {jobs.map(([j]) => (
          <option key={j} value={j} />
        ))}
      </datalist>
      <FieldSelect fields={fields} id={t?.field || field} />
      <div className="two">
        <label>
          Category
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Task['kind'])
              setKindChosen(true)
            }}
          >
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
            value={due}
            onChange={(e) => setDue(e.target.value)}
            min="2000-01-01"
            max="2102-12-31"
          />
        </label>
      </div>
      <DateChips
        value={due}
        set={setDue}
        options={[
          ['Today', today],
          ['Tomorrow', add(today, 1)],
          ['In a week', add(today, 7)],
        ]}
      />
      {!t && (
        <>
          <div className="two">
            <label>
              Repeat
              <select value={repeat} onChange={(e) => setRepeat(e.target.value as '' | Repeat)}>
                {repeats.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            {repeat && (
              <label>
                How many times
                <input
                  {...whole}
                  required
                  min={2}
                  max={12}
                  step={1}
                  value={times}
                  onChange={(e) => setTimes(e.target.value)}
                />
              </label>
            )}
          </div>
          {dates.length > 1 && (
            <small aria-live="polite">
              Creates {dates.length} separate tasks:{' '}
              {dates.map((x) => fmt(x)).join(', ')}. Each can be changed or deleted on its own.
            </small>
          )}
        </>
      )}
      <label>
        Notes
        <textarea name="note" maxLength={1000} rows={3} defaultValue={t?.note} />
      </label>
      {v.feedback}
      <button className="primary">Save task</button>
      {t && (
        <div className="two">
          <button
            type="button"
            className="secondary"
            onClick={() => formRef.current && submit(formRef.current, !t.done)}
          >
            {t.done ? <RotateCcw size={16} /> : <Check size={16} />}
            {t.done ? 'Reopen task' : 'Mark done'}
          </button>
          <button type="button" className="danger" onClick={remove}>
            <Trash2 size={16} />
            Delete task
          </button>
        </div>
      )}
    </form>
  )
}

const notePlaceholder: Record<Entry['category'], string> = {
  Expense: 'e.g. 2 bags of fertilizer from the market',
  Sale: 'e.g. Sold to a buyer at the village market',
  Harvest: 'e.g. First picking, rows 1–10',
  Observation: 'What did you see? e.g. leaf damage in rows 3–5',
}
export function EntryForm({
  fields,
  entry,
  field,
  today,
  save,
  remove,
  harvest,
  saveMore,
}: {
  fields: Field[]
  entry?: Entry
  field?: string
  today: string
  save: (e: Entry) => unknown
  remove: () => void
  harvest?: boolean
  /** "Save and log another": returns true when saved, then the form clears for the next one. */
  saveMore?: (e: Entry) => boolean
}) {
  const v = useValidation()
  const formRef = useRef<HTMLFormElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const echo = useId()
  const sale = entry?.category === 'Sale' && entry.kg > 0 ? entry : undefined
  const [cat, setCat] = useState<Entry['category']>(entry?.category || (harvest ? 'Harvest' : 'Expense'))
  const [fieldId, setFieldId] = useState(entry?.field || field || firstField(fields))
  const [date, setDate] = useState(entry?.date || today)
  const [sub, setSub] = useState<ExpenseType | ''>(entry?.sub ?? '')
  // Numbers are kept as typed (see FieldForm).
  const [amount, setAmount] = useState(entry?.amount ? String(entry.amount) : '')
  const [kg, setKg] = useState(entry?.category === 'Harvest' && entry.kg ? String(entry.kg) : '')
  const [qty, setQty] = useState(sale ? String(sale.kg) : '')
  const [price, setPrice] = useState(sale && sale.amount ? String(round(sale.amount / sale.kg, 2)) : '')
  const [bags, setBags] = useState(''),
    [bagKg, setBagKg] = useState('')
  const [note, setNote] = useState(entry?.note ?? '')
  const [count, setCount] = useState(0)
  const hasAmount = cat === 'Expense' || cat === 'Sale'
  function build(): Entry {
    return {
      id: entry?.id || uid(),
      category: cat,
      field: fieldId,
      date,
      note,
      amount: hasAmount ? toNum(amount) : 0,
      kg: cat === 'Harvest' ? toNum(kg) : cat === 'Sale' ? toNum(qty) : 0,
      ...(cat === 'Expense' && sub ? { sub } : {}),
    }
  }
  function fillTotal(q: string, p: string) {
    const total = toNum(q) * toNum(p)
    if (total > 0) setAmount(String(round(total, 2)))
  }
  function fillKg(b: string, k: string) {
    const total = toNum(b) * toNum(k)
    if (total > 0) setKg(String(round(total, 2)))
  }
  function more() {
    const form = formRef.current
    if (!form || !saveMore || !v.check(form)) return
    if (!saveMore(build())) return
    for (const clear of [setAmount, setKg, setQty, setPrice, setBags, setBagKg, setNote]) clear('')
    setSub('')
    setCount((n) => n + 1)
    setTimeout(() => (amountRef.current ?? form.querySelector('textarea'))?.focus())
  }
  const total = toNum(amount)
  return (
    <form
      ref={formRef}
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (v.check(e.currentTarget)) save(build())
      }}
    >
      {count > 0 && (
        <p className="fw-saved" role="status">
          {count === 1 ? 'Saved.' : count + ' saved.'} Field, activity and date are kept for the next
          one.
        </p>
      )}
      <FieldSelect fields={fields} value={fieldId} onChange={setFieldId} />
      <div className="two">
        <label>
          Activity
          <select value={cat} onChange={(e) => setCat(e.target.value as Entry['category'])}>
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
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min="2000-01-01"
            max={today}
          />
        </label>
      </div>
      <DateChips
        value={date}
        set={setDate}
        options={[
          ['Today', today],
          ['Yesterday', add(today, -1)],
        ]}
      />
      {cat === 'Expense' && (
        <label>
          Type of cost (optional)
          <select value={sub} onChange={(e) => setSub(e.target.value as ExpenseType | '')}>
            <option value="">Not set</option>
            {expenseTypes.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      )}
      {cat === 'Sale' && (
        <div className="two">
          <label>
            Quantity sold (kg, optional)
            <input
              {...decimal}
              step=".01"
              min=".01"
              value={qty}
              onChange={(e) => {
                setQty(e.target.value)
                fillTotal(e.target.value, price)
              }}
            />
          </label>
          <label>
            Price per kg (₦, optional)
            <input
              {...decimal}
              step=".01"
              min=".01"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value)
                fillTotal(qty, e.target.value)
              }}
            />
          </label>
        </div>
      )}
      {cat === 'Harvest' ? (
        <>
          <label>
            Harvested weight (kg)
            <input
              {...decimal}
              name="kg"
              step=".01"
              min=".01"
              required
              value={kg}
              onChange={(e) => setKg(e.target.value)}
            />
          </label>
          <details className="fw-helper">
            <summary>Counted in bags or baskets?</summary>
            <div className="two">
              <label>
                Number of bags
                <input
                  {...decimal}
                  step="any"
                  value={bags}
                  onChange={(e) => {
                    setBags(e.target.value)
                    fillKg(e.target.value, bagKg)
                  }}
                />
              </label>
              <label>
                Weight per bag (kg)
                <input
                  {...decimal}
                  step="any"
                  value={bagKg}
                  onChange={(e) => {
                    setBagKg(e.target.value)
                    fillKg(bags, e.target.value)
                  }}
                />
              </label>
            </div>
            <small>Fills in the harvested weight. Weigh a few bags to check the average.</small>
          </details>
        </>
      ) : (
        hasAmount && (
          <label>
            Total amount (₦)
            <input
              {...decimal}
              ref={amountRef}
              name="amount"
              step=".01"
              min=".01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-describedby={total > 0 ? echo : undefined}
            />
            {total > 0 && (
              <small id={echo} className="fw-echo" aria-hidden="true">
                {money(total)}
                {cat === 'Sale' && toNum(qty) > 0 && toNum(price) > 0
                  ? ' = ' + num(toNum(qty)) + ' kg × ' + money(toNum(price))
                  : ''}
              </small>
            )}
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
          placeholder={notePlaceholder[cat]}
          value={note}
          onChange={(e) => setNote(e.target.value)}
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
      {!entry && saveMore && (
        <button type="button" className="secondary" onClick={more}>
          Save and log another
        </button>
      )}
      {entry && (
        <button type="button" className="danger" onClick={remove}>
          <Trash2 size={16} />
          Delete activity
        </button>
      )}
    </form>
  )
}

// ---------- Farm calculators ----------
type Tab = 'fertilizer' | 'plants' | 'area' | 'profit' | 'spray'
const tabs: [Tab, string][] = [
  ['fertilizer', 'Fertilizer'],
  ['plants', 'Plants'],
  ['area', 'Area'],
  ['profit', 'Profit'],
  ['spray', 'Spray'],
]
/** Tabbed calculators for one field. Every figure is a planning aid; rates come from labels and advisers. */
export function Calculator({
  f,
  farm,
  today = todayNG(),
  create,
}: {
  f: Field
  farm: Farm
  today?: string
  create: (t: Task) => unknown
}) {
  const [tab, setTab] = useState<Tab>('fertilizer')
  const id = useId()
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    const i = tabs.findIndex(([k]) => k === tab)
    const to =
      e.key === 'ArrowRight' ? (i + 1) % tabs.length
      : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? tabs.length - 1
      : -1
    if (to < 0) return
    e.preventDefault()
    setTab(tabs[to][0])
    document.getElementById(id + tabs[to][0])?.focus()
  }
  return (
    <>
      <div className="segmented fw-tabs" role="tablist" aria-label="Calculators" onKeyDown={keys}>
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={id + k}
            aria-selected={tab === k}
            aria-controls={id + k + 'panel'}
            tabIndex={tab === k ? 0 : -1}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {tabs.map(([k]) => (
        <div
          key={k}
          role="tabpanel"
          id={id + k + 'panel'}
          aria-labelledby={id + k}
          hidden={tab !== k}
          className="fw-tabpanel"
        >
          {k === 'fertilizer' && <FertilizerCalc f={f} today={today} create={create} />}
          {k === 'plants' && <PlantsCalc f={f} />}
          {k === 'area' && <AreaCalc f={f} />}
          {k === 'profit' && <ProfitCalc f={f} farm={farm} />}
          {k === 'spray' && <SprayCalc f={f} />}
        </div>
      ))}
    </>
  )
}
const nutrientNames = { n: 'N', p: 'P₂O₅', k: 'K₂O' } as const
function FertilizerCalc({ f, today, create }: { f: Field; today: string; create: (t: Task) => unknown }) {
  const v = useValidation()
  const listId = useId()
  const [product, setProduct] = useState('')
  const [rate, setRate] = useState('')
  const [size, setSize] = useState('50')
  const [area, setArea] = useState(String(f.area))
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(today)
  const [nutrient, setNutrient] = useState<'n' | 'p' | 'k'>('n')
  const [target, setTarget] = useState('')
  const [percentText, setPercent] = useState('')
  const grade = fertilizers.find((x) => x.name.toLowerCase() === product.trim().toLowerCase())
  const percent = grade ? grade[nutrient] : toNum(percentText)
  const fromTarget = productForNutrient(toNum(target), percent)
  const need = fertilizerNeed(toNum(area), toNum(rate), toNum(size), toNum(price))
  const supplied = grade && toNum(rate) > 0 ? nutrientsSupplied(toNum(rate), grade) : null
  return (
    <form
      {...v.form}
      onSubmit={(e) => {
        e.preventDefault()
        if (!v.check(e.currentTarget)) return
        create({
          id: uid(),
          field: f.id,
          date,
          done: false,
          title: 'Check ' + product.trim() + ' application',
          kind: 'Fertilizer',
          note:
            num(need.kg) +
            ' kg total (' +
            need.bags +
            ' × ' +
            num(toNum(size)) +
            ' kg bags) at ' +
            num(toNum(rate)) +
            ' kg/ha for ' +
            num(toNum(area)) +
            ' ha. Confirm rate, crop stage and weather before applying.',
        })
      }}
    >
      <div className="tip">{crops[f.crop].feed}</div>
      <p>
        Use a locally approved <b>product weight</b> per hectare for one application. Nutrient
        weight differs from product weight.
      </p>
      <TextInput
        label="Product"
        required
        max={40}
        pattern=".*\S.*"
        list={listId}
        autoComplete="off"
        value={product}
        onChange={setProduct}
        placeholder="Product name and grade"
      />
      <datalist id={listId}>
        {fertilizers.map((x) => (
          <option key={x.name} value={x.name} />
        ))}
      </datalist>
      {grade && (
        <small>
          Grade on the bag (N-P₂O₅-K₂O): {grade.n}-{grade.p}-{grade.k}. Check your bag’s label.
        </small>
      )}
      <details className="fw-helper">
        <summary>Start from a nutrient amount</summary>
        <div className="stack">
          <small>
            If a soil test or adviser gives an amount of nutrient per hectare, this converts it to
            product weight.
          </small>
          <div className="two">
            <label>
              Nutrient
              <select value={nutrient} onChange={(e) => setNutrient(e.target.value as 'n' | 'p' | 'k')}>
                <option value="n">N (nitrogen)</option>
                <option value="p">P₂O₅ (phosphate)</option>
                <option value="k">K₂O (potash)</option>
              </select>
            </label>
            <label>
              Nutrient wanted (kg/ha)
              <input {...decimal} step="any" value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
          </div>
          {!grade && (
            <label>
              {nutrientNames[nutrient]} on the bag (%)
              <input
                {...decimal}
                step="any"
                value={percentText}
                onChange={(e) => setPercent(e.target.value)}
              />
            </label>
          )}
          {grade && percent === 0 && (
            <small>
              {grade.name} contains no {nutrientNames[nutrient]}.
            </small>
          )}
          {fromTarget > 0 && (
            <div className="fw-result" aria-live="polite">
              <strong>{num(round(fromTarget, 1))} kg of product per ha</strong>
              <span>
                {num(toNum(target))} kg {nutrientNames[nutrient]} ÷ {num(percent)}%
              </span>
              <button
                type="button"
                className="secondary"
                onClick={() => setRate(String(round(fromTarget, 1)))}
              >
                Use this rate
              </button>
            </div>
          )}
        </div>
      </details>
      <div className="two">
        <label>
          Product rate (kg/ha)
          <input
            {...decimal}
            step=".01"
            min=".01"
            required
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </label>
        <label>
          Bag size (kg)
          <input
            {...decimal}
            step=".01"
            min=".01"
            required
            value={size}
            onChange={(e) => setSize(e.target.value)}
          />
        </label>
      </div>
      <div className="two">
        <label>
          Area to treat (ha)
          <input
            {...decimal}
            step=".01"
            min=".01"
            required
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </label>
        <label>
          Price per bag (₦, optional)
          <input
            {...decimal}
            step=".01"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
      </div>
      {need.kg > 0 && need.bags > 0 && (
        <div className="tip" aria-live="polite">
          <strong>
            {num(need.kg)} kg for {num(toNum(area))} ha
          </strong>
          <p>
            Buy {num(need.bags)} whole {num(toNum(size))} kg bags if starting from zero
            {need.cost > 0 ? ', about ' + money(need.cost) : ''}. Weigh out only the recommended
            quantity.
          </p>
          {supplied && (
            <p>
              Supplies about{' '}
              {(['n', 'p', 'k'] as const)
                .filter((k) => supplied[k] > 0)
                .map((k) => num(round(supplied[k], 1)) + ' kg ' + nutrientNames[k])
                .join(', ')}{' '}
              per hectare.
            </p>
          )}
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
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {v.feedback}
      <button className="primary">{date === today ? 'Create task for today' : 'Create task'}</button>
    </form>
  )
}
/** A labelled number input for the calculators that only show results (no form to submit). */
function Num({
  label,
  value,
  set,
}: {
  label: string
  value: string
  set: (s: string) => void
}) {
  return (
    <label>
      {label}
      <input {...decimal} step="any" min="0" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
}
function Results({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="fw-results" aria-live="polite">
      {rows.map(([k, val]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{val}</dd>
        </div>
      ))}
    </dl>
  )
}
function PlantsCalc({ f }: { f: Field }) {
  const [row, setRow] = useState(''),
    [inRow, setInRow] = useState(''),
    [per, setPer] = useState('1'),
    [tsw, setTsw] = useState(''),
    [rate, setRate] = useState('')
  const pop = plantPopulation(toNum(row), toNum(inRow), toNum(per) || 1)
  const plants = pop.plants * f.area
  const seed = seedKg(plants, toNum(tsw))
  const dose = gramsPerStand(toNum(rate), pop.stands)
  const rows: [string, string][] = pop.stands
    ? [
        ['Stands per hectare', num(Math.round(pop.stands))],
        ['Plants per hectare', num(Math.round(pop.plants))],
        ['Plants for ' + num(f.area) + ' ha', num(Math.round(plants))],
        ...(seed ? ([['Seed for ' + num(f.area) + ' ha', num(round(seed, 1)) + ' kg']] as [string, string][]) : []),
        ...(dose ? ([['Product per stand', num(round(dose, 1)) + ' g']] as [string, string][]) : []),
      ]
    : []
  return (
    <div className="stack fw-calc">
      <small>
        Use the spacing you plan or measure in the field. The right spacing depends on the crop,
        variety and local advice.
      </small>
      <div className="two">
        <Num label="Row spacing (cm)" value={row} set={setRow} />
        <Num label="Spacing in the row (cm)" value={inRow} set={setInRow} />
      </div>
      <div className="two">
        <Num label="Plants per stand" value={per} set={setPer} />
        <Num label="1,000-seed weight (g, optional)" value={tsw} set={setTsw} />
      </div>
      <Num label="Product rate for a dose per stand (kg/ha, optional)" value={rate} set={setRate} />
      {rows.length > 0 && <Results rows={rows} />}
      {seed > 0 && (
        <small>Seed assumes every seed grows. Buy extra for gaps and replanting.</small>
      )}
    </div>
  )
}
function AreaCalc({ f }: { f: Field }) {
  const u = areaUnits(f.area)
  return (
    <div className="stack fw-calc">
      <small>
        {f.name} is recorded as {num(f.area)} ha ({num(round(u.acres, 2))} acres). Convert other
        measurements here; edit the field to change its area.
      </small>
      <AreaConverter />
    </div>
  )
}
function ProfitCalc({ f, farm }: { f: Field; farm: Farm }) {
  const s = fieldSummary(farm, f)
  const [kg, setKg] = useState(s.kg ? String(s.kg) : '')
  const [price, setPrice] = useState(s.pricePerKg ? String(s.pricePerKg) : '')
  const [more, setMore] = useState('')
  const costs = s.expense + Math.max(0, toNum(more))
  const be = breakEven(costs, toNum(kg), toNum(price))
  const rows: [string, string][] = []
  if (be.price !== null) rows.push(['Break-even price', money(round(be.price, 2)) + ' per kg'])
  if (be.kg !== null)
    rows.push([
      'Break-even harvest',
      num(Math.ceil(be.kg)) + ' kg' + (f.area > 0 ? ' (' + num(Math.round(be.kg / f.area)) + ' kg/ha)' : ''),
    ])
  if (be.balance !== null) rows.push(['Estimated balance', (be.balance < 0 ? '−' : '') + money(Math.abs(round(be.balance, 2)))])
  return (
    <div className="stack fw-calc">
      <Results
        rows={[
          ['Costs recorded', money(s.expense)],
          ['Sales recorded', money(s.sales)],
          ['Harvest recorded', num(s.kg) + ' kg'],
        ]}
      />
      <div className="two">
        <Num label="Expected harvest (kg)" value={kg} set={setKg} />
        <Num label="Expected price per kg (₦)" value={price} set={setPrice} />
      </div>
      <Num label="Costs still to come (₦, optional)" value={more} set={setMore} />
      {rows.length > 0 ? (
        <Results rows={rows} />
      ) : (
        <small>Enter an expected harvest or price to see break-even figures.</small>
      )}
      <small>
        A planning estimate from the records of this field. Add costs you have not logged, such as
        your own labour, land or transport to market.
      </small>
    </div>
  )
}
function SprayCalc({ f }: { f: Field }) {
  const [rate, setRate] = useState(''),
    [unit, setUnit] = useState<'L' | 'kg'>('L'),
    [volume, setVolume] = useState(''),
    [tank, setTank] = useState('16'),
    [area, setArea] = useState(String(f.area))
  const mix = sprayMix(toNum(rate), toNum(volume), toNum(tank), toNum(area))
  const small = unit === 'L' ? 'mL' : 'g'
  const rows: [string, string][] = mix.tanksPerHa
    ? [
        ['Tanks per hectare', num(round(mix.tanksPerHa, 1))],
        ['Product in each ' + num(toNum(tank)) + ' L tank', num(round(mix.perTank * 1000, 0)) + ' ' + small],
        ...(mix.tanks
          ? ([
              ['Tanks for ' + num(toNum(area)) + ' ha', num(mix.tanks)],
              ['Product for ' + num(toNum(area)) + ' ha', num(round(mix.product, 2)) + ' ' + unit],
              ['Water for ' + num(toNum(area)) + ' ha', num(Math.round(mix.water)) + ' L'],
            ] as [string, string][])
          : []),
      ]
    : []
  return (
    <div className="stack fw-calc">
      <p className="warning">
        Use only a product registered for this crop and problem, at the rate on its label. If the
        label gives an amount per tank or knapsack, follow the label and skip this calculator. Wear
        gloves and a mask, and ask an extension officer if you are unsure.
      </p>
      <div className="two">
        <Num label={'Label rate per hectare (' + unit + '/ha)'} value={rate} set={setRate} />
        <label>
          Label unit
          <select value={unit} onChange={(e) => setUnit(e.target.value as 'L' | 'kg')}>
            <option value="L">Litres (liquid)</option>
            <option value="kg">Kilograms (powder)</option>
          </select>
        </label>
      </div>
      <div className="two">
        <Num label="Spray volume (L of mix per ha)" value={volume} set={setVolume} />
        <Num label="Tank size (L)" value={tank} set={setTank} />
      </div>
      <small>
        Find your spray volume by calibrating: spray a measured area with clean water at your normal
        pace and measure the water used. It differs between sprayers and people.
      </small>
      <Num label="Area to spray (ha)" value={area} set={setArea} />
      {rows.length > 0 && <Results rows={rows} />}
    </div>
  )
}
