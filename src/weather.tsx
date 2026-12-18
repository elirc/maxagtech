import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  CloudRain,
  Droplets,
  MapPin,
  Wind,
  Sun,
  Cloud,
  CloudLightning,
  CloudFog,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import { add, fmt, type Place } from './model'

type Day = {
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
}
type Forecast = {
  time: number
  temp: number
  code: number
  humidity: number
  wind: number
  days: Day[]
}
export function weatherUrl(p: Place) {
  const params = new URLSearchParams({
    latitude: String(p.lat),
    longitude: String(p.lon),
    timezone: 'Africa/Lagos',
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max',
  })
  return (
    (import.meta.env.VITE_WEATHER_ENDPOINT || 'https://api.open-meteo.com/v1/forecast') +
    '?' +
    params
  )
}
class WeatherShapeError extends Error {}
/** Required number: anything non-finite (missing, null, string) rejects the whole forecast. */
function need(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new WeatherShapeError('Bad number')
  return Math.round(n)
}
/** Optional number: Open-Meteo returns null for some days/variables; keep that as null. */
function maybe(n: unknown, scale = 1): number | null {
  return typeof n === 'number' && Number.isFinite(n) ? Math.round(n * scale) / scale : null
}
function list(d: Record<string, unknown>, k: string, length: number): unknown[] {
  const v = d[k]
  // Optional variables may be missing entirely; treat that as "no values".
  return Array.isArray(v) && v.length >= length ? v : Array(length).fill(null)
}
/** Validate and normalise an Open-Meteo forecast response; throws on a malformed body. */
export function parseForecast(json: unknown, now = Date.now()): Forecast {
  const body = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const c = body.current as Record<string, unknown> | undefined
  const d = body.daily as Record<string, unknown> | undefined
  if (!c || typeof c !== 'object' || !d || typeof d !== 'object')
    throw new WeatherShapeError('Missing current or daily data')
  const time = d.time
  if (!Array.isArray(time) || time.length < 7 || !time.every((x) => typeof x === 'string'))
    throw new WeatherShapeError('Missing daily dates')
  const required = ['weather_code', 'temperature_2m_max', 'temperature_2m_min'].map((k) => {
    const v = d[k]
    if (!Array.isArray(v) || v.length < 7) throw new WeatherShapeError('Missing ' + k)
    return v
  })
  const [codes, highs, lows] = required
  const chance = list(d, 'precipitation_probability_max', 7),
    rain = list(d, 'precipitation_sum', 7),
    wind = list(d, 'wind_speed_10m_max', 7)
  const days: Day[] = (time as string[]).slice(0, 7).map((date, i) => ({
    date,
    code: need(codes[i]),
    high: need(highs[i]),
    low: need(lows[i]),
    chance: maybe(chance[i]),
    rain: maybe(rain[i], 10),
    windMax: maybe(wind[i]),
  }))
  return {
    temp: need(c.temperature_2m),
    code: need(c.weather_code),
    humidity: need(c.relative_humidity_2m),
    wind: need(c.wind_speed_10m),
    days,
    time: now,
  }
}
async function fetchWeather(key: string, signal: AbortSignal): Promise<Forecast> {
  const response = await fetch(key, { signal })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return parseForecast(await response.json())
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
function useOnline() {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  )
  useEffect(() => {
    const on = () => setOnline(true),
      off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
export function useWeather(p: Place, today: string, sample = false) {
  const key = weatherUrl(p)
  const online = useOnline()
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (sample) return
    const timer = setInterval(() => {
      if (!document.hidden && navigator.onLine) setVersion((v) => v + 1)
    }, 1800000)
    const refresh = () => setVersion((v) => v + 1)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
    }
  }, [sample])
  const [result, setResult] = useState<{ key: string; data?: Forecast; status: string }>()
  useEffect(() => {
    if (sample) return
    const ctrl = new AbortController()
    let cached: Forecast | undefined
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        Array.isArray(saved?.days) &&
        saved.days.length === 7 &&
        saved.days[0]?.date === today &&
        typeof saved.time === 'number' &&
        Date.now() - saved.time < 86400000
      )
        cached = saved
    } catch {}
    if (!version && cached && Date.now() - cached.time < 1800000) {
      setResult({ key, data: cached, status: 'Updated' })
      return
    }
    if (!navigator.onLine) {
      setResult({ key, data: cached, status: cached ? 'Saved forecast' : 'Offline' })
      return
    }
    setResult({ key, data: cached, status: 'Updating' })
    const timer = setTimeout(() => ctrl.abort(), 12000)
    let active = true
    fetchWeather(key, ctrl.signal)
      .then((data) => {
        if (!active) return
        if (data.days[0].date !== today) throw Error('Stale forecast date')
        setResult({ key, data, status: 'Updated' })
        try {
          localStorage.setItem(key, JSON.stringify(data))
        } catch {}
      })
      .catch(() => {
        if (active)
          setResult({
            key,
            data: cached,
            status: cached ? 'Saved forecast' : navigator.onLine ? 'Unavailable' : 'Offline',
          })
      })
      .finally(() => clearTimeout(timer))
    return () => {
      active = false
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [key, today, sample, version])
  const data: Forecast | undefined = sample
    ? {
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
        })),
      }
    : result?.key === key
      ? result.data
      : undefined
  return {
    data,
    status: sample ? 'Sample weather' : result?.key === key ? result.status : 'Updating',
    /** False when the browser reports no network connection. */
    online: sample ? true : online,
    refresh: () => setVersion((v) => v + 1),
  }
}
type Weather = ReturnType<typeof useWeather>
function condition(c: number) {
  return c === 0
    ? 'Clear sky'
    : c <= 2
      ? 'Partly cloudy'
      : c === 3
        ? 'Overcast'
        : c <= 48
          ? 'Fog'
          : c < 60
            ? 'Drizzle'
            : c >= 95
              ? 'Thunderstorms'
              : 'Rain showers'
}
function SymbolIcon({ code, size = 24 }: { code: number; size?: number }) {
  if (code === 1 || code === 2)
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="Partly cloudy">
        <g stroke="#ffca45" strokeWidth="3.6" strokeLinecap="round">
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M24 3v5" transform={'rotate(' + 45 * i + ' 24 25)'} />
          ))}
        </g>
        <circle cx="24" cy="25" r="13" fill="#ffcc49" />
        <path
          d="M17 55a10 10 0 0 1 0-20q2-7 10-6a15 15 0 0 1 29 7 10 10 0 0 1-4 19Z"
          fill={size > 40 ? 'white' : '#98b2bf'}
        />
      </svg>
    )
  const Icon =
    code === 0
      ? Sun
      : code === 3
        ? Cloud
        : code <= 48
          ? CloudFog
          : code >= 95
            ? CloudLightning
            : CloudRain
  return <Icon size={size} color={code === 0 ? '#ffbd37' : 'currentColor'} />
}
/** Short label for the status line: "Saved 2 h ago", "Offline", "Updating"… */
function statusLabel(w: Weather) {
  const d = w.data
  if (w.status === 'Sample weather') return w.status
  if (!w.online) return d?.time ? 'Offline · saved ' + ago(d.time) : 'Offline'
  if (w.status === 'Saved forecast' && d?.time) return 'Saved ' + ago(d.time)
  return w.status
}
const pct = (n: number | null) => (n === null ? '–' : n + '%')
const mm = (n: number | null) => (n === null ? '–' : n + ' mm')
export function WeatherCard({
  weather: w,
  p,
  location,
  forecast,
}: {
  weather: Weather
  p: Place
  location: () => void
  forecast: () => void
}) {
  const d = w.data
  return (
    <section className="hero" aria-label="Current weather">
      <button className="where" onClick={location} title="Change location">
        <MapPin size={18} />
        <span>{p.label}</span>
        <ChevronDown size={16} />
      </button>
      {d ? (
        <>
          <div className="temperature">
            <SymbolIcon code={d.code} size={59} />
            <b>{d.temp}°C</b>
            <div>
              {condition(d.code)}
              <small>
                H {d.days[0].high}° &nbsp; L {d.days[0].low}°
              </small>
            </div>
          </div>
          <div className="metrics">
            <span>
              <CloudRain aria-hidden />
              {pct(d.days[0].chance)} rain
            </span>
            <span>
              <Droplets aria-hidden />
              {d.humidity}% humidity
            </span>
            <span>
              <Wind aria-hidden />
              {d.wind} km/h
            </span>
          </div>
        </>
      ) : (
        <p>
          {w.status === 'Updating'
            ? 'Getting local forecast…'
            : !w.online
              ? 'You are offline. The forecast will update when you reconnect.'
              : 'Weather unavailable'}
        </p>
      )}
      <div className="heroLinks">
        <button onClick={forecast}>
          7-day forecast <ArrowRight size={16} />
        </button>
        {(w.status !== 'Updated' || !w.online) && (
          <small className="fw-wstatus" role="status">
            {!w.online && <WifiOff size={13} aria-hidden />}
            {statusLabel(w)}
          </small>
        )}
      </div>
    </section>
  )
}
export function ForecastPanel({ w, p }: { w: Weather; p: Place }) {
  const d = w.data
  return (
    <>
      <div className="between">
        <strong>{p.label}</strong>
        {d?.time !== 0 && (
          <button className="link fw-refresh" onClick={w.refresh} disabled={!w.online}>
            <RefreshCw size={15} aria-hidden /> Refresh
          </button>
        )}
      </div>
      <p className="muted" role="status">
        {!w.online && <WifiOff size={14} aria-hidden className="fw-inline-icon" />}
        {d?.time
          ? (w.online
              ? w.status === 'Updated'
                ? 'Updated '
                : w.status + ' · '
              : 'Offline · saved ') +
            ago(d.time) +
            ' (' +
            new Date(d.time).toLocaleTimeString('en-GB', {
              timeZone: 'Africa/Lagos',
              timeStyle: 'short',
            }) +
            ' WAT)'
          : d
            ? w.status + ' · For demonstration only'
            : w.online
              ? w.status + ' · Check your connection'
              : 'Offline · The forecast needs a connection to update'}
      </p>
      {d && (
        <>
          <div className="days fw-days" role="table" aria-label={'7-day forecast for ' + p.label}>
            <div className="fw-dayhead" role="row">
              <span role="columnheader">Day</span>
              <span role="columnheader">
                <span className="fw-sr">Conditions</span>
              </span>
              <span role="columnheader">High / low</span>
              <span role="columnheader">
                Chance<span className="fw-sr"> of rain</span>
              </span>
              <span role="columnheader">Rain</span>
            </div>
            {d.days.map((x, i) => (
              <div key={x.date} role="row">
                <b role="cell">
                  {i ? (
                    <>
                      {fmt(x.date, { weekday: 'short', day: 'numeric' })}
                      <span className="fw-month"> {fmt(x.date, { month: 'short' })}</span>
                    </>
                  ) : (
                    'Today'
                  )}
                </b>
                <span role="cell" title={condition(x.code)}>
                  <SymbolIcon code={x.code} />
                  <span className="fw-sr">{condition(x.code)}</span>
                </span>
                <span role="cell">
                  {x.high}° / {x.low}°
                </span>
                <span role="cell">{pct(x.chance)}</span>
                <span role="cell">{mm(x.rain)}</span>
              </div>
            ))}
          </div>
          <p className="muted">
            High / low in °C, highest rain chance and total precipitation. “–” means no value was
            provided. All dates use Nigerian time.
          </p>
          <div className="tip">{weatherTip(d)}</div>
          <div className="tip fw-spray">
            <b>Field work</b>
            <p>{sprayTip(d)}</p>
          </div>
        </>
      )}
      {d?.time !== 0 && (
        <p>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Weather by Open-Meteo ↗
          </a>
        </p>
      )}
    </>
  )
}
export function weatherTip(d?: Forecast) {
  if (!d) return 'Check a local forecast and soil moisture before field work.'
  const wet = d.days.slice(0, 2).find((x) => (x.chance ?? 0) >= 60 || (x.rain ?? 0) >= 10)
  return wet
    ? 'Rain risk on ' +
        fmt(wet.date) +
        '. Check runoff risk before applying fertilizer. Keep harvested produce covered.'
    : 'No strong rain signal in the next two days. Check root-zone moisture before irrigation or fertilizer application.'
}
/**
 * A deliberately hedged spraying hint from current wind, today's max wind and
 * today/tomorrow rain. Thresholds are rough rules of thumb, not label rates.
 */
export function sprayTip(d?: Forecast) {
  if (!d) return 'Check wind and rain in the field before spraying. Follow the product label.'
  const near = d.days.slice(0, 2)
  const windy = d.wind > 15 || (d.days[0].windMax ?? 0) > 20
  const wet = near.some((x) => (x.chance ?? 0) >= 50 || (x.rain ?? 0) >= 5)
  const unknown = near.some((x) => x.chance === null)
  const label = ' Follow the product label and confirm with an extension officer.'
  const breeze =
    d.wind > 15
      ? 'wind is about ' + d.wind + ' km/h now (above roughly 15 km/h)'
      : 'wind may reach about ' + d.days[0].windMax + ' km/h later today'
  if (windy && wet)
    return (
      'Spraying: ' +
      breeze +
      ' and rain looks possible today or tomorrow. Drift and wash-off are more likely, so consider waiting.' +
      label
    )
  if (windy)
    return (
      'Spraying: ' +
      breeze +
      '. Drift is more likely, so consider waiting for calmer conditions.' +
      label
    )
  if (wet)
    return (
      'Spraying: rain looks possible today or tomorrow and may wash products off leaves. Consider waiting for a drier spell.' +
      label
    )
  return (
    'Spraying: no strong wind or rain signal in this forecast' +
    (unknown ? ' (some rain chances are missing)' : '') +
    '. Still check conditions in the field before you start.' +
    label
  )
}
