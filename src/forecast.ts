/**
 * Pure forecast logic: the Open-Meteo request, parsing, saved-forecast checks and the hedged
 * field-work hints. No React here so it can be unit-tested with plain Node.
 */
import { add, fmt } from './model.ts'
import type { Place } from './model.ts'

export type Day = {
  date: string
  code: number
  high: number
  low: number
  /** Highest rain chance (%); null when Open-Meteo has no value for that day. */
  chance: number | null
  /** Total precipitation (mm); null when unknown. */
  rain: number | null
  /** Daily max wind (km/h). Optional: forecasts saved by older versions lack it. */
  windMax?: number | null
  /** Daily max gusts (km/h). */
  gusts?: number | null
  /** Reference evapotranspiration, FAO-56 (mm). */
  et0?: number | null
  /** Hours with precipitation. */
  rainHours?: number | null
}
export type Forecast = {
  /** When it was downloaded (ms); 0 for the built-in sample. */
  time: number
  temp: number
  code: number
  humidity: number
  wind: number
  days: Day[]
  /** Days dropped from the front because the saved forecast started before today. */
  shifted?: number
}

/** Days requested, so a saved forecast still covers a week after a few days offline. */
export const FORECAST_DAYS = 10
/** Days shown. */
export const SHOWN_DAYS = 7
/** A saved forecast is used for up to this long (ms) when no new one can be downloaded. */
export const MAX_SAVED_AGE = 3 * 86400000
/** "Current" conditions are shown as current for this long (ms). */
export const CURRENT_MAX_AGE = 3 * 3600000

const DEFAULT_ENDPOINT = 'https://api.open-meteo.com/v1/forecast'
function endpoint(): string {
  try {
    // Replaced at build time; `import.meta.env` does not exist under plain Node.
    return import.meta.env.VITE_WEATHER_ENDPOINT || DEFAULT_ENDPOINT
  } catch {
    return DEFAULT_ENDPOINT
  }
}
export function weatherUrl(p: Place) {
  const params = new URLSearchParams({
    latitude: String(p.lat),
    longitude: String(p.lon),
    timezone: 'Africa/Lagos',
    forecast_days: String(FORECAST_DAYS),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,precipitation_hours',
  })
  return endpoint() + '?' + params
}

class WeatherShapeError extends Error {}
/** Required number: anything non-finite (missing, null, string) rejects it. */
function need(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new WeatherShapeError('Bad number')
  return Math.round(n)
}
/** Optional number: Open-Meteo returns null for some days/variables; keep that as null. */
function maybe(n: unknown, scale = 1): number | null {
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(n * scale) / scale : null
}
/** An optional daily variable; missing or short arrays read as "no value". */
function list(d: Record<string, unknown>, k: string): unknown[] {
  const v = d[k]
  return Array.isArray(v) ? v : []
}
const isDate = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)

/**
 * Validate and normalise an Open-Meteo forecast response; throws on a malformed body. At least
 * 7 complete days are required; later days with missing required values are dropped.
 */
export function parseForecast(json: unknown, now = Date.now()): Forecast {
  const body = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const c = body.current as Record<string, unknown> | undefined
  const d = body.daily as Record<string, unknown> | undefined
  if (!c || typeof c !== 'object' || !d || typeof d !== 'object')
    throw new WeatherShapeError('Missing current or daily data')
  const time = d.time
  if (!Array.isArray(time) || time.length < SHOWN_DAYS || !time.every(isDate))
    throw new WeatherShapeError('Missing daily dates')
  const [codes, highs, lows] = ['weather_code', 'temperature_2m_max', 'temperature_2m_min'].map((k) => {
    const v = d[k]
    if (!Array.isArray(v) || v.length < SHOWN_DAYS) throw new WeatherShapeError('Missing ' + k)
    return v
  })
  const chance = list(d, 'precipitation_probability_max'),
    rain = list(d, 'precipitation_sum'),
    wind = list(d, 'wind_speed_10m_max'),
    gusts = list(d, 'wind_gusts_10m_max'),
    et0 = list(d, 'et0_fao_evapotranspiration'),
    hours = list(d, 'precipitation_hours')
  const days: Day[] = []
  for (let i = 0; i < Math.min(time.length, FORECAST_DAYS); i++) {
    try {
      days.push({
        date: time[i],
        code: need(codes[i]),
        high: need(highs[i]),
        low: need(lows[i]),
        chance: maybe(chance[i]),
        rain: maybe(rain[i], 10),
        windMax: maybe(wind[i]),
        gusts: maybe(gusts[i]),
        et0: maybe(et0[i], 10),
        rainHours: maybe(hours[i]),
      })
    } catch (e) {
      if (i < SHOWN_DAYS) throw e
      break
    }
  }
  return {
    temp: need(c.temperature_2m),
    code: need(c.weather_code),
    humidity: need(c.relative_humidity_2m),
    wind: need(c.wind_speed_10m),
    days,
    time: now,
  }
}

/**
 * The forecast from `today` on (at most 7 days), or undefined when it does not include today.
 * `shifted` counts the days dropped from the front.
 */
export function fromToday(d: Forecast, today: string): Forecast | undefined {
  const i = d.days.findIndex((x) => x.date === today)
  if (i < 0) return undefined
  return { ...d, days: d.days.slice(i, i + SHOWN_DAYS), shifted: (d.shifted ?? 0) + i }
}

/**
 * A forecast saved earlier (parsed JSON from storage), checked and aligned to `today`; undefined
 * when it is unreadable, older than MAX_SAVED_AGE or does not include today.
 */
export function readSaved(saved: unknown, today: string, now = Date.now()): Forecast | undefined {
  const s = saved as Partial<Forecast> | null
  if (!s || typeof s !== 'object' || typeof s.time !== 'number' || !Array.isArray(s.days)) return
  if (now - s.time > MAX_SAVED_AGE || s.time > now + 3600000) return
  const ok = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
  if (![s.temp, s.code, s.humidity, s.wind].every(ok)) return
  if (!s.days.every((x) => x && isDate(x.date) && ok(x.code) && ok(x.high) && ok(x.low))) return
  const d = fromToday({ ...(s as Forecast), shifted: 0 }, today)
  // Keep a full week when possible; an almost-expired forecast still shows what is left.
  return d && d.days.length ? d : undefined
}

/** Whether the "current" temperature, humidity and wind still describe now. */
export function currentValid(d: Forecast, now = Date.now()): boolean {
  return d.time === 0 || (!d.shifted && now - d.time < CURRENT_MAX_AGE)
}

/** "just now", "5 min ago", "2 h ago", "3 days ago". */
export function ago(time: number, now = Date.now()) {
  const m = Math.max(0, Math.round((now - time) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return m + ' min ago'
  const h = Math.round(m / 60)
  if (h < 24) return h + ' h ago'
  const d = Math.round(h / 24)
  return d + (d === 1 ? ' day ago' : ' days ago')
}

export function condition(c: number) {
  return c === 0
    ? 'Clear sky'
    : c <= 2
      ? 'Partly cloudy'
      : c === 3
        ? 'Overcast'
        : c <= 48
          ? 'Fog or haze'
          : c < 60
            ? 'Drizzle'
            : c >= 95
              ? 'Thunderstorms'
              : 'Rain showers'
}

// ---------- Hints ----------
// Thresholds are rough rules of thumb for planning, not agronomic or label limits.
const STORM = 95
const HEAVY_MM = 20
const HOT_C = 36
const CALM_KMH = 15
const WINDY_KMH = 20

const storm = (x: Day) => x.code >= STORM
const heavy = (x: Day) => (x.rain ?? 0) >= HEAVY_MM || (x.chance ?? 0) >= 80
const wetDay = (x: Day) => (x.chance ?? 0) >= 60 || (x.rain ?? 0) >= 5
const windy = (x: Day) => (x.windMax ?? 0) > WINDY_KMH || (x.gusts ?? 0) >= 40
/** A day that looks calmer and drier: every value needed is known and low. */
export function calmDry(x: Day): boolean {
  return (
    x.windMax != null &&
    x.windMax <= CALM_KMH &&
    (x.gusts == null || x.gusts <= 30) &&
    x.chance != null &&
    x.chance < 40 &&
    (x.rain ?? 0) < 1 &&
    x.code < 51
  )
}
/** 'today', 'tomorrow' or 'Thu 24 Dec' for day `i` of a forecast that starts today. */
function when(d: Forecast, i: number) {
  return i === 0 ? 'today' : i === 1 ? 'tomorrow' : 'on ' + fmt(d.days[i].date, { weekday: 'short', day: 'numeric', month: 'short' })
}
const short = (date: string) => fmt(date, { weekday: 'short', day: 'numeric' })

export type Badge = { label: string; tone: 'good' | 'warn' | 'info' }
/** Short labels for one forecast day (shown under the day's row). */
export function dayBadges(x: Day): Badge[] {
  const out: Badge[] = []
  if (storm(x)) out.push({ label: 'Storms', tone: 'warn' })
  else if ((x.rain ?? 0) >= HEAVY_MM) out.push({ label: 'Heavy rain', tone: 'warn' })
  else if (wetDay(x)) out.push({ label: 'Rain likely', tone: 'info' })
  if (x.high >= HOT_C) out.push({ label: 'Very hot', tone: 'warn' })
  if (calmDry(x)) out.push({ label: 'Calmer, drier', tone: 'good' })
  else if (windy(x)) out.push({ label: 'Windy', tone: 'info' })
  return out
}

/** Dates in the shown week that look calmer and drier (see `calmDry`). */
export function sprayDays(d: Forecast): string[] {
  return d.days.slice(0, SHOWN_DAYS).filter(calmDry).map((x) => x.date)
}

export type WeekSummary = {
  days: number
  rainDays: number
  /** Total forecast rain (mm), null when no day has a value. */
  rain: number | null
  /** Total reference evapotranspiration (mm), null unless every day has a value. */
  et0: number | null
  hottest: Day
  text: string
  /** A hedged water-balance line, or '' when there is nothing useful to say. */
  water: string
}
export function weekSummary(d: Forecast): WeekSummary | undefined {
  const days = d.days.slice(0, SHOWN_DAYS)
  if (!days.length) return undefined
  const rainDays = days.filter(wetDay).length
  const known = days.filter((x) => x.rain != null)
  const rain = known.length ? Math.round(known.reduce((s, x) => s + (x.rain ?? 0), 0)) : null
  const et0 = days.length && days.every((x) => x.et0 != null)
    ? Math.round(days.reduce((s, x) => s + (x.et0 ?? 0), 0))
    : null
  const hottest = days.reduce((a, b) => (b.high > a.high ? b : a), days[0])
  const n = days.length
  const text =
    (rainDays ? 'Rain likely on ' + rainDays + ' of ' + n + ' days' : 'No day with a strong rain signal') +
    (rain !== null ? ', about ' + rain + ' mm in total' : '') +
    '. Hottest: ' + hottest.high + '°C ' + (hottest === days[0] ? 'today' : 'on ' + short(hottest.date)) + '.'
  let water = ''
  if (et0 !== null && rain !== null && et0 >= 10) {
    if (rain < et0 / 2)
      water =
        'Forecast rain (' + rain + ' mm) is well below the reference water use (about ' + et0 +
        ' mm), so soils are likely to dry. Check moisture at root depth; irrigated fields may need water.'
    else if (rain > et0 * 1.5)
      water =
        'Forecast rain (' + rain + ' mm) is above the reference water use (about ' + et0 +
        ' mm). Check drainage in low spots.'
  }
  return { days: n, rainDays, rain, et0, hottest, text, water }
}

/** One short action line for the overview weather card. */
export function headline(d?: Forecast): string {
  if (!d || !d.days.length) return ''
  const near = d.days.slice(0, 2)
  const i = (test: (x: Day) => boolean) => near.findIndex(test)
  let k: number
  if ((k = i(storm)) >= 0) return 'Storms possible ' + when(d, k) + '. Cover harvested produce; avoid spraying.'
  if ((k = i(heavy)) >= 0) return 'Heavy rain possible ' + when(d, k) + '. Consider holding fertilizer and spraying.'
  if ((k = i(wetDay)) >= 0) return 'Rain likely ' + when(d, k) + '. Plan spraying and fertilizer around it.'
  if (d.days[0].high >= HOT_C) return 'Very hot today. Do heavy work early; check water for seedlings.'
  if (windy(d.days[0])) return 'Windy today. Spray drift is more likely.'
  const week = d.days.slice(0, SHOWN_DAYS)
  if (week.length >= SHOWN_DAYS && week.every((x) => x.chance !== null && x.chance < 30 && (x.rain ?? 0) < 1))
    return 'Dry week ahead. Check soil moisture before planting or fertilizer.'
  return 'No strong rain or wind signal today. Check the field before you start.'
}

export function weatherTip(d?: Forecast) {
  if (!d) return 'Check a local forecast and soil moisture before field work.'
  const k = d.days.slice(0, 2).findIndex((x) => (x.chance ?? 0) >= 60 || (x.rain ?? 0) >= 10)
  return k >= 0
    ? 'Rain risk ' + when(d, k) + '. Check runoff risk before applying fertilizer. Keep harvested produce covered.'
    : 'No strong rain signal in the next two days. Check root-zone moisture before irrigation or fertilizer application.'
}

/**
 * A deliberately hedged spraying hint from current wind (only while it is recent), today's max
 * wind and today/tomorrow rain. Thresholds are rough rules of thumb, not label rates.
 */
export function sprayTip(d?: Forecast, now = Date.now()) {
  if (!d) return 'Check wind and rain in the field before spraying. Follow the product label.'
  const near = d.days.slice(0, 2)
  const live = currentValid(d, now)
  const windNow = live && d.wind > CALM_KMH
  const isWindy = windNow || (d.days[0].windMax ?? 0) > WINDY_KMH
  const wet = near.some((x) => (x.chance ?? 0) >= 50 || (x.rain ?? 0) >= 5)
  const unknown = near.some((x) => x.chance === null)
  const label = ' Follow the product label and confirm with an extension officer.'
  const breeze = windNow
    ? 'wind is about ' + d.wind + ' km/h now (above roughly 15 km/h)'
    : 'wind may reach about ' + d.days[0].windMax + ' km/h at some point today'
  if (isWindy && wet)
    return 'Spraying: ' + breeze + ' and rain looks possible today or tomorrow. Drift and wash-off are more likely, so consider waiting.' + label
  if (isWindy) return 'Spraying: ' + breeze + '. Drift is more likely, so consider waiting for calmer conditions.' + label
  if (wet)
    return 'Spraying: rain looks possible today or tomorrow and may wash products off leaves. Consider waiting for a drier spell.' + label
  return (
    'Spraying: no strong wind or rain signal in this forecast' +
    (unknown ? ' (some rain chances are missing)' : '') +
    '. Still check conditions in the field before you start.' +
    label
  )
}

/** Fixed forecast for the demo farm (time 0 marks it as a sample). */
export function sampleForecast(today: string): Forecast {
  return {
    temp: 28,
    code: 2,
    humidity: 68,
    wind: 12,
    time: 0,
    days: [20, 30, 60, 70, 25, 10, 10].map((chance, i) => ({
      date: add(today, i),
      code: [2, 3, 61, 95, 2, 1, 0][i],
      chance,
      high: [32, 33, 30, 27, 29, 32, 34][i],
      low: 21 + (i % 3),
      rain: [0, 1, 6, 18, 0, 0, 0][i],
      windMax: [14, 16, 22, 25, 15, 12, 11][i],
      gusts: [24, 28, 38, 45, 27, 22, 20][i],
      et0: [4.6, 4.2, 3.1, 2.8, 4, 4.8, 5][i],
      rainHours: [0, 1, 4, 6, 0, 0, 0][i],
    })),
  }
}
