import { useEffect, useMemo, useState } from 'react'
import ArrowRight from 'lucide-react/icons/arrow-right'
import ChevronDown from 'lucide-react/icons/chevron-down'
import CloudRain from 'lucide-react/icons/cloud-rain'
import Droplets from 'lucide-react/icons/droplets'
import MapPin from 'lucide-react/icons/map-pin'
import Wind from 'lucide-react/icons/wind'
import Sun from 'lucide-react/icons/sun'
import Cloud from 'lucide-react/icons/cloud'
import CloudSun from 'lucide-react/icons/cloud-sun'
import CloudDrizzle from 'lucide-react/icons/cloud-drizzle'
import CloudLightning from 'lucide-react/icons/cloud-lightning'
import CloudFog from 'lucide-react/icons/cloud-fog'
import RefreshCw from 'lucide-react/icons/refresh-cw'
import WifiOff from 'lucide-react/icons/wifi-off'
import { fmt, type Place } from './model'
import {
  ago,
  condition,
  currentValid,
  dayBadges,
  fromToday,
  headline,
  parseForecast,
  readSaved,
  sampleForecast,
  sprayDays,
  sprayTip,
  weatherTip,
  weatherUrl,
  weekSummary,
  type Forecast,
} from './forecast'
import './forms.css'

// Pure forecast logic lives in forecast.ts; these re-exports keep older imports working.
export {
  ago,
  headline,
  parseForecast,
  sprayTip,
  weatherTip,
  weatherUrl,
  weekSummary,
} from './forecast'
export type { Day, Forecast } from './forecast'

async function fetchWeather(key: string, signal: AbortSignal): Promise<Forecast> {
  const response = await fetch(key, { signal })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return parseForecast(await response.json())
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
/** The current time, refreshed every `ms` so "5 min ago" labels stay true. */
function useNow(ms = 60000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(i)
  }, [ms])
  return now
}
export type WeatherStatus =
  | 'Updated'
  | 'Updating'
  | 'Saved forecast'
  | 'Offline'
  | 'Unavailable'
  | 'Date mismatch'
  | 'Sample weather'
type Result = { key: string; today: string; data?: Forecast; status: WeatherStatus; serverDate?: string }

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
  const [result, setResult] = useState<Result>()
  useEffect(() => {
    if (sample) return
    const ctrl = new AbortController()
    let cached: Forecast | undefined
    try {
      cached = readSaved(JSON.parse(localStorage.getItem(key) || 'null'), today)
    } catch {}
    const set = (status: WeatherStatus, data = cached, serverDate?: string) =>
      setResult({ key, today, data, status, serverDate })
    if (!version && cached && !cached.shifted && Date.now() - cached.time < 1800000) {
      set('Updated')
      return
    }
    if (!navigator.onLine) {
      set(cached ? 'Saved forecast' : 'Offline')
      return
    }
    set('Updating')
    const timer = setTimeout(() => ctrl.abort(), 12000)
    let active = true
    fetchWeather(key, ctrl.signal)
      .then((raw) => {
        if (!active) return
        try {
          localStorage.setItem(key, JSON.stringify(raw))
        } catch {}
        const data = fromToday(raw, today)
        // The phone's date does not appear in the forecast: its clock is probably wrong.
        if (!data) set('Date mismatch', cached, raw.days[0]?.date)
        else set('Updated', data)
      })
      .catch(() => {
        if (active) set(cached ? 'Saved forecast' : navigator.onLine ? 'Unavailable' : 'Offline')
      })
      .finally(() => clearTimeout(timer))
    return () => {
      active = false
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [key, today, sample, version])
  const demo = useMemo(() => (sample ? sampleForecast(today) : undefined), [sample, today])
  const mine = result?.key === key && result.today === today ? result : undefined
  const status: WeatherStatus = sample ? 'Sample weather' : (mine?.status ?? 'Updating')
  return {
    data: sample ? demo : mine?.data,
    status,
    /** True while a download is in progress. */
    updating: status === 'Updating',
    /** First forecast date the server sent when it did not include the phone's date. */
    serverDate: mine?.serverDate,
    /** False when the browser reports no network connection. */
    online: sample ? true : online,
    refresh: () => setVersion((v) => v + 1),
  }
}
type Weather = ReturnType<typeof useWeather>

/** One icon style for every weather code; always decorative (the condition is in the text). */
function SymbolIcon({ code, size = 24 }: { code: number; size?: number }) {
  const Icon =
    code === 0
      ? Sun
      : code <= 2
        ? CloudSun
        : code === 3
          ? Cloud
          : code <= 48
            ? CloudFog
            : code < 60
              ? CloudDrizzle
              : code >= 95
                ? CloudLightning
                : CloudRain
  return <Icon size={size} aria-hidden className={'fw-wicon' + (code <= 2 ? ' fw-sunny' : '')} />
}
/** Short visible status for the overview card: "Saved 2 h ago", "Offline", "Updating"… */
function statusLabel(w: Weather, now: number) {
  const d = w.data
  if (w.status === 'Sample weather') return w.status
  if (!w.online) return d?.time ? 'Offline · saved ' + ago(d.time, now) : 'Offline'
  if (w.status === 'Date mismatch') return 'Check phone date'
  if ((w.status === 'Saved forecast' || w.status === 'Unavailable') && d?.time)
    return 'Saved ' + ago(d.time, now)
  return w.status === 'Unavailable' ? 'Unavailable' : w.status
}
/** Status word for screen readers; does not tick, so it is only announced when it changes. */
function spoken(w: Weather) {
  if (!w.online) return w.data ? 'Offline, showing a saved forecast' : 'Offline'
  return {
    Updated: 'Forecast updated',
    Updating: 'Updating forecast',
    'Saved forecast': 'Showing a saved forecast',
    Offline: 'Offline',
    Unavailable: 'Weather unavailable',
    'Date mismatch': 'Your phone date may be wrong',
    'Sample weather': 'Sample weather',
  }[w.status]
}
function mismatchText(w: Weather) {
  return (
    'The forecast starts on ' +
    (w.serverDate ? fmt(w.serverDate, { weekday: 'short', day: 'numeric', month: 'short' }) : 'another day') +
    ', which does not match the date on this phone. Check the date and time in your phone settings.'
  )
}
const pct = (n: number | null) => (n === null ? '–' : n + '%')
const mm = (n: number | null) => (n === null ? '–' : n + ' mm')
const canRetry = (w: Weather) =>
  w.online && (w.status === 'Unavailable' || w.status === 'Date mismatch' || w.status === 'Saved forecast')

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
  const now = useNow()
  const d = w.data
  const t0 = d?.days[0]
  // A saved forecast's "current" values are hours old: show today's forecast instead.
  const live = !!d && currentValid(d, now)
  const code = live ? d!.code : (t0?.code ?? 0)
  const line = headline(d)
  return (
    <section className="hero" aria-label="Current weather">
      <button className="where" onClick={location} title="Change location">
        <MapPin size={18} />
        <span>{p.label}</span>
        <ChevronDown size={16} />
      </button>
      {d && t0 ? (
        <>
          <div className="temperature">
            <SymbolIcon code={code} size={59} />
            <b>{live ? d.temp : t0.high}°C</b>
            <div>
              {condition(code)}
              <small>
                {live ? (
                  <>
                    H {t0.high}° &nbsp; L {t0.low}°
                  </>
                ) : (
                  <>Today’s high · low {t0.low}°</>
                )}
              </small>
            </div>
          </div>
          <div className="metrics">
            <span>
              <CloudRain aria-hidden />
              {pct(t0.chance)} rain
            </span>
            {live ? (
              <span>
                <Droplets aria-hidden />
                {d.humidity}% humidity
              </span>
            ) : (
              <span>
                <Droplets aria-hidden />
                {mm(t0.rain)}
              </span>
            )}
            <span>
              <Wind aria-hidden />
              {live
                ? d.wind + ' km/h'
                : t0.windMax != null
                  ? 'up to ' + t0.windMax + ' km/h'
                  : '–'}
            </span>
          </div>
          {line && <p className="fw-headline">{line}</p>}
        </>
      ) : (
        <p className="fw-heroMsg">
          {w.status === 'Updating'
            ? 'Getting local forecast…'
            : !w.online
              ? 'You are offline. The forecast will update when you reconnect.'
              : w.status === 'Date mismatch'
                ? 'Your phone’s date may be wrong, so the forecast cannot be matched to today.'
                : 'Weather unavailable. Check your connection and try again.'}
        </p>
      )}
      <div className={'heroLinks' + (d ? '' : ' fw-wrap')}>
        <button onClick={forecast} disabled={!d}>
          7-day forecast <ArrowRight size={16} />
        </button>
        {!d && canRetry(w) && <button onClick={w.refresh}>Try again</button>}
        {(w.status !== 'Updated' || !w.online) && (
          <small className="fw-wstatus" aria-hidden="true">
            {!w.online && <WifiOff size={13} aria-hidden />}
            {statusLabel(w, now)}
          </small>
        )}
        <span className="fw-sr" role="status">
          {w.status === 'Updated' && w.online ? '' : spoken(w)}
        </span>
      </div>
    </section>
  )
}

export function ForecastPanel({ w, p }: { w: Weather; p: Place }) {
  const now = useNow()
  const d = w.data
  const sample = d?.time === 0
  const summary = d && weekSummary(d)
  const calm = d ? sprayDays(d).filter((x) => x !== d.days[0]?.date) : []
  const saved = d?.time
    ? ago(d.time, now) +
      ' (' +
      new Date(d.time).toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', timeStyle: 'short' }) +
      ' WAT' +
      (now - d.time > 86400000 ? ', ' + fmt(new Date(d.time).toISOString().slice(0, 10)) : '') +
      ')'
    : ''
  return (
    <>
      <div className="between">
        <strong>{p.label}</strong>
        {!sample && (
          <button
            className="link fw-refresh"
            onClick={w.refresh}
            disabled={!w.online || w.updating}
            aria-busy={w.updating || undefined}
          >
            <RefreshCw size={15} aria-hidden className={w.updating ? 'fw-spin' : undefined} />
            {w.updating ? 'Updating…' : 'Refresh'}
          </button>
        )}
      </div>
      <p className="muted">
        <span className="fw-sr" role="status">
          {spoken(w)}
        </span>
        <span>
          {!w.online && <WifiOff size={14} aria-hidden className="fw-inline-icon" />}
          {d?.time
            ? (!w.online
                ? 'Offline · saved '
                : w.status === 'Updated'
                  ? 'Updated '
                  : w.status === 'Updating'
                    ? 'Updating… · saved '
                    : 'Saved ') + saved
            : d
              ? w.status + ' · For demonstration only'
              : !w.online
                ? 'Offline · The forecast needs a connection to update'
                : w.status === 'Updating'
                  ? 'Getting the forecast…'
                  : w.status === 'Date mismatch'
                    ? 'Forecast not matched to today'
                    : 'Weather unavailable · Check your connection and try again'}
        </span>
      </p>
      {w.status === 'Date mismatch' && <p className="warning">{mismatchText(w)}</p>}
      {d && (
        <>
          {summary && (
            <div className="tip fw-week">
              <b>This week</b>
              <p>{summary.text}</p>
              {summary.water && <p>{summary.water}</p>}
            </div>
          )}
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
              <span role="columnheader" className="fw-sr">
                Notes
              </span>
            </div>
            {d.days.map((x, i) => {
              const badges = dayBadges(x)
              return (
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
                  {badges.length > 0 && (
                    <span role="cell" className="fw-badges">
                      {badges.map((b) => (
                        <span key={b.label} className={'fw-badge fw-' + b.tone}>
                          {b.label}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <p className="muted">
            High / low in °C, highest rain chance and total precipitation. “–” means no value was
            provided. Labels such as “Calmer, drier” are rough guides from the daily forecast. All
            dates use Nigerian time.
            {summary?.et0 != null &&
              ' Reference water use (ET₀) is for short, well-watered grass; a crop’s real use depends on the crop and its stage.'}
          </p>
          <div className="tip">{weatherTip(d)}</div>
          <div className="tip fw-spray">
            <b>Field work</b>
            <p>{sprayTip(d, now)}</p>
            {calm.length > 0 && (
              <p>
                Calmer, drier days later in this forecast:{' '}
                {calm.map((x) => fmt(x, { weekday: 'short', day: 'numeric' })).join(', ')}. Check the
                wind in the field on the day.
              </p>
            )}
          </div>
        </>
      )}
      {!sample && (
        <p>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Weather by Open-Meteo ↗
          </a>
        </p>
      )}
    </>
  )
}
