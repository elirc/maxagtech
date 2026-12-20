import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  add,
  demo,
  full,
  todayNG,
  totalProduct,
  seasonal,
  place,
  cities,
  plantingAdvice,
  growth,
  schedule,
  farmSchema,
} from '../src/model.ts'
const today = '2026-12-17'
const farm = demo(today)
const f = farm.fields[0]
test('Nigerian dates roll at 23 UTC and handle leap years', () => {
  assert.equal(todayNG(new Date('2026-12-16T23:01:00Z')), today)
  assert.equal(add('2024-02-28', 2), '2024-03-01')
  assert.equal(full(today), '17 Dec 2026')
})
test('planned and mature fields show useful stages', () => {
  assert.equal(growth(f, add(f.start, -3)).stage, 'Planned')
  assert.equal(growth(f, add(f.start, 106)).stage, 'Check harvest')
  assert.equal(growth(f, today).age, 42)
  assert.equal(growth(f, today).target, add(f.start, 105))
})
test('dry season rainfed fields show a warning for northern latitudes', () => {
  assert.equal(seasonal(place(cities[0])).month, 6)
  assert.match(plantingAdvice({ ...f, start: today, water: 'Rainfed' }), /outside/)
  assert.doesNotMatch(plantingAdvice({ ...f, start: today }), /outside/)
})
test('all generated reminders use stable IDs and dates relative to sowing', () => {
  for (const field of farm.fields) {
    const tasks = schedule(field)
    const changed = schedule({ ...field, start: add(field.start, 3) })
    assert.equal(tasks.at(-1).date, add(field.start, field.days))
    assert.equal(new Set(tasks.map((x) => x.id)).size, tasks.length)
    for (const t of tasks) assert.equal(changed.find((x) => x.id === t.id).date, add(t.date, 3))
  }
})
test('quantity rounds bag count only', () => {
  assert.deepEqual(totalProduct(f, 45, 50), { kg: 112.5, bags: 3 })
  assert.deepEqual(totalProduct(f, 40, 50), { kg: 100, bags: 2 })
})
test('backup validation rejects broken references and invalid areas', () => {
  assert.deepEqual(farmSchema.parse(farm), farm)
  assert.equal(farmSchema.safeParse({ ...farm, fields: [] }).success, false)
  assert.equal(farmSchema.safeParse({ ...farm, fields: [...farm.fields, f] }).success, false)
  assert.equal(
    farmSchema.safeParse({ ...farm, fields: [{ ...f, area: -5 }], tasks: [] }).success,
    false,
  )
})

// ---- Wave 2: crops, schedule, replan, backups ----
import {
  crops,
  cropNames,
  cropImage,
  replan,
  nextSeason,
  parseBackup,
  undoChange,
  fmt,
  diff,
} from '../src/model.ts'

const towns = [cities[0], cities.find((c) => c[0].startsWith('Makurdi')), cities.find((c) => c[0].startsWith('Ibadan'))]

test('every crop has complete planning content and a schema-valid default field', () => {
  assert.equal(cropNames.length, 10)
  for (const c of ['Yam', 'Sorghum', 'Millet', 'Cowpea', 'Groundnut', 'Soybean']) assert.ok(cropNames.includes(c), c)
  for (const n of cropNames) {
    const c = crops[n]
    assert.ok(/^[A-Za-z]+$/.test(n), n + ' is one word (used in image paths)')
    assert.equal(c.stages.length, 5, n)
    assert.ok(c.range[0] <= c.days && c.days <= c.range[1], n + ' default inside range')
    assert.ok(c.days >= 30 && c.days <= 730, n)
    for (const k of ['plant', 'feed', 'harvest', 'scout', 'store', 'source', 'url'])
      assert.ok(typeof c[k] === 'string' && c[k].length >= 8, n + ' ' + k)
    assert.match(c.url, /^https:\/\//)
    assert.equal(typeof c.windowCheck, 'boolean')
    const r = farmSchema.safeParse({ ...farm, fields: [{ ...f, crop: n, days: c.days }], tasks: [], entries: [] })
    assert.equal(r.success, true, n)
  }
  assert.equal(farmSchema.safeParse({ ...farm, fields: [{ ...f, crop: 'Banana' }], tasks: [], entries: [] }).success, false)
})

test('cropImage uses the photo when there is one, else the landscape', () => {
  assert.equal(cropImage('Maize'), '/Maize.webp')
  assert.equal(cropImage('Tomato'), '/Tomato.webp')
  assert.equal(cropImage('Yam'), '/hills.webp')
})

test('schedule output validates for every crop, region, soil, water and season length', () => {
  for (const crop of cropNames)
    for (const town of towns)
      for (const soil of ['Loam', 'Clay', 'Sand', 'Unknown'])
        for (const water of ['Rainfed', 'Irrigated'])
          for (const days of [30, 45, crops[crop].days, 730]) {
            const field = { ...f, crop, soil, water, days, location: place(town) }
            const tasks = schedule(field)
            const label = [crop, town[0], soil, water, days].join(' ')
            assert.equal(tasks.length, 8, label)
            assert.deepEqual([...tasks].sort((a, b) => a.date.localeCompare(b.date)), tasks, label)
            assert.equal(new Set(tasks.map((t) => t.date)).size, 8, label + ' unique dates')
            for (const t of tasks) assert.ok(t.note.length <= 1000 && t.title.length <= 80, label)
            assert.equal(farmSchema.safeParse({ ...farm, fields: [field], tasks, entries: [] }).success, true, label)
          }
})

test('schedule keeps original row ids and adds scouting and storage content', () => {
  const tasks = schedule(f)
  const byId = (i) => tasks.find((t) => t.id === f.id + '-plan-' + i)
  assert.equal(byId(3).title, 'Review fertilizer needs')
  assert.equal(byId(5).title, 'Prepare for harvest')
  assert.ok(byId(5).note.endsWith(crops.Maize.store))
  assert.equal(byId(6).date, add(f.start, f.days))
  assert.equal(byId(7).title, 'Scout for pests and disease')
  assert.equal(byId(7).note, crops.Maize.scout)
  const cow = schedule({ ...f, crop: 'Cowpea', days: 75 })
  const review = cow.find((t) => t.id.endsWith('-plan-3'))
  assert.deepEqual([review.kind, review.title], ['Scouting', 'Scout flowers and pods for insects'])
})

test('northern extra-early maize gets its fertilizer review at 21 days', () => {
  const north = { ...f, days: 85, location: place(cities.find((c) => c[0].startsWith('Kano'))) }
  assert.equal(schedule(north).find((t) => t.id.endsWith('-plan-3')).date, add(north.start, 21))
  const zaria = { ...f, days: 85 } // 11.08°N also counts
  assert.equal(schedule(zaria).find((t) => t.id.endsWith('-plan-3')).date, add(f.start, 21))
  const south = { ...f, days: 85, location: place(towns[2]) }
  assert.equal(schedule(south).find((t) => t.id.endsWith('-plan-3')).date, add(f.start, 28))
})

test('generated task ids stay within 80 characters even for long field ids', () => {
  for (const id of ['x'.repeat(73), 'x'.repeat(74), 'y'.repeat(80)]) {
    const field = { ...f, id }
    const tasks = schedule(field)
    for (const t of tasks) assert.ok(t.id.length <= 80, t.id)
    assert.equal(new Set(tasks.map((t) => t.id)).size, tasks.length)
    assert.equal(farmSchema.safeParse({ ...farm, fields: [field], tasks, entries: [] }).success, true)
  }
  const a = schedule({ ...f, id: 'a'.repeat(79) + '1' })[0].id
  const b = schedule({ ...f, id: 'a'.repeat(79) + '2' })[0].id
  assert.notEqual(a, b)
})

test('seasonal bands switch at 7.6° and 10°, and the south has a second window', () => {
  const at = (lat) => seasonal({ label: 'x', lat, lon: 7 })
  assert.deepEqual([at(7.59).window, at(7.6).window, at(9.99).window, at(10).window], ['March', 'May', 'May', 'June'])
  assert.equal(at(6).second, 'August')
  assert.equal(at(8).second, undefined)
})

test('planting advice: no warning for a southern second season or crops planted year-round', () => {
  const south = { ...f, location: place(towns[2]), water: 'Rainfed' }
  assert.doesNotMatch(plantingAdvice({ ...south, start: '2026-08-20' }), /outside/)
  assert.doesNotMatch(plantingAdvice({ ...south, start: '2026-04-02' }), /outside/)
  assert.match(plantingAdvice({ ...south, start: '2026-11-20' }), /outside/)
  assert.match(plantingAdvice({ ...south, start: '2026-11-20' }), /August/)
  assert.doesNotMatch(plantingAdvice({ ...f, water: 'Rainfed', start: '2026-12-01', crop: 'Yam' }), /outside/)
  assert.doesNotMatch(plantingAdvice({ ...f, water: 'Rainfed', start: '2026-12-01', crop: 'Cassava' }), /outside/)
  assert.match(plantingAdvice({ ...f, water: 'Rainfed', start: '2026-12-01', crop: 'Sorghum' }), /outside/)
})

test('replan: new field gets reminders from today on', () => {
  const field = { ...f, id: 'new', start: add(today, -10) }
  const tasks = replan([], undefined, field, today)
  assert.ok(tasks.length > 0)
  assert.ok(tasks.every((t) => t.date >= today))
  assert.deepEqual(
    tasks.map((t) => t.id),
    schedule(field).filter((t) => t.date >= today).map((t) => t.id),
  )
})

test('replan keeps completed, own, edited and rescheduled tasks and moves the rest', () => {
  const field = { ...f, id: 'p', start: add(today, -10) }
  const plan = schedule(field)
  const own = { id: 'own', title: 'Mend fence', field: 'p', kind: 'Other', date: today, done: false, note: '' }
  const id = (i) => 'p-plan-' + i
  const tasks = [
    own,
    ...plan.map((t) =>
      t.id === id(0) ? { ...t, done: true } // completed
        : t.id === id(4) ? { ...t, date: add(t.date, 3) } // rescheduled by the user
        : t.id === id(5) ? { ...t, title: 'Book the thresher' } // renamed by the user
        : t,
    ),
  ]
  const after = { ...field, start: add(field.start, 5) }
  const out = replan(tasks, field, after, today)
  const get = (i) => out.find((t) => t.id === id(i))
  assert.ok(out.includes(own))
  assert.equal(get(0).done, true)
  assert.equal(get(0).date, plan.find((t) => t.id === id(0)).date)
  assert.equal(get(4).date, add(plan.find((t) => t.id === id(4)).date, 3))
  assert.equal(get(5).title, 'Book the thresher')
  assert.equal(get(6).date, add(plan.find((t) => t.id === id(6)).date, 5))
  assert.equal(new Set(out.map((t) => t.id)).size, out.length)
})

test('replan keeps an overdue reminder (with its new date) but does not revive deleted ones', () => {
  const field = { ...f, id: 'q', start: add(today, -30) }
  const plan = schedule(field)
  const overdue = plan.find((t) => t.id === 'q-plan-2') // day 7: long past
  const deleted = plan.find((t) => t.id === 'q-plan-1') // day 0: user deleted it
  const tasks = plan.filter((t) => t !== deleted)
  const after = { ...field, start: add(field.start, 2) }
  const out = replan(tasks, field, after, today)
  assert.equal(out.find((t) => t.id === overdue.id).date, add(overdue.date, 2))
  assert.equal(out.some((t) => t.id === deleted.id), false)
})

test('replan after a crop change replaces untouched reminders with the new crop’s', () => {
  const field = { ...f, id: 'c', start: add(today, 3) }
  const tasks = schedule(field)
  const after = { ...field, crop: 'Cowpea', days: 75 }
  const out = replan(tasks, field, after, today)
  assert.equal(out.find((t) => t.id === 'c-plan-3').title, 'Scout flowers and pods for insects')
  assert.equal(out.length, tasks.length)
})

test('nextSeason copies the plot with a new id and start', () => {
  const n = nextSeason({ ...f, closed: true, variety: 'SAMMAZ' }, '2027-05-01')
  assert.notEqual(n.id, f.id)
  assert.equal(n.closed, false)
  assert.equal(n.start, '2027-05-01')
  for (const k of ['name', 'crop', 'variety', 'area', 'days', 'soil', 'water', 'location'])
    assert.deepEqual(n[k], k === 'variety' ? 'SAMMAZ' : f[k], k)
})

test('demo farm has valid sample records on any date, including leap day and year end', () => {
  for (const d of [today, '2028-02-29', '2026-12-31', '2027-01-01']) {
    const x = demo(d)
    assert.equal(farmSchema.safeParse(x).success, true, d)
    assert.ok(x.entries.length >= 6 && x.entries.length <= 8)
    assert.ok(x.entries.every((e) => e.date <= d && x.fields.some((fl) => fl.id === e.field)))
    for (const c of ['Expense', 'Sale', 'Harvest', 'Observation'])
      assert.ok(x.entries.some((e) => e.category === c), c)
    assert.ok(x.entries.some((e) => e.category === 'Sale' && e.kg > 0))
    assert.ok(x.entries.filter((e) => e.category === 'Expense').every((e) => e.sub))
  }
})

test('demo task set is unchanged by the new scouting reminder', () => {
  const x = demo(today)
  assert.equal(x.tasks.filter((t) => t.date === today).length, 3)
  assert.ok(x.tasks.filter((t) => t.date > today).every((t) => !t.id.endsWith('-plan-7')))
})

test('add and fmt return empty strings instead of throwing on unusable dates', () => {
  assert.equal(add('', 1), '')
  assert.equal(add('not a date', 1), '')
  assert.equal(add('275760-09-13', 105), '')
  assert.equal(fmt(''), '')
  assert.equal(add('2026-12-31', 1), '2027-01-01')
  assert.equal(diff('2027-01-01', '2026-12-31'), 1)
})

test('todayNG rolls over at 23:00 UTC', () => {
  assert.equal(todayNG(new Date('2026-12-16T22:59:59Z')), '2026-12-16')
  assert.equal(todayNG(new Date('2026-12-16T23:00:00Z')), '2026-12-17')
})

test('optional expense type round-trips, and old records without it still load', () => {
  const entry = { id: 'e1', field: f.id, category: 'Expense', date: today, note: '', amount: 5, kg: 0 }
  const old = { ...farm, entries: [entry] }
  assert.deepEqual(farmSchema.parse(old), old)
  assert.equal('sub' in farmSchema.parse(old).entries[0], false)
  const typed = { ...farm, entries: [{ ...entry, sub: 'Labour' }] }
  assert.deepEqual(farmSchema.parse(JSON.parse(JSON.stringify(typed))), typed)
  assert.equal(farmSchema.safeParse({ ...farm, entries: [{ ...entry, sub: 'Bribes' }] }).success, false)
})

test('parseBackup accepts one farm or an array and explains rejections', () => {
  const one = parseBackup(JSON.parse(JSON.stringify(farm)))
  assert.equal(one.ok, true)
  assert.deepEqual(one.farms, [farm])
  assert.equal(one.skipped, 0)
  const bad = { ...farm, id: 'bad', fields: [{ ...f, area: -1 }] }
  const many = parseBackup([farm, bad, { ...farm, id: 'other' }])
  assert.equal(many.ok, true)
  assert.deepEqual(many.farms.map((x) => x.id), [farm.id, 'other'])
  assert.equal(many.skipped, 1)
  assert.equal(parseBackup([]).ok, false)
  const none = parseBackup([bad])
  assert.equal(none.ok, false)
  assert.match(none.message, /Problem: .*\(fields\.0\.area\)\./)
  assert.doesNotMatch(none.message, /^Farm 1/)
  assert.match(parseBackup([bad, bad]).message, /^Farm 1: Problem/)
  for (const x of [null, 42, 'farm', {}]) assert.equal(parseBackup(x).ok, false)
  // parseBackup does not rename, re-id or change the demo flag
  assert.equal(one.farms[0].id, farm.id)
  assert.equal(one.farms[0].demo, true)
})

test('undoing a change that added an optional property removes it again', () => {
  const entry = { id: 'e2', field: f.id, category: 'Expense', date: today, note: '', amount: 5, kg: 0 }
  const before = { ...farm, entries: [entry] }
  const after = { ...farm, entries: [{ ...entry, sub: 'Seed' }] }
  const now = { ...after, entries: [{ ...after.entries[0], note: 'later edit' }] }
  const r = undoChange(before, after, now)
  assert.equal('sub' in r.entries[0], false)
  assert.equal(r.entries[0].note, 'later edit')
  // and the reverse: undoing a change that removed one puts it back
  const back = undoChange(after, before, before)
  assert.equal(back.entries[0].sub, 'Seed')
})

test('replan skips future reminders moved into the past by an earlier sowing date', () => {
  const field = { ...f, id: 'm', start: add(today, 14) }
  const tasks = schedule(field)
  const after = { ...field, start: add(today, -60) }
  const out = replan(tasks, field, after, today)
  assert.ok(out.every((t) => t.date >= today), out.filter((t) => t.date < today).map((t) => t.title).join(', '))
  assert.deepEqual(
    out.map((t) => t.id).sort(),
    schedule(after).filter((t) => t.date >= today).map((t) => t.id).sort(),
  )
})

test('replan does not bring back a future reminder the user deleted', () => {
  const field = { ...f, id: 'd', start: add(today, -10), soil: 'Loam' }
  const plan = replan([], undefined, field, today)
  const moisture = plan.find((t) => t.title === 'Check soil moisture')
  assert.ok(moisture && moisture.date >= today)
  const tasks = plan.filter((t) => t !== moisture)
  const out = replan(tasks, field, { ...field, soil: 'Clay' }, today)
  assert.equal(out.some((t) => t.id === moisture.id), false)
  assert.equal(out.length, tasks.length)
  // also when the dates change
  const moved = replan(tasks, field, { ...field, start: add(field.start, 3) }, today)
  assert.equal(moved.some((t) => t.id === moisture.id), false)
})

test('replan on a field from an older version does not add the newer scouting reminder', () => {
  const field = { ...f, id: 'o', start: add(today, -10), days: 105 }
  const older = schedule(field).filter((t) => !t.id.endsWith('-plan-7') && t.date >= today)
  const out = replan(older, field, { ...field, soil: 'Sand' }, today)
  assert.equal(out.some((t) => t.id.endsWith('-plan-7')), false)
  assert.equal(out.length, older.length)
})
