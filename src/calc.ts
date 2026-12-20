/**
 * Pure maths for the farm calculators. Every function takes plain numbers and returns 0 or null
 * (never NaN or Infinity) when an input is missing, zero or negative. Results are planning
 * figures: rates themselves always come from the product label, soil results or local advice.
 */

/** Parse a number typed into a form ('' or anything unreadable is 0). */
export function toNum(s: string | number | null | undefined): number {
  const n = typeof s === 'number' ? s : Number(String(s ?? '').trim() || 0)
  return Number.isFinite(n) ? n : 0
}
/** Round to `d` decimal places without float noise such as 0.30000000000000004. */
export function round(n: number, d = 2): number {
  if (!Number.isFinite(n)) return 0
  const f = 10 ** d
  return Math.round(Number((n * f).toFixed(6))) / f
}
const pos = (...n: number[]) => n.every((x) => Number.isFinite(x) && x > 0)

// ---------- Area ----------
export const ACRE_HA = 0.40468564224
export const SQFT_M2 = 0.09290304
export type AreaUnit = 'ha' | 'acre' | 'm2' | 'ft2'
const perHa: Record<AreaUnit, number> = { ha: 1, acre: ACRE_HA, m2: 1e-4, ft2: SQFT_M2 * 1e-4 }
/** Hectares in `value` of `unit`. */
export function hectares(value: number, unit: AreaUnit): number {
  return pos(value) ? value * perHa[unit] : 0
}
/** Hectares in a rectangle measured in metres or feet. */
export function rectangleHa(length: number, width: number, unit: 'm' | 'ft' = 'm'): number {
  return pos(length, width) ? hectares(length * width, unit === 'm' ? 'm2' : 'ft2') : 0
}
/** The same area in hectares, acres and square metres. */
export function areaUnits(ha: number): { ha: number; acres: number; m2: number } {
  return pos(ha) ? { ha, acres: ha / ACRE_HA, m2: ha * 1e4 } : { ha: 0, acres: 0, m2: 0 }
}

// ---------- Fertilizer ----------
/**
 * Product needed per hectare to supply `nutrientKgHa` of one nutrient from a product that
 * contains `percent` of it (as printed on the bag, e.g. 46 for urea N). 0 when not computable.
 */
export function productForNutrient(nutrientKgHa: number, percent: number): number {
  return pos(nutrientKgHa, percent) && percent <= 100 ? nutrientKgHa / (percent / 100) : 0
}
/** Nutrients supplied per hectare by `rateKgHa` of a product with the given grade (percent). */
export function nutrientsSupplied(
  rateKgHa: number,
  grade: { n: number; p: number; k: number },
): { n: number; p: number; k: number } {
  const r = pos(rateKgHa) ? rateKgHa : 0
  return { n: (r * grade.n) / 100, p: (r * grade.p) / 100, k: (r * grade.k) / 100 }
}
/** Total product, whole bags to buy and their cost (0 without a bag price) for an area. */
export function fertilizerNeed(
  areaHa: number,
  rateKgHa: number,
  bagKg: number,
  bagPrice = 0,
): { kg: number; bags: number; cost: number } {
  if (!pos(areaHa, rateKgHa)) return { kg: 0, bags: 0, cost: 0 }
  const kg = round(areaHa * rateKgHa, 3)
  const bags = pos(bagKg) ? Math.ceil(Number((kg / bagKg).toFixed(9))) : 0
  return { kg, bags, cost: pos(bagPrice) ? round(bags * bagPrice, 2) : 0 }
}

// ---------- Plants and seed ----------
/** Stands (hills) and plants per hectare from row spacing and spacing in the row, both in cm. */
export function plantPopulation(
  rowCm: number,
  inRowCm: number,
  perStand = 1,
): { stands: number; plants: number } {
  if (!pos(rowCm, inRowCm)) return { stands: 0, plants: 0 }
  const stands = 1e8 / (rowCm * inRowCm) // 1 ha = 100,000,000 cm²
  return { stands, plants: stands * (pos(perStand) ? perStand : 1) }
}
/** Seed weight in kg for `seeds` seeds when 1,000 seeds weigh `thousandSeedG` grams. */
export function seedKg(seeds: number, thousandSeedG: number): number {
  return pos(seeds, thousandSeedG) ? (seeds * thousandSeedG) / 1e6 : 0
}
/** Grams of product per stand when `rateKgHa` is spread over `standsPerHa` stands. */
export function gramsPerStand(rateKgHa: number, standsPerHa: number): number {
  return pos(rateKgHa, standsPerHa) ? (rateKgHa * 1000) / standsPerHa : 0
}

// ---------- Profit ----------
/**
 * Break-even figures. `costs` in naira, `kg` the (expected) harvest, `price` naira per kg.
 * Each figure is null when the inputs it needs are missing.
 */
export function breakEven(
  costs: number,
  kg: number,
  price: number,
): { price: number | null; kg: number | null; balance: number | null } {
  const c = Number.isFinite(costs) && costs > 0 ? costs : 0
  return {
    price: pos(kg) ? c / kg : null,
    kg: pos(price) ? c / price : null,
    balance: pos(kg, price) ? kg * price - c : null,
  }
}

// ---------- Spray mix ----------
/**
 * Knapsack arithmetic from the label rate per hectare (L or kg of product), the spray volume
 * (litres of mix per hectare, from calibration) and the tank size in litres.
 * `perTank` is in the label unit (multiply by 1000 for mL or g).
 */
export function sprayMix(
  ratePerHa: number,
  volumeLHa: number,
  tankL: number,
  areaHa: number,
): { tanksPerHa: number; perTank: number; tanks: number; product: number; water: number } {
  if (!pos(ratePerHa, volumeLHa, tankL)) return { tanksPerHa: 0, perTank: 0, tanks: 0, product: 0, water: 0 }
  const tanksPerHa = volumeLHa / tankL
  const area = pos(areaHa) ? areaHa : 0
  return {
    tanksPerHa,
    perTank: ratePerHa / tanksPerHa,
    tanks: area ? Math.ceil(Number(((volumeLHa * area) / tankL).toFixed(9))) : 0,
    product: ratePerHa * area,
    water: volumeLHa * area,
  }
}

// ---------- Repeating tasks ----------
export type Repeat = 'week' | '2weeks' | 'month'
/**
 * `times` dates starting at `start` (YYYY-MM-DD), one week, two weeks or one calendar month
 * apart. Monthly repeats keep the day of the month, or use the month's last day when it is
 * shorter (31 Jan → 28 Feb → 31 Mar). Invalid input gives [].
 */
export function repeatDates(start: string, every: Repeat, times: number): string[] {
  const t = Date.parse(start)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(t)) return []
  const n = Math.min(52, Math.max(0, Math.floor(times)))
  const out: string[] = []
  const [y, m, d] = start.split('-').map(Number)
  for (let i = 0; i < n; i++) {
    let date: Date
    if (every === 'month') {
      const last = new Date(Date.UTC(y, m - 1 + i + 1, 0)).getUTCDate()
      date = new Date(Date.UTC(y, m - 1 + i, Math.min(d, last)))
    } else date = new Date(t + 86400000 * i * (every === 'week' ? 7 : 14))
    const s = date.toISOString().slice(0, 10)
    if (s > '2200-12-31') break
    out.push(s)
  }
  return out
}
