import { z } from 'zod'

/**
 * Planning content for one crop. Durations, review days and stage names are editable planning
 * assumptions: farmers replace them with their variety's figures and verify locally.
 */
export type CropInfo = {
  /** Default days from sowing (or nursery sowing) to harvest check. */
  days: number
  /** Days after sowing for the review task (fertilizer, or `reviewTask` if set). */
  review: number
  /** Typical days to maturity across common varieties, for hints only. */
  range: [number, number]
  /** Five stage labels, from sowing to maturity. */
  stages: string[]
  plant: string
  feed: string
  harvest: string
  /** Pests and diseases to watch for. Identification only, no chemical advice. */
  scout: string
  /** Post-harvest handling and storage. */
  store: string
  /** Whether the rainfed planting-window warning applies (off for crops planted most of the year). */
  windowCheck: boolean
  /** Replaces the default "Review fertilizer needs" reminder (e.g. scouting for legumes). */
  reviewTask?: { kind: (typeof kinds)[number]; title: string }
  source: string
  url: string
}

const cropData = {
  Maize: {
    days: 105,
    review: 28,
    range: [80, 120],
    stages: ['Emergence', 'Vegetative', 'Flowering', 'Grain filling', 'Maturation'],
    plant:
      'Sow after rains are established in well-drained soil. Choose a variety that fits the remaining wet season.',
    feed: 'Review a second nitrogen split at 4–5 weeks in the Guinea savanna. Extra-early maize in the Sudan savanna may need review at 3–4 weeks. Confirm the stage and rate locally.',
    harvest:
      'For grain, check for dry husks and a black layer at the kernel base. Check grain moisture and prepare drying space.',
    scout:
      'Look in leaf whorls for fall armyworm feeding and droppings. Note yellow-streaked leaves (maize streak) and Striga plants near stems. Confirm what you see with an extension officer before treating.',
    store:
      'Dry grain well before storage. Keep it in clean bags, ideally airtight (hermetic) bags, raised off the floor. Check regularly for weevils, heat and mould.',
    windowCheck: true,
    source: 'IITA · Guide to maize production in northern Nigeria',
    url: 'https://biblio.iita.org/documents/U20BkKamaraMaizeNothomNodev.pdf-0fe7595936d0dfc6f3535474610e8cbe.pdf',
  },
  Cassava: {
    days: 365,
    review: 42,
    range: [270, 540],
    stages: ['Sprouting', 'Establishment', 'Root formation', 'Root bulking', 'Maturation'],
    plant:
      'Select healthy, disease-free stem cuttings. Plant in moist soil with good drainage and control weeds early.',
    feed: 'Check establishment and weed pressure before reviewing potassium needs with your adviser. Use soil results and previous cropping history.',
    harvest:
      'Sample roots for size and quality. Many varieties mature in 9–18 months. Arrange transport or processing before lifting roots.',
    scout:
      'Look for mosaic, twisted or yellow-patterned leaves (cassava mosaic disease), whiteflies, mealybugs and green mites on shoot tips. Take stems for the next planting only from healthy plants.',
    store:
      'Fresh roots spoil within a few days of lifting. Lift only what can be sold or processed quickly, or leave roots in the ground until needed.',
    windowCheck: false,
    source: 'IITA · Growing cassava in Nigeria',
    url: 'https://www.iita.org/wp-content/uploads/2016/06/Growing_cassava_in_Nigeria.pdf',
  },
  Rice: {
    days: 120,
    review: 25,
    range: [90, 150],
    stages: ['Seedling', 'Tillering', 'Panicle initiation', 'Grain filling', 'Ripening'],
    plant:
      'Confirm your variety suits the site and water supply. Level the plot for lowland production. Count crop days from sowing, including nursery time.',
    feed: 'Review nitrogen at active tillering and panicle initiation. Check water control and leaf colour with a local adviser before each split.',
    harvest:
      'Check several panicles for roughly 80–85% mature grains. Confirm grain moisture and arrange threshing and drying.',
    scout:
      'Check for blast spots on leaves and panicle necks, yellow or mottled leaves, stem borer damage and gall midge “onion shoots”. Watch for birds from grain filling onwards.',
    store:
      'Dry paddy soon after threshing and store it dry in clean bags off the floor, away from rodents and damp.',
    windowCheck: true,
    source: 'Sustainable Rice Platform · Rice cultivation standard',
    url: 'https://sustainablerice.org/wp-content/uploads/2022/12/NO-202308-ST-EN-SRP-Standard-for-Rice-Cultivation-V2.2.pdf',
  },
  Tomato: {
    days: 100,
    review: 35,
    range: [90, 130],
    stages: ['Nursery', 'Vegetative', 'Flowering', 'Fruit set', 'Ripening'],
    plant:
      'Count from nursery sowing. Prepare well-drained beds with a reliable water supply and plan support for plants.',
    feed: 'Review soil results and plant vigour after transplanting. Discuss a split feeding plan before flowering and avoid excess nitrogen.',
    harvest:
      'Check for the first colour change if transporting fruit. Pick fully ripe fruit for processing. Schedule repeat pickings.',
    scout:
      'Check leaves and fruit for leaf miner tunnels (Tuta absoluta), wilting plants, leaf spots and blight. Seek local advice early, as leaf miners spread fast.',
    store:
      'Pick in the cool of the day and keep fruit in shade. Pack in shallow crates rather than deep baskets or sacks to limit bruising.',
    windowCheck: true,
    source: 'NAERLS · Tomato maturity, harvest and storage',
    url: 'https://nfhl.naerls.gov.ng/index.php?action=faq&artlang=en&cat=138&id=90',
  },
  Yam: {
    days: 240,
    review: 56,
    range: [180, 270],
    stages: ['Sprouting', 'Vine growth', 'Tuber initiation', 'Tuber bulking', 'Maturation'],
    plant:
      'Plant healthy setts or seed yams on mounds or ridges and discard any with rot or galls. Plan stakes for the vines and early weeding.',
    feed: 'After sprouting, check the stand and weeds, then review fertilizer needs with your adviser using soil results and previous cropping.',
    harvest:
      'Check for yellowing, drying vines. Lift tubers carefully, as cuts and bruises lead to rot in storage.',
    scout:
      'Look for dark leaf spots and dieback (anthracnose), mosaic or distorted leaves, and beetle or nematode damage on tubers. Keep planting material only from healthy plants.',
    store:
      'Store sound, undamaged tubers in a shaded, well-ventilated barn or rack. Check often and remove rotting tubers.',
    windowCheck: false,
    reviewTask: { kind: 'Fertilizer', title: 'Review staking, weeding and fertilizer' },
    source: 'IITA · Yam',
    url: 'https://www.iita.org/cropsnew/yam/',
  },
  Sorghum: {
    days: 120,
    review: 28,
    range: [90, 150],
    stages: ['Emergence', 'Vegetative', 'Booting', 'Flowering', 'Grain filling'],
    plant:
      'Sow after rains are established in a well-prepared seedbed. Choose a variety whose maturity fits your rainy season.',
    feed: 'Review a nitrogen top-dressing with your adviser after thinning and weeding. Confirm the stage and rate locally.',
    harvest:
      'Check for hard grain with a dark layer at its base. Cut heads when dry and dry them further before threshing.',
    scout:
      'Watch for Striga, stem borer damage, midge and grain mould on heads, and birds near maturity.',
    store:
      'Thresh and dry grain well before storage. Use clean bags raised off the floor and check regularly for insects.',
    windowCheck: true,
    source: 'ICRISAT · Sorghum production in North East Nigeria',
    url: 'https://oar.icrisat.org/11531/',
  },
  Millet: {
    days: 90,
    review: 21,
    range: [70, 120],
    stages: ['Emergence', 'Tillering', 'Heading', 'Flowering', 'Grain filling'],
    plant:
      'Sow pearl millet after rains are established. Choose a variety whose maturity fits your rainy season.',
    feed: 'Review a nitrogen top-dressing with your adviser after thinning and weeding. Confirm the stage and rate locally.',
    harvest:
      'Harvest when heads are dry and grain is hard. Dry heads in the sun before threshing.',
    scout:
      'Look for downy mildew (pale, streaked leaves or leafy heads), Striga, head miner damage on heads and birds.',
    store:
      'Dry grain well before storage. Use clean bags raised off the floor and check regularly for insects.',
    windowCheck: true,
    source: 'ICRISAT · Pearl millet production in North Eastern Nigeria',
    url: 'https://oar.icrisat.org/11530/',
  },
  Cowpea: {
    days: 75,
    review: 35,
    range: [60, 100],
    stages: ['Emergence', 'Vegetative', 'Flowering', 'Pod filling', 'Maturation'],
    plant:
      'Sow after rains are established, often later than cereals. Use clean seed of a variety suited to your area.',
    feed: 'Cowpea fixes some of its own nitrogen. Discuss phosphorus and any starter fertilizer with your adviser before sowing.',
    harvest:
      'Pick dry pods, often in more than one round. Dry pods well before threshing.',
    scout:
      'From flower buds onwards, check flowers and pods for thrips, pod borers (Maruca) and pod-sucking bugs, and young shoots for aphids. Note Striga or Alectra near roots. Ask an extension officer about control.',
    store:
      'Dry grain well and store it in airtight bags, such as triple-layer hermetic bags, to limit weevil damage.',
    windowCheck: true,
    reviewTask: { kind: 'Scouting', title: 'Scout flowers and pods for insects' },
    source: 'IITA · Guide to cowpea production in northern Nigeria',
    url: 'https://cgspace.cgiar.org/handle/10568/119499',
  },
  Groundnut: {
    days: 110,
    review: 30,
    range: [90, 130],
    stages: ['Emergence', 'Vegetative', 'Pegging', 'Pod filling', 'Maturation'],
    plant:
      'Sow after rains are established in light, well-drained soil. Use healthy seed of a variety suited to your area.',
    feed: 'Discuss phosphorus and calcium needs with your adviser using soil results. Avoid disturbing soil around plants once pegging starts.',
    harvest:
      'Pull a few plants: most mature pods have dark inner shell walls. Dry pods quickly, off bare soil.',
    scout:
      'Note stunted, yellow or mottled plants (rosette, spread by aphids) and leaf spots. Keep weeds down before pegging.',
    store:
      'Sort out damaged, shrivelled or mouldy pods, which carry the most aflatoxin risk. Store dry pods in clean bags in a dry, ventilated place.',
    windowCheck: true,
    reviewTask: { kind: 'Scouting', title: 'Check weeds and leaf health before pegging' },
    source: 'ICRISAT · A farmer’s guide to profitable groundnut production in Nigeria',
    url: 'https://repo.mel.cgiar.org/handle/20.500.11766/7360',
  },
  Soybean: {
    days: 110,
    review: 35,
    range: [90, 125],
    stages: ['Emergence', 'Vegetative', 'Flowering', 'Pod filling', 'Maturation'],
    plant:
      'Sow after rains are established. Choose a variety suited to your area and ask about inoculant where soybean has not been grown before.',
    feed: 'Soybean fixes much of its own nitrogen when well nodulated. Discuss phosphorus with your adviser before sowing.',
    harvest:
      'Harvest when most pods are brown and leaves have dropped. Delay increases pod shattering.',
    scout:
      'Check leaves for rust and leaf spots, and pods for sucking bugs. Watch for weeds and lodging.',
    store:
      'Dry beans before storage and keep them in clean bags off the floor. Do not store damp grain.',
    windowCheck: true,
    reviewTask: { kind: 'Scouting', title: 'Scout for leaf disease and pod pests' },
    source: 'IITA · Guide to soybean production in northern Nigeria',
    url: 'https://cgspace.cgiar.org/items/a272b6ec-0a10-47dd-bbce-30b86afcd0ab',
  },
} satisfies Record<string, CropInfo>
export type Crop = keyof typeof cropData
export const crops: Record<Crop, CropInfo> = cropData
export const cropNames = Object.keys(crops) as Crop[]
const photos: readonly string[] = ['Maize', 'Cassava', 'Rice', 'Tomato']
/** Background image for a crop; crops without their own photo share a landscape picture. */
export const cropImage = (c: Crop): string => (photos.includes(c) ? '/' + c + '.webp' : '/hills.webp')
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
  crop: z.enum(cropNames as [Crop, ...Crop[]]),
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
export const expenseTypes = [
  'Seed',
  'Fertilizer',
  'Crop protection',
  'Labour',
  'Land preparation',
  'Machine hire',
  'Irrigation and fuel',
  'Transport',
  'Bags and packaging',
  'Storage and processing',
  'Land rent',
  'Other',
] as const
export type ExpenseType = (typeof expenseTypes)[number]
const entry = z.object({
  id: name,
  field: name,
  category: z.enum(categories),
  date,
  note: z.string().max(1000),
  amount: z.number().nonnegative(),
  kg: z.number().nonnegative(),
  /** Expense type. Optional: records saved before it existed have none (counted as Other). */
  sub: z.enum(expenseTypes).optional(),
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
/** `s` plus `n` days as YYYY-MM-DD, or '' when the input or result is not a representable date. */
export const add = (s: string, n: number) => {
  const d = new Date(Date.parse(s) + 86400000 * n)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
export const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
/** Short display date ('' for an invalid date). */
export const fmt = (
  s: string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
) => {
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' })
}
export const full = (s: string) => fmt(s, { day: 'numeric', month: 'short', year: 'numeric' })
export const num = (n: number) => n.toLocaleString('en-NG', { maximumFractionDigits: 2 })
export const money = (n: number) => (n < 0 ? '-₦' : '₦') + num(Math.abs(n))
export const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)
type Item = { id: string }
function undoList<T extends Item>(before: T[], after: T[], now: T[]): T[] {
  const old = new Map(before.map((x) => [x.id, x]))
  const changed = new Map(after.map((x) => [x.id, x]))
  // Items the action added go again; items added since (in neither list) are kept.
  const out = now.filter((x) => old.has(x.id) || !changed.has(x.id)).map((x) => {
    const a = old.get(x.id),
      b = changed.get(x.id)
    if (!a || !b || a === b) return x
    // Put back only the properties the action changed, so later edits to others survive.
    // Properties the action added are removed again.
    const back: Partial<T> = { ...x }
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T>)
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) {
        if (Object.hasOwn(a, k)) back[k] = a[k]
        else delete back[k]
      }
    return back as T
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
/**
 * Coarse rainfed planning window by latitude band. The southern band has two rainy seasons, so it
 * also names the usual start of the second one.
 */
export function seasonal(p: Place): { month: number; region: string; window: string; second?: string } {
  const [month, region] =
    p.lat >= 10 ? [6, 'northern'] : p.lat >= 7.6 ? [5, 'central'] : [3, 'southern']
  const window = ['March', 'April', 'May', 'June'][month - 3]
  return region === 'southern' ? { month, region, window, second: 'August' } : { month, region, window }
}
export function plantingAdvice(f: Field) {
  const { region, month, window, second } = seasonal(f.location)
  const m = Number(f.start.slice(5, 7))
  const inWindow = (first: number) => m >= first && m <= first + 1
  const check = crops[f.crop].windowCheck && !inWindow(month) && !(second && inWindow(8))
  const water =
    f.water === 'Irrigated'
      ? 'Confirm water availability through maturity, including dry spells.'
      : 'Start checking for settled rains around ' +
        window +
        (second ? ' (or ' + second + ' for a second season)' : '') +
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
/** Small stable hash (8 hex digits) used to shorten over-long ids. */
function shortHash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(16).padStart(8, '0')
}
/** Id of automatic reminder `i` for a field; never longer than the 80 characters ids allow. */
function planId(field: string, i: number): string {
  const suffix = '-plan-' + i
  return field.length + suffix.length <= 80
    ? field + suffix
    : field.slice(0, 80 - suffix.length - 9) + '~' + shortHash(field) + suffix
}
/**
 * Automatic reminders for a field, soonest first. Ids are `<field id>-plan-<row>`; rows 0-6 keep
 * their original meaning and new rows are only ever appended, so saved reminders stay matched.
 */
export function schedule(f: Field): Task[] {
  const c = crops[f.crop]
  const review = f.crop === 'Maize' && f.days <= 90 && f.location.lat >= 11 ? 21 : c.review
  const reviewDay = Math.min(review, Math.floor(f.days / 2))
  const rows: [number, Task['kind'], string, string][] = [
    [-14, 'Planting', 'Prepare field and test soil', plantingAdvice(f)],
    [0, 'Planting', 'Confirm planting conditions', c.plant],
    [
      7,
      'Scouting',
      'Check crop establishment',
      'Inspect several rows for gaps, weeds and early pest damage.',
    ],
    [
      reviewDay,
      c.reviewTask?.kind ?? 'Fertilizer',
      c.reviewTask?.title ?? 'Review fertilizer needs',
      c.reviewTask?.kind === 'Scouting' ? c.scout + ' ' + c.feed : c.feed,
    ],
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
      'Arrange labour, transport and storage. Check maturity across the field. ' + c.store,
    ],
    [f.days, 'Harvest', 'Check harvest readiness', c.harvest],
  ]
  // Mid-season scouting, on a day no other reminder uses.
  const used = new Set(rows.map((r) => r[0]))
  let scoutDay = Math.round(f.days * 0.35)
  while (used.has(scoutDay)) scoutDay++
  rows.push([scoutDay, 'Scouting', 'Scout for pests and disease', c.scout])
  return rows
    .map(([day, kind, title, note], i) => ({
      id: planId(f.id, i),
      field: f.id,
      kind,
      date: add(f.start, day),
      title,
      note,
      done: false,
    }))
    .sort(byDate)
}
/**
 * The farm's tasks after a field's schedule changes (`before` is undefined for a new field).
 * Open automatic reminders are rebuilt from `after`, except ones the user has edited (date, title
 * or kind differs from what `schedule(before)` produced). Completed tasks and the user's own tasks
 * are kept. Past-dated reminders are never created except to keep one that was already overdue,
 * so future ones moved into the past are skipped (as for a new field). A reminder that
 * `schedule(before)` dated today or later but is missing from `tasks` was deleted by the user and
 * is not brought back. (So fields from older versions only gain newer reminder types, such as
 * mid-season scouting, when that reminder's old date had already passed.)
 */
export function replan(tasks: Task[], before: Field | undefined, after: Field, today: string): Task[] {
  const generated = schedule(after)
  const ids = new Set(generated.map((t) => t.id))
  const old = new Map(before ? schedule(before).map((t) => [t.id, t]) : [])
  const present = new Set(tasks.map((t) => t.id))
  const deleted = new Set(
    [...old.values()].filter((t) => t.date >= today && !present.has(t.id)).map((t) => t.id),
  )
  const untouched = (t: Task) => {
    const o = old.get(t.id)
    return !!o && o.date === t.date && o.title === t.title && o.kind === t.kind
  }
  const overdue = new Set<string>()
  const kept = tasks.filter((t) => {
    const drop = ids.has(t.id) && !t.done && untouched(t)
    if (drop && t.date < today) overdue.add(t.id)
    return !drop
  })
  const have = new Set(kept.map((t) => t.id))
  return kept.concat(
    generated.filter(
      (t) => !have.has(t.id) && !deleted.has(t.id) && (t.date >= today || overdue.has(t.id)),
    ),
  )
}
/** A fresh field record for the next crop cycle on the same plot. */
export function nextSeason(f: Field, start: string): Field {
  return { ...f, id: uid(), start, closed: false }
}
/** Open fields that are already planted, soonest estimated harvest first (days < 0 = past it). */
export function nextHarvests(farm: Farm, today: string): { field: Field; date: string; days: number }[] {
  return farm.fields
    .filter((f) => !f.closed && f.start <= today)
    .map((field) => {
      const date = add(field.start, field.days)
      return { field, date, days: diff(date, today) }
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.field.name.localeCompare(b.field.name))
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
  // Illustrative records so Records and the field summaries have something to show.
  const rows: [number, string, Entry['category'], number, number, string, ExpenseType?][] = [
    [43, 'sample0', 'Expense', 30000, 0, 'Maize seed, 2 bags', 'Seed'],
    [42, 'sample0', 'Expense', 60000, 0, 'NPK 15-15-15 at planting', 'Fertilizer'],
    [20, 'sample0', 'Expense', 24000, 0, 'First weeding, 6 workers', 'Labour'],
    [230, 'sample1', 'Expense', 45000, 0, 'Ridging', 'Land preparation'],
    [30, 'sample1', 'Observation', 0, 0, 'A few plants near the river edge show mosaic leaf patterns. Marked for checking.'],
    [9, 'sample1', 'Harvest', 0, 400, 'Early lifting of two rows to sample roots'],
    [8, 'sample1', 'Sale', 60000, 400, 'Sold sampled roots to a local processor'],
    [14, 'sample2', 'Expense', 18000, 0, 'Pump fuel', 'Irrigation and fuel'],
  ]
  const entries: Entry[] = rows.map(([ago, field, category, amount, kg, note, sub], i) => ({
    id: 'sample-r' + i,
    field,
    category,
    date: add(today, -ago),
    note,
    amount,
    kg,
    ...(sub ? { sub } : {}),
  }))
  return {
    id: uid(),
    name: 'Demo Farm',
    location,
    demo: true,
    fields,
    tasks: [...tasks, ...fields.flatMap(schedule).filter((t) => t.date > today)],
    entries,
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

export type Totals = {
  expense: number
  sales: number
  balance: number
  /** Harvested weight. */
  kg: number
  count: number
  /** Weight recorded on sales (a sale with kg 0 has no weight recorded). */
  soldKg: number
  /** Average price of the sales that have a weight, or null when none do. */
  pricePerKg: number | null
}
const round = (n: number, d: number) => Math.round(n * d) / d

/** Sum money and weights. Rounded to kobo / grams to hide float noise. */
export function totals(entries: Entry[]): Totals {
  let expense = 0,
    sales = 0,
    kg = 0,
    soldKg = 0,
    weighedSales = 0
  for (const e of entries) {
    if (e.category === 'Expense') expense += e.amount
    else if (e.category === 'Sale') {
      sales += e.amount
      if (e.kg > 0) {
        soldKg += e.kg
        weighedSales += e.amount
      }
    } else if (e.category === 'Harvest') kg += e.kg
  }
  return {
    expense: round(expense, 100),
    sales: round(sales, 100),
    balance: round(sales - expense, 100),
    kg: round(kg, 1000),
    count: entries.length,
    soldKg: round(soldKg, 1000),
    pricePerKg: soldKg > 0 ? round(weighedSales / soldKg, 100) : null,
  }
}

export type FieldSummary = Totals & {
  /** Harvested kg per hectare (0 when area is not positive). */
  yieldPerHa: number
  /** Recorded expenses per hectare (0 when area is not positive). */
  costPerHa: number
  /** Sales minus expenses per hectare (0 when area is not positive). */
  balancePerHa: number
  /** Recorded expenses per harvested kg (break-even price), or null when no harvest is recorded. */
  costPerKg: number | null
}

/** Totals for one field's records plus per-hectare and per-kg figures. */
export function fieldSummary(farm: Farm, field: Field): FieldSummary {
  const t = totals(farm.entries.filter((e) => e.field === field.id))
  const ha = field.area > 0 && Number.isFinite(field.area) ? field.area : 0
  const perHa = (n: number) => (ha ? round(n / ha, 100) : 0)
  return {
    ...t,
    yieldPerHa: perHa(t.kg),
    costPerHa: perHa(t.expense),
    balancePerHa: perHa(t.balance),
    costPerKg: t.kg > 0 ? round(t.expense / t.kg, 100) : null,
  }
}

/** Expense totals by type, largest first. Expenses without a type count as Other. */
export function expenseBreakdown(entries: Entry[]): { sub: string; amount: number }[] {
  const sums = new Map<string, number>()
  for (const e of entries)
    if (e.category === 'Expense') {
      const k = e.sub ?? 'Other'
      sums.set(k, (sums.get(k) ?? 0) + e.amount)
    }
  return [...sums]
    .map(([sub, amount]) => ({ sub, amount: round(amount, 100) }))
    .sort((a, b) => b.amount - a.amount || a.sub.localeCompare(b.sub))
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
    ['Date', 'Field', 'Crop', 'Category', 'Amount (NGN)', 'Weight (kg)', 'Note', 'Type'],
  ]
  for (const e of [...entries].sort(byDate)) {
    const f = fields.get(e.field)
    const type = e.category === 'Expense' ? (e.sub ?? '') : ''
    rows.push([e.date, f?.name ?? e.field, f?.crop ?? '', e.category, e.amount, e.kg, e.note, type])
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

/**
 * Common fertilizer grades as labelled on the bag: N, P (as P2O5) and K (as K2O) in percent.
 * Reference only; rates come from soil results and local advice.
 */
export const fertilizers: { name: string; n: number; p: number; k: number }[] = [
  { name: 'Urea', n: 46, p: 0, k: 0 },
  { name: 'NPK 15-15-15', n: 15, p: 15, k: 15 },
  { name: 'NPK 20-10-10', n: 20, p: 10, k: 10 },
  { name: 'SSP (single superphosphate)', n: 0, p: 18, k: 0 },
  { name: 'DAP', n: 18, p: 46, k: 0 },
  { name: 'MOP (muriate of potash)', n: 0, p: 0, k: 60 },
  { name: 'Ammonium sulphate', n: 21, p: 0, k: 0 },
  { name: 'CAN', n: 26, p: 0, k: 0 },
]

/**
 * Whether to remind the user to export a backup: never for the demo farm or a farm with nothing
 * in it; otherwise when there is no export on record or the last one is `days` or more old.
 */
export function backupDue(last: string | undefined, farm: Farm, today: string, days = 14): boolean {
  if (farm.demo || (!farm.fields.length && !farm.entries.length)) return false
  const d = typeof last === 'string' ? last.slice(0, 10) : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return true
  return diff(today, d) >= days
}

/**
 * Validate the contents of a backup file: one farm (a normal export) or an array of farms (the
 * "unreadable data" download). Farms that fail are skipped and counted; ids and the demo flag are
 * left as they are for the caller to adjust.
 */
export function parseBackup(
  data: unknown,
): { ok: true; farms: Farm[]; skipped: number } | { ok: false; message: string } {
  const list = Array.isArray(data) ? data : [data]
  if (!list.length) return { ok: false, message: 'This file contains no farms.' }
  const farms: Farm[] = []
  let problem = ''
  list.forEach((x, i) => {
    const r = farmSchema.safeParse(x)
    if (r.success) farms.push(r.data)
    else if (!problem) {
      const issue = r.error.issues[0]
      problem =
        (list.length > 1 ? 'Farm ' + (i + 1) + ': ' : '') +
        (issue
          ? 'Problem: ' +
            issue.message +
            (issue.path.length ? ' (' + issue.path.join('.') + ')' : '') +
            '.'
          : 'Not a Farmwise farm.')
    }
  })
  return farms.length
    ? { ok: true, farms, skipped: list.length - farms.length }
    : { ok: false, message: problem }
}
