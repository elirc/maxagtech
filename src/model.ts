import { z } from 'zod'

export const crops = {
  Maize: {
    days: 105,
    review: 28,
    stages: ['Emergence', 'Vegetative', 'Flowering', 'Grain filling', 'Maturation'],
    plant:
      'Sow after rains are established in well-drained soil. Choose a variety that fits the remaining wet season.',
    feed: 'Review a second nitrogen split at 4–5 weeks in the Guinea savanna. Extra-early maize in the Sudan savanna may need review at 3–4 weeks. Confirm the stage and rate locally.',
    harvest:
      'For grain, check for dry husks and a black layer at the kernel base. Check grain moisture and prepare drying space.',
    source: 'IITA · Guide to maize production in northern Nigeria',
    url: 'https://biblio.iita.org/documents/U20BkKamaraMaizeNothomNodev.pdf-0fe7595936d0dfc6f3535474610e8cbe.pdf',
  },
  Cassava: {
    days: 365,
    review: 42,
    stages: ['Sprouting', 'Establishment', 'Root formation', 'Root bulking', 'Maturation'],
    plant:
      'Select healthy, disease-free stem cuttings. Plant in moist soil with good drainage and control weeds early.',
    feed: 'Check establishment and weed pressure before reviewing potassium needs with your adviser. Use soil results and previous cropping history.',
    harvest:
      'Sample roots for size and quality. Many varieties mature in 9–18 months. Arrange transport or processing before lifting roots.',
    source: 'IITA · Growing cassava in Nigeria',
    url: 'https://www.iita.org/wp-content/uploads/2016/06/Growing_cassava_in_Nigeria.pdf',
  },
  Rice: {
    days: 120,
    review: 25,
    stages: ['Seedling', 'Tillering', 'Panicle initiation', 'Grain filling', 'Ripening'],
    plant:
      'Confirm your variety suits the site and water supply. Level the plot for lowland production. Count crop days from sowing, including nursery time.',
    feed: 'Review nitrogen at active tillering and panicle initiation. Check water control and leaf colour with a local adviser before each split.',
    harvest:
      'Check several panicles for roughly 80–85% mature grains. Confirm grain moisture and arrange threshing and drying.',
    source: 'Sustainable Rice Platform · Rice cultivation standard',
    url: 'https://sustainablerice.org/wp-content/uploads/2022/12/NO-202308-ST-EN-SRP-Standard-for-Rice-Cultivation-V2.2.pdf',
  },
  Tomato: {
    days: 100,
    review: 35,
    stages: ['Nursery', 'Vegetative', 'Flowering', 'Fruit set', 'Ripening'],
    plant:
      'Count from nursery sowing. Prepare well-drained beds with a reliable water supply and plan support for plants.',
    feed: 'Review soil results and plant vigour after transplanting. Discuss a split feeding plan before flowering and avoid excess nitrogen.',
    harvest:
      'Check for the first colour change if transporting fruit. Pick fully ripe fruit for processing. Schedule repeat pickings.',
    source: 'NAERLS · Tomato maturity, harvest and storage',
    url: 'https://nfhl.naerls.gov.ng/index.php?action=faq&artlang=en&cat=138&id=90',
  },
}
export type Crop = keyof typeof crops
export const cropNames = Object.keys(crops) as Crop[]
export const cities: [string, number, number][] = [
  ['Zaria, Kaduna', 11.08, 7.71],
  ['Abakaliki, Ebonyi', 6.32, 8.11],
  ['Abeokuta, Ogun', 7.15, 3.35],
  ['Abuja, FCT', 9.08, 7.4],
  ['Ado-Ekiti, Ekiti', 7.62, 5.22],
  ['Akure, Ondo', 7.25, 5.2],
  ['Asaba, Delta', 6.2, 6.73],
  ['Awka, Anambra', 6.21, 7.07],
  ['Bauchi, Bauchi', 10.31, 9.84],
  ['Benin City, Edo', 6.34, 5.63],
  ['Birnin Kebbi, Kebbi', 12.45, 4.2],
  ['Calabar, Cross River', 4.98, 8.33],
  ['Damaturu, Yobe', 11.75, 11.96],
  ['Dutse, Jigawa', 11.76, 9.34],
  ['Enugu, Enugu', 6.46, 7.55],
  ['Gombe, Gombe', 10.29, 11.17],
  ['Gusau, Zamfara', 12.17, 6.66],
  ['Ibadan, Oyo', 7.38, 3.94],
  ['Ikeja, Lagos', 6.6, 3.35],
  ['Ilorin, Kwara', 8.5, 4.55],
  ['Jalingo, Taraba', 8.89, 11.36],
  ['Jos, Plateau', 9.9, 8.86],
  ['Kaduna, Kaduna', 10.52, 7.44],
  ['Kano, Kano', 12, 8.52],
  ['Katsina, Katsina', 12.99, 7.6],
  ['Lafia, Nasarawa', 8.49, 8.52],
  ['Lokoja, Kogi', 7.8, 6.74],
  ['Maiduguri, Borno', 11.83, 13.15],
  ['Makurdi, Benue', 7.73, 8.54],
  ['Minna, Niger', 9.62, 6.55],
  ['Osogbo, Osun', 7.77, 4.56],
  ['Owerri, Imo', 5.49, 7.03],
  ['Port Harcourt, Rivers', 4.82, 7.05],
  ['Sokoto, Sokoto', 13.06, 5.24],
  ['Umuahia, Abia', 5.53, 7.49],
  ['Uyo, Akwa Ibom', 5.04, 7.92],
  ['Yenagoa, Bayelsa', 4.93, 6.27],
  ['Yola, Adamawa', 9.2, 12.49],
]
const name = z.string().trim().min(1).max(80)
const date = z.iso
  .date()
  .refine((x) => x >= '1900-01-01' && x <= '2200-12-31', { message: 'Date must be between 1900 and 2200' })
const location = z.object({
  label: name,
  lat: z.number().min(4).max(14),
  lon: z.number().min(2.5).max(15),
})
export type Place = z.infer<typeof location>
export const place = ([label, lat, lon]: (typeof cities)[number]): Place => ({ label, lat, lon })
const field = z.object({
  id: name,
  name,
  crop: z.enum(['Maize', 'Rice', 'Cassava', 'Tomato']),
  variety: z.string().max(60),
  area: z.number().positive().max(100000),
  start: date,
  days: z.number().int().min(30).max(730),
  soil: z.enum(['Loam', 'Clay', 'Sand', 'Unknown']),
  water: z.enum(['Rainfed', 'Irrigated']),
  location,
  closed: z.boolean(),
})
export type Field = z.infer<typeof field>
export const kinds = ['Fertilizer', 'Water', 'Scouting', 'Harvest', 'Planting', 'Other'] as const
const task = z.object({
  id: name,
  title: name,
  field: name,
  kind: z.enum(kinds),
  date,
  done: z.boolean(),
  note: z.string().max(1000),
})
export type Task = z.infer<typeof task>
export const categories = ['Expense', 'Sale', 'Harvest', 'Observation'] as const
const entry = z.object({
  id: name,
  field: name,
  category: z.enum(categories),
  date,
  note: z.string().max(1000),
  amount: z.number().nonnegative(),
  kg: z.number().nonnegative(),
})
export type Entry = z.infer<typeof entry>
export const farmSchema = z
  .object({
    id: name,
    name,
    location,
    demo: z.boolean(),
    fields: z.array(field),
    tasks: z.array(task),
    entries: z.array(entry),
  })
  .refine(
    (f) => {
      const all = [...f.fields, ...f.tasks, ...f.entries]
      return new Set(all.map((x) => x.id)).size === all.length
    },
    { message: 'Each field, task and record must have a unique id', path: ['id'] },
  )
  .refine(
    (f) => {
      const ids = new Set(f.fields.map((x) => x.id))
      return [...f.tasks, ...f.entries].every((x) => ids.has(x.field))
    },
    { message: 'Every task and record must belong to a field in this farm', path: ['fields'] },
  )
export type Farm = z.infer<typeof farmSchema>
/** Random v4 UUID. `crypto.randomUUID` only exists in secure contexts (https/localhost), so a
 * farm opened over plain http on a LAN IP falls back to getRandomValues, which is always present. */
export function uid(): string {
  const c = globalThis.crypto
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (typeof c?.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20)
}
export function todayNG(now = new Date()) {
  return new Date(+now + 3600000).toISOString().slice(0, 10)
}
export const add = (s: string, n: number) =>
  new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10)
export const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
export const fmt = (
  s: string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
) => new Date(s).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' })
export const full = (s: string) => fmt(s, { day: 'numeric', month: 'short', year: 'numeric' })
export const num = (n: number) => n.toLocaleString('en-NG', { maximumFractionDigits: 2 })
export const money = (n: number) => (n < 0 ? '-₦' : '₦') + num(Math.abs(n))
export const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)
type Item = { id: string }
function undoList<T extends Item>(before: T[], after: T[], now: T[]): T[] {
  const old = new Map(before.map((x) => [x.id, x]))
  const changed = new Map(after.map((x) => [x.id, x]))
  const out = now.map((x) => {
    const a = old.get(x.id),
      b = changed.get(x.id)
    if (!a || !b || a === b) return x
    // Put back only the properties the action changed, so later edits to others survive.
    const back = { ...x }
    for (const k of Object.keys(a) as (keyof T)[])
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) back[k] = a[k]
    return back
  })
  before.forEach((x, i) => {
    if (!changed.has(x.id) && !out.some((y) => y.id === x.id))
      out.splice(Math.min(i, out.length), 0, x)
  })
  return out
}
/**
 * Reverse one action (the step from `before` to `after`) on the farm as it is `now`: removed
 * records come back and changed ones are reset, while anything done since then is kept.
 */
export function undoChange(before: Farm, after: Farm, now: Farm): Farm {
  const fields = undoList(before.fields, after.fields, now.fields)
  const ids = new Set(fields.map((f) => f.id))
  const here = (x: { field: string }) => ids.has(x.field)
  return {
    ...now,
    fields,
    tasks: undoList(before.tasks, after.tasks, now.tasks).filter(here),
    entries: undoList(before.entries, after.entries, now.entries).filter(here),
  }
}
export function growth(f: Field, today: string) {
  const age = diff(today, f.start),
    ratio = Math.min(1, Math.max(0, age / f.days)),
    pct = Math.round(ratio * 100)
  const stage = f.closed
    ? 'Harvested'
    : age < 0
      ? 'Planned'
      : age >= f.days
        ? 'Check harvest'
        : crops[f.crop].stages[ratio < 0.15 ? 0 : ratio < 0.45 ? 1 : ratio < 0.6 ? 2 : ratio < 0.85 ? 3 : 4]
  return { age, pct, stage, target: add(f.start, f.days) }
}
export function seasonal(p: Place) {
  const [month, region] =
    p.lat >= 10 ? [6, 'northern'] : p.lat >= 7.6 ? [5, 'central'] : [3, 'southern']
  return { month, region, window: ['March', 'April', 'May', 'June'][Number(month) - 3] }
}
export function plantingAdvice(f: Field) {
  const { region, month, window } = seasonal(f.location)
  const m = Number(f.start.slice(5, 7))
  const check = m < month || m > month + 1
  const water =
    f.water === 'Irrigated'
      ? 'Confirm water availability through maturity, including dry spells.'
      : 'Start checking for settled rains around ' +
        window +
        ' in this broad ' +
        region +
        ' latitude band. ' +
        (check ? 'Your date falls outside the first two months of that planning window. ' : '') +
        'Verify local onset, dry spells and end of rains with NiMet before sowing.'
  const soil = {
    Clay: 'Check for standing water and drainage.',
    Sand: 'Check moisture frequently and discuss smaller nutrient splits.',
    Loam: 'Check moisture at root depth.',
    Unknown: 'Identify soil texture and arrange a soil test.',
  }[f.soil]
  return [water, soil, crops[f.crop].plant].join(' ')
}
export function schedule(f: Field): Task[] {
  const c = crops[f.crop]
  const review = f.crop === 'Maize' && f.days <= 90 && f.location.lat >= 11 ? 21 : c.review
  const rows: [number, Task['kind'], string, string][] = [
    [-14, 'Planting', 'Prepare field and test soil', plantingAdvice(f)],
    [0, 'Planting', 'Confirm planting conditions', c.plant],
    [
      7,
      'Scouting',
      'Check crop establishment',
      'Inspect several rows for gaps, weeds and early pest damage.',
    ],
    [Math.min(review, Math.floor(f.days / 2)), 'Fertilizer', 'Review fertilizer needs', c.feed],
    [
      Math.round(f.days * 0.6),
      'Water',
      'Check soil moisture',
      'Check moisture at root depth and review the forecast before watering.',
    ],
    [
      f.days - 7,
      'Harvest',
      'Prepare for harvest',
      'Arrange labour, transport and storage. Check maturity across the field.',
    ],
    [f.days, 'Harvest', 'Check harvest readiness', c.harvest],
  ]
  return rows.map(([day, kind, title, note], i) => ({
    id: f.id + '-plan-' + i,
    field: f.id,
    kind,
    date: add(f.start, day),
    title,
    note,
    done: false,
  }))
}
export function demo(today: string): Farm {
  const location = place(cities[0])
  const fields: Field[] = (['Maize', 'Cassava', 'Rice'] as const).map((crop, i) => ({
    id: 'sample' + i,
    crop,
    name: ['North Field', 'River Plot', 'East Field'][i],
    variety: '',
    area: [2.5, 1.8, 3.2][i],
    days: crops[crop].days,
    start: add(today, -[42, 228, 108][i]),
    water: 'Irrigated',
    soil: 'Loam',
    location,
    closed: false,
  }))
  const tasks: Task[] = fields.map((f, i) => ({
    id: uid(),
    field: f.id,
    date: today,
    kind: (['Fertilizer', 'Water', 'Scouting'] as const)[i],
    title: ['Review top dressing', 'Check soil moisture', 'Inspect rice panicles'][i],
    note: [
      crops.Maize.feed,
      'Check moisture below the surface in several places before irrigating.',
      crops.Rice.harvest,
    ][i],
    done: false,
  }))
  return {
    id: uid(),
    name: 'Demo Farm',
    location,
    demo: true,
    fields,
    tasks: [...tasks, ...fields.flatMap(schedule).filter((t) => t.date > today)],
    entries: [],
  }
}
export const totalProduct = (f: Field, rate: number, bag: number) => ({
  kg: Math.round(f.area * rate * 1000) / 1000,
  bags: Math.ceil(Number(((f.area * rate) / bag).toFixed(9))),
})

/** Open tasks dated before `today`, oldest first. */
export function overdue(farm: Farm, today: string): Task[] {
  return farm.tasks.filter((t) => !t.done && t.date < today).sort(byDate)
}

/** Open tasks dated after `today` and up to `today + days` inclusive, soonest first. */
export function upcoming(farm: Farm, today: string, days = 7): Task[] {
  const end = add(today, days)
  return farm.tasks.filter((t) => !t.done && t.date > today && t.date <= end).sort(byDate)
}

export type Totals = { expense: number; sales: number; balance: number; kg: number; count: number }

/** Sum money and harvest weight. Rounded to kobo / grams to hide float noise. */
export function totals(entries: Entry[]): Totals {
  let expense = 0,
    sales = 0,
    kg = 0
  for (const e of entries) {
    if (e.category === 'Expense') expense += e.amount
    else if (e.category === 'Sale') sales += e.amount
    else if (e.category === 'Harvest') kg += e.kg
  }
  const r = (n: number, d: number) => Math.round(n * d) / d
  return {
    expense: r(expense, 100),
    sales: r(sales, 100),
    balance: r(sales - expense, 100),
    kg: r(kg, 1000),
    count: entries.length,
  }
}

/** Totals for one field's records plus harvested kg per hectare (0 when area is not positive). */
export function fieldSummary(farm: Farm, field: Field): Totals & { yieldPerHa: number } {
  const t = totals(farm.entries.filter((e) => e.field === field.id))
  const yieldPerHa =
    field.area > 0 && Number.isFinite(field.area) ? Math.round((t.kg / field.area) * 100) / 100 : 0
  return { ...t, yieldPerHa }
}

/** One CSV cell: neutralise spreadsheet formulas, then RFC 4180 quote when needed. */
function csvCell(v: string | number): string {
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

/** Excel-friendly CSV (BOM, CRLF) of `entries`, oldest first; field id resolved to name and crop. */
export function entriesCsv(farm: Farm, entries: Entry[]): string {
  const fields = new Map(farm.fields.map((f) => [f.id, f]))
  const rows: (string | number)[][] = [
    ['Date', 'Field', 'Crop', 'Category', 'Amount (NGN)', 'Weight (kg)', 'Note'],
  ]
  for (const e of [...entries].sort(byDate)) {
    const f = fields.get(e.field)
    rows.push([e.date, f?.name ?? e.field, f?.crop ?? '', e.category, e.amount, e.kg, e.note])
  }
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** A filename stem safe on Windows/Android/macOS; never empty, at most 60 chars. */
export function safeFilename(name: string): string {
  const s = String(name ?? '')
    .replace(/\s+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '-')
    .trim()
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 60)
    .replace(/[.\s-]+$/g, '')
  if (!s || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) return 'farm'
  return s
}
