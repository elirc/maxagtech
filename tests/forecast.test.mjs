import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ago,
  calmDry,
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
  CURRENT_MAX_AGE,
  MAX_SAVED_AGE,
} from '../src/forecast.ts'

const add = (s, n) => new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10)
const TODAY = '2026-12-18'
const NOW = Date.parse('2026-12-18T09:00:00Z')

/** The e2e fixture's shape: only the original daily variables. */
function body(days = 7, start = TODAY, extra = {}) {
  const time = Array.from({ length: days }, (_, i) => add(start, i))
  const fill = (a) => Array.from({ length: days }, (_, i) => a[i % a.length])
  return {
    current: { temperature_2m: 31.4, relative_humidity_2m: 54, wind_speed_10m: 9.6, weather_code: 1 },
    daily: {
      time,
      weather_code: fill([1, 2, 3, 61, 95, 0, 0]),
      temperature_2m_max: fill([33, 34, 32, 30, 29, 33, 35]),
      temperature_2m_min: fill([22, 23, 22, 21, 21, 22, 23]),
      precipitation_probability_max: fill([10, 20, null, 70, 80, 5, 0]),
      precipitation_sum: fill([0, 0.4, 1.2, 8, 14, 0, 0]),
      wind_speed_10m_max: fill([12, 14, 15, 18, 22, 11, 10]),
      ...extra,
    },
  }
}

test('weatherUrl asks for 10 days and the extra daily variables', () => {
  const u = new URL(weatherUrl({ label: 'Kano', lat: 12, lon: 8.52 }))
  assert.equal(u.origin + u.pathname, 'https://api.open-meteo.com/v1/forecast')
  assert.equal(u.searchParams.get('forecast_days'), '10')
  assert.equal(u.searchParams.get('timezone'), 'Africa/Lagos')
  for (const v of ['wind_gusts_10m_max', 'et0_fao_evapotranspiration', 'precipitation_hours'])
    assert.ok(u.searchParams.get('daily').includes(v), v)
})

test('parses the fixture shape: missing optional arrays become null', () => {
  const d = parseForecast(body(), NOW)
  assert.equal(d.days.length, 7)
  assert.equal(d.temp, 31)
  assert.equal(d.time, NOW)
  assert.equal(d.days[2].chance, null)
  assert.equal(d.days[1].rain, 0.4)
  assert.equal(d.days[0].gusts, null)
  assert.equal(d.days[0].et0, null)
  assert.equal(d.days[0].rainHours, null)
})

test('parses 10 days with extra variables; bad later days are dropped, bad early days reject', () => {
  const extra = {
    wind_gusts_10m_max: Array(10).fill(25),
    et0_fao_evapotranspiration: Array(10).fill(4.44),
    precipitation_hours: Array(10).fill(2),
  }
  const d = parseForecast(body(10, TODAY, extra), NOW)
  assert.equal(d.days.length, 10)
  assert.equal(d.days[9].et0, 4.4)
  assert.equal(d.days[9].gusts, 25)
  const late = body(10)
  late.daily.temperature_2m_max[8] = null
  assert.equal(parseForecast(late).days.length, 8)
  const early = body(10)
  early.daily.temperature_2m_max[3] = null
  assert.throws(() => parseForecast(early))
  assert.throws(() => parseForecast({}))
  assert.throws(() => parseForecast(null))
  assert.throws(() => parseForecast(body(6)))
  const badDate = body()
  badDate.daily.time[0] = 'yesterday'
  assert.throws(() => parseForecast(badDate))
  const noCurrent = body()
  delete noCurrent.current.temperature_2m
  assert.throws(() => parseForecast(noCurrent))
})

test('fromToday aligns a forecast to today and refuses one without today', () => {
  const d = parseForecast(body(10, add(TODAY, -2)), NOW)
  const a = fromToday(d, TODAY)
  assert.equal(a.days[0].date, TODAY)
  assert.equal(a.days.length, 7)
  assert.equal(a.shifted, 2)
  assert.equal(fromToday(d, add(TODAY, 30)), undefined)
  assert.equal(fromToday(parseForecast(body(), NOW), TODAY).shifted, 0)
})

test('readSaved: up to 3 days old, aligned, validated; older or broken data is ignored', () => {
  const saved = JSON.parse(JSON.stringify(parseForecast(body(10, TODAY), NOW)))
  // Two days later, offline after midnight: still usable from the new today
  const later = readSaved(saved, add(TODAY, 2), NOW + 2 * 86400000)
  assert.equal(later.days[0].date, add(TODAY, 2))
  assert.equal(later.days.length, 7)
  assert.equal(later.shifted, 2)
  assert.equal(currentValid(later, NOW + 2 * 86400000), false)
  // Same day, fresh: current values still count
  const same = readSaved(saved, TODAY, NOW + 60000)
  assert.equal(same.shifted, 0)
  assert.equal(currentValid(same, NOW + 60000), true)
  assert.equal(currentValid(same, NOW + CURRENT_MAX_AGE + 1), false)
  // Too old, from the future, unreadable, or without today
  assert.equal(readSaved(saved, TODAY, NOW + MAX_SAVED_AGE + 1), undefined)
  assert.equal(readSaved(saved, TODAY, NOW - 2 * 3600000), undefined)
  assert.equal(readSaved(null, TODAY, NOW), undefined)
  assert.equal(readSaved('x', TODAY, NOW), undefined)
  assert.equal(readSaved({ ...saved, days: [{ date: TODAY }] }, TODAY, NOW), undefined)
  assert.equal(readSaved({ ...saved, temp: 'hot' }, TODAY, NOW), undefined)
  assert.equal(readSaved(saved, add(TODAY, 12), NOW + 86400000), undefined)
  // Forecasts saved by the previous version (7 days, no new fields) still load
  const old = JSON.parse(JSON.stringify(parseForecast(body(7), NOW)))
  for (const x of old.days) delete x.gusts, delete x.et0, delete x.rainHours, delete x.windMax
  assert.equal(readSaved(old, TODAY, NOW).days.length, 7)
})

test('ago labels', () => {
  assert.equal(ago(NOW, NOW), 'just now')
  assert.equal(ago(NOW - 5 * 60000, NOW), '5 min ago')
  assert.equal(ago(NOW - 2 * 3600000, NOW), '2 h ago')
  assert.equal(ago(NOW - 86400000, NOW), '1 day ago')
  assert.equal(ago(NOW - 3 * 86400000, NOW), '3 days ago')
  assert.equal(ago(NOW + 60000, NOW), 'just now')
})

const day = (o = {}) => ({ date: TODAY, code: 1, high: 32, low: 22, chance: 10, rain: 0, windMax: 10, gusts: 20, ...o })
const fc = (days, o = {}) => ({ time: NOW, temp: 30, code: 1, humidity: 50, wind: 8, days, ...o })

test('day badges and calmer, drier days', () => {
  assert.deepEqual(dayBadges(day()).map((b) => b.label), ['Calmer, drier'])
  assert.deepEqual(dayBadges(day({ code: 95, chance: 80, rain: 25 })).map((b) => b.label), ['Storms'])
  assert.deepEqual(dayBadges(day({ code: 61, rain: 22, chance: 90 })).map((b) => b.label), ['Heavy rain'])
  assert.deepEqual(dayBadges(day({ code: 61, rain: 6, chance: 70, windMax: 25 })).map((b) => b.label), ['Rain likely', 'Windy'])
  assert.deepEqual(dayBadges(day({ high: 38 })).map((b) => b.label), ['Very hot', 'Calmer, drier'])
  // Unknown values never count as calm
  assert.equal(calmDry(day({ chance: null })), false)
  assert.equal(calmDry(day({ windMax: null })), false)
  assert.equal(calmDry(day({ windMax: undefined })), false)
  assert.equal(calmDry(day({ gusts: null })), true)
  const d = fc([day(), day({ date: add(TODAY, 1), windMax: 30 }), day({ date: add(TODAY, 2) })])
  assert.deepEqual(sprayDays(d), [TODAY, add(TODAY, 2)])
})

test('week summary: rain days, totals, hottest day and a hedged water line', () => {
  const s = weekSummary(parseForecast(body(), NOW))
  assert.equal(s.days, 7)
  assert.equal(s.rainDays, 2)
  assert.equal(s.rain, 24)
  assert.equal(s.et0, null)
  assert.equal(s.hottest.high, 35)
  assert.equal(s.water, '')
  assert.match(s.text, /^Rain likely on 2 of 7 days, about 24 mm in total\. Hottest: 35°C on /)
  const dry = weekSummary(fc(Array.from({ length: 7 }, (_, i) => day({ date: add(TODAY, i), et0: 5, rain: 0 }))))
  assert.equal(dry.et0, 35)
  assert.match(dry.water, /well below the reference water use/)
  assert.match(dry.text, /^No day with a strong rain signal, about 0 mm in total\. Hottest: 32°C today\./)
  const wet = weekSummary(fc(Array.from({ length: 7 }, (_, i) => day({ date: add(TODAY, i), et0: 3, rain: 12, chance: 90 }))))
  assert.match(wet.water, /Check drainage/)
  assert.equal(weekSummary(fc([])), undefined)
  const unknown = weekSummary(fc([day({ rain: null })]))
  assert.equal(unknown.rain, null)
  assert.doesNotMatch(unknown.text, /mm/)
})

test('headline picks the most important signal', () => {
  assert.equal(headline(undefined), '')
  assert.equal(headline(fc([])), '')
  assert.match(headline(fc([day(), day({ code: 95 })])), /^Storms possible tomorrow/)
  assert.match(headline(fc([day({ rain: 30, code: 63 }), day()])), /^Heavy rain possible today/)
  assert.match(headline(fc([day({ chance: 65 }), day()])), /^Rain likely today/)
  assert.match(headline(fc([day({ high: 38 }), day()])), /^Very hot today/)
  assert.match(headline(fc([day({ windMax: 28 }), day()])), /^Windy today/)
  const dry = fc(Array.from({ length: 7 }, (_, i) => day({ date: add(TODAY, i) })))
  assert.match(headline(dry), /^Dry week ahead/)
  assert.match(headline(fc([day({ chance: null }), day()])), /^No strong rain or wind signal/)
  // Never shows a temperature (the overview card already does)
  for (const d of [dry, fc([day({ high: 40 })])]) assert.doesNotMatch(headline(d), /°/)
})

test('weather and spray tips use relative days and ignore stale current wind', () => {
  assert.match(weatherTip(fc([day(), day({ chance: 70 })])), /^Rain risk tomorrow\./)
  assert.match(weatherTip(fc([day({ rain: 12 }), day()])), /^Rain risk today\./)
  assert.match(weatherTip(fc([day(), day()])), /^No strong rain signal/)
  assert.match(weatherTip(undefined), /Check a local forecast/)
  const windyNow = fc([day(), day()], { wind: 22 })
  assert.match(sprayTip(windyNow, NOW + 60000), /wind is about 22 km\/h now/)
  // The same forecast three hours later no longer claims anything about "now"
  assert.match(sprayTip(windyNow, NOW + CURRENT_MAX_AGE + 1), /^Spraying: no strong wind or rain signal/)
  assert.match(sprayTip(fc([day({ windMax: 26 }), day({ chance: 60 })]), NOW), /may reach about 26 km\/h.*rain looks possible/)
  assert.match(sprayTip(fc([day({ chance: null }), day()]), NOW), /some rain chances are missing/)
  assert.match(sprayTip(undefined), /Follow the product label/)
})

test('sample forecast is a full, valid week starting today', () => {
  const s = sampleForecast(TODAY)
  assert.equal(s.time, 0)
  assert.equal(s.days.length, 7)
  assert.equal(s.days[0].date, TODAY)
  assert.equal(currentValid(s, NOW + 10 * 86400000), true)
  assert.ok(weekSummary(s).text.length > 0)
  assert.ok(headline(s).length > 0)
})
