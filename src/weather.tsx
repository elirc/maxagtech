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
} from 'lucide-react'
import { add, fmt, type Place } from './model'

type Day = { date: string; code: number; high: number; low: number; chance: number; rain: number }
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
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum',
  })
  return (
    (import.meta.env.VITE_WEATHER_ENDPOINT || 'https://api.open-meteo.com/v1/forecast') +
    '?' +
    params
  )
}
async function fetchWeather(key: string, signal: AbortSignal): Promise<Forecast> {
  const response = await fetch(key, { signal })
  if (!response.ok) throw Error()
  const { current: c, daily: d } = await response.json()
  const round = (n: number) => {
    if (!Number.isFinite(n)) throw Error()
    return Math.round(n)
  }
  const days = d.time.map((date: string, i: number) => ({
    date,
    code: round(d.weather_code[i]),
    high: round(d.temperature_2m_max[i]),
    low: round(d.temperature_2m_min[i]),
    chance: round(d.precipitation_probability_max[i]),
    rain: round(d.precipitation_sum[i] * 10) / 10,
  }))
  if (days.length !== 7) throw Error()
  return {
    temp: round(c.temperature_2m),
    code: round(c.weather_code),
    humidity: round(c.relative_humidity_2m),
    wind: round(c.wind_speed_10m),
    days,
    time: Date.now(),
  }
}
export function useWeather(p: Place, today: string, sample = false) {
  const key = weatherUrl(p)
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
      if (saved?.days[0].date === today && Date.now() - saved.time < 86400000) cached = saved
    } catch {}
    if (!version && cached && Date.now() - cached.time < 1800000) {
      setResult({ key, data: cached, status: 'Updated' })
      return
    }
    setResult({ key, data: cached, status: 'Updating' })
    const timer = setTimeout(() => ctrl.abort(), 12000)
    let active = true
    fetchWeather(key, ctrl.signal)
      .then((data) => {
        if (!active || data.days[0].date !== today) throw Error()
        setResult({ key, data, status: 'Updated' })
        try {
          localStorage.setItem(key, JSON.stringify(data))
        } catch {}
      })
      .catch(() => {
        if (active)
          setResult({ key, data: cached, status: cached ? 'Saved forecast' : 'Unavailable' })
      })
      .finally(() => clearTimeout(timer))
    return () => {
      active = false
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [key, today, sample, version])
  const data = sample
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
        })),
      }
    : result?.key === key
      ? result.data
      : undefined
  return {
    data,
    status: sample ? 'Sample weather' : result?.key === key ? result.status : 'Updating',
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
    <section className="hero">
      <button className="where" onClick={location}>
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
              <CloudRain />
              {d.days[0].chance}% rain
            </span>
            <span>
              <Droplets />
              {d.humidity}% humidity
            </span>
            <span>
              <Wind />
              {d.wind} km/h
            </span>
          </div>
        </>
      ) : (
        <p>{w.status === 'Updating' ? 'Getting local forecast…' : 'Weather unavailable'}</p>
      )}
      <div className="heroLinks">
        <button onClick={forecast}>
          7-day forecast <ArrowRight size={16} />
        </button>
        {w.status !== 'Updated' && <small>{w.status}</small>}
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
          <button className="link" onClick={w.refresh}>
            <RefreshCw size={15} /> Refresh
          </button>
        )}
      </div>
      <p className="muted">
        {w.status}{' '}
        {d?.time
          ? new Date(d.time).toLocaleTimeString('en-GB', {
              timeZone: 'Africa/Lagos',
              timeStyle: 'short',
            }) + ' WAT'
          : d
            ? '· For demonstration only'
            : '· Check your connection'}
      </p>
      {d && (
        <>
          <div className="days">
            {d.days.map((x, i) => (
              <div key={x.date}>
                <b>
                  {i ? fmt(x.date, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Today'}
                </b>
                <span title={condition(x.code)}>
                  <SymbolIcon code={x.code} />
                </span>
                <span>
                  {x.high}° / {x.low}°
                </span>
                <span>{x.chance}%</span>
                <span>{x.rain} mm</span>
              </div>
            ))}
          </div>
          <p className="muted">
            High / low in °C, highest rain chance and total precipitation. All dates use Nigerian
            time.
          </p>
          <div className="tip">{weatherTip(d)}</div>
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
  const wet = d.days.slice(0, 2).find((x) => x.chance >= 60 || x.rain >= 10)
  return wet
    ? 'Rain risk on ' +
        fmt(wet.date) +
        '. Check runoff risk before applying fertilizer. Keep harvested produce covered.'
    : 'No strong rain signal in the next two days. Check root-zone moisture before irrigation or fertilizer application.'
}
