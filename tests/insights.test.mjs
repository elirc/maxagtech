import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  add,
  demo,
  overdue,
  upcoming,
  totals,
  fieldSummary,
  entriesCsv,
  safeFilename,
  farmSchema,
  uid,
  money,
  growth,
  schedule,
  totalProduct,
  todayNG,
  cropNames,
} from '../src/model.ts'

const today = '2026-12-17'
const base = demo(today)
const fieldId = base.fields[0].id
const t = (id, date, done = false) => ({
  id,
  title: 'Task ' + id,
  field: fieldId,
  kind: 'Other',
  date,
  done,
  note: '',
})
const e = (id, category, amount, kg = 0, extra = {}) => ({
  id,
  field: fieldId,
  category,
  date: today,
  note: '',
  amount,
  kg,
  ...extra,
})

test('overdue: open tasks strictly before today, oldest first', () => {
  const farm = {
    ...base,
    tasks: [
      t('a', add(today, -1)),
      t('b', add(today, -10)),
      t('c', today),
      t('d', add(today, -3), true),
      t('e', add(today, 1)),
    ],
  }
  assert.deepEqual(
    overdue(farm, today).map((x) => x.id),
    ['b', 'a'],
  )
  assert.deepEqual(overdue({ ...base, tasks: [] }, today), [])
})

test('upcoming: after today up to and including today+7, done excluded, soonest first', () => {
  const farm = {
    ...base,
    tasks: [
      t('today', today),
      t('d7', add(today, 7)),
      t('d8', add(today, 8)),
      t('d1', add(today, 1)),
      t('done', add(today, 2), true),
      t('past', add(today, -1)),
    ],
  }
  assert.deepEqual(
    upcoming(farm, today).map((x) => x.id),
    ['d1', 'd7'],
  )
  assert.deepEqual(
    upcoming(farm, today, 30).map((x) => x.id),
    ['d1', 'd7', 'd8'],
  )
  assert.deepEqual(upcoming(farm, today, 0), [])
})

test('upcoming crosses month and year boundaries', () => {
  const farm = { ...base, tasks: [t('ny', '2027-01-02')] }
  assert.equal(upcoming(farm, '2026-12-28').length, 1)
  assert.equal(upcoming(farm, '2026-12-25').length, 0)
})

test('totals sums by category, balance = sales - expense, no float noise', () => {
  const r = totals([
    e('1', 'Expense', 0.1),
    e('2', 'Expense', 0.2),
    e('3', 'Sale', 1000),
    e('4', 'Harvest', 0, 120.5),
    e('5', 'Harvest', 0, 79.5),
    e('6', 'Observation', 999, 999),
  ])
  assert.deepEqual(r, {
    expense: 0.3,
    sales: 1000,
    balance: 999.7,
    kg: 200,
    count: 6,
    soldKg: 0,
    pricePerKg: null,
  })
  assert.deepEqual(totals([]), {
    expense: 0,
    sales: 0,
    balance: 0,
    kg: 0,
    count: 0,
    soldKg: 0,
    pricePerKg: null,
  })
  assert.equal(totals([e('x', 'Expense', 500)]).balance, -500)
})

test('fieldSummary scopes to the field and computes yield per hectare safely', () => {
  const f = base.fields[0] // 2.5 ha
  const other = base.fields[1]
  const farm = {
    ...base,
    entries: [
      e('h1', 'Harvest', 0, 500),
      e('s1', 'Sale', 20000),
      { ...e('h2', 'Harvest', 0, 9999), field: other.id },
    ],
  }
  const s = fieldSummary(farm, f)
  assert.equal(s.kg, 500)
  assert.equal(s.sales, 20000)
  assert.equal(s.count, 2)
  assert.equal(s.yieldPerHa, 200)
  assert.equal(fieldSummary(farm, { ...f, area: 0 }).yieldPerHa, 0)
  assert.equal(fieldSummary(farm, { ...f, area: 3 }).yieldPerHa, 166.67)
  assert.equal(fieldSummary({ ...base, entries: [] }, f).yieldPerHa, 0)
})

test('entriesCsv: BOM, header, CRLF, field name + crop, sorted by date', () => {
  const farm = {
    ...base,
    entries: [
      e('b', 'Sale', 1500, 0, { date: '2026-12-10', note: 'plain' }),
      e('a', 'Harvest', 0, 42.5, { date: '2026-12-01' }),
    ],
  }
  const csv = entriesCsv(farm, farm.entries)
  assert.ok(csv.startsWith('\uFEFF'))
  const lines = csv.slice(1).split('\r\n')
  assert.equal(lines[0], 'Date,Field,Crop,Category,Amount (NGN),Weight (kg),Note,Type')
  assert.equal(lines[1], '2026-12-01,North Field,Maize,Harvest,0,42.5,,')
  assert.equal(lines[2], '2026-12-10,North Field,Maize,Sale,1500,0,plain,')
  assert.equal(lines.at(-1), '')
  assert.equal(lines.length, 4)
  assert.ok(!/(^|[^\r])\n/.test(csv), 'no bare LF line endings')
})

test('entriesCsv: RFC 4180 quoting of commas, quotes and newlines', () => {
  const note = 'Bought "NPK", 2 bags\nfrom Zaria'
  const csv = entriesCsv(base, [e('q', 'Expense', 100, 0, { note })])
  assert.ok(csv.includes('"Bought ""NPK"", 2 bags\nfrom Zaria",\r\n'))
  // quoted newline must not split the record when parsed back
  const record = csv.slice(1).split('\r\n')[1]
  assert.ok(record.endsWith('"Bought ""NPK"", 2 bags\nfrom Zaria",'))
})

test('entriesCsv neutralises spreadsheet formula injection', () => {
  for (const bad of ['=HYPERLINK("http://x")', '+1', '-2+3', '@SUM(A1)', '\tcmd', '\rx']) {
    const csv = entriesCsv(base, [e('f', 'Observation', 0, 0, { note: bad })])
    const line = csv.slice(1).split('\r\n').slice(1).join('\r\n')
    assert.match(line, /,"?'[=+\-@\t\r]/, bad)
  }
  // Field names are user text too
  const farm = { ...base, fields: [{ ...base.fields[0], name: '=cmd|calc' }, ...base.fields.slice(1)] }
  assert.ok(entriesCsv(farm, [e('g', 'Sale', 5)]).includes(",'=cmd|calc,"))
  // Numbers are written as numbers even though they are not neutralised
  assert.ok(entriesCsv(base, [e('n', 'Sale', 5)]).includes(',Sale,5,0,'))
})

test('entriesCsv falls back to the raw field id for an unknown field', () => {
  const csv = entriesCsv(base, [{ ...e('u', 'Sale', 1), field: 'gone' }])
  assert.ok(csv.includes(',gone,,Sale,'))
})

test('safeFilename strips Windows-illegal characters and never returns empty', () => {
  assert.equal(safeFilename('Demo Farm'), 'Demo Farm')
  assert.equal(safeFilename('a<b>c:d"e/f\\g|h?i*j'), 'a-b-c-d-e-f-g-h-i-j')
  assert.equal(safeFilename('  spaced \t out  '), 'spaced out')
  assert.equal(safeFilename('line\nbreak'), 'line break')
  assert.equal(safeFilename(''), 'farm')
  assert.equal(safeFilename('   '), 'farm')
  assert.equal(safeFilename('???'), 'farm')
  assert.equal(safeFilename('...'), 'farm')
  assert.equal(safeFilename('CON'), 'farm')
  assert.equal(safeFilename('trailing dot.'), 'trailing dot')
  assert.equal(safeFilename('Gona’s Farm — Kaduna'), 'Gona’s Farm — Kaduna')
  const long = safeFilename('x'.repeat(200))
  assert.equal(long.length, 60)
  assert.ok(safeFilename('word '.repeat(30)).length <= 60)
  assert.ok(!/[ .]$/.test(safeFilename('a'.repeat(59) + ' bcd')))
})

test('uid returns RFC 4122 v4 UUIDs, also without crypto.randomUUID (insecure origin)', () => {
  const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  assert.match(uid(), v4)
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  const real = globalThis.crypto
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues: (b) => real.getRandomValues(b) },
  })
  try {
    const ids = new Set(Array.from({ length: 50 }, uid))
    assert.equal(ids.size, 50)
    for (const id of ids) assert.match(id, v4)
  } finally {
    Object.defineProperty(globalThis, 'crypto', desc)
  }
})

test('money puts the sign before the naira symbol', () => {
  assert.equal(money(1500), '₦1,500')
  assert.equal(money(-1500), '-₦1,500')
  assert.equal(money(0), '₦0')
})

test('growth stage uses the unrounded fraction of the season', () => {
  const f = { ...base.fields[0], days: 100, start: '2026-01-01' }
  // day 14 of 100 = 14% -> first stage; day 15 -> second
  assert.equal(growth(f, add(f.start, 14)).stage, 'Emergence')
  assert.equal(growth(f, add(f.start, 15)).stage, 'Vegetative')
  assert.equal(growth(f, add(f.start, 99)).stage, 'Maturation')
  assert.equal(growth(f, add(f.start, 100)).stage, 'Check harvest')
  assert.equal(growth({ ...f, closed: true }, add(f.start, 10)).stage, 'Harvested')
  assert.equal(growth(f, add(f.start, -1)).pct, 0)
  assert.equal(growth(f, add(f.start, 500)).pct, 100)
})

test('schedule keeps reminders in order even for the shortest allowed season', () => {
  for (const crop of cropNames)
    for (const days of [30, 31, 45, 90, 730]) {
      const dates = schedule({ ...base.fields[0], crop, days }).map((x) => x.date)
      assert.deepEqual([...dates].sort(), dates, crop + ' ' + days)
      assert.equal(new Set(dates).size, dates.length, crop + ' ' + days + ' unique dates')
    }
})

test('totalProduct hides float noise in kg', () => {
  assert.equal(totalProduct({ ...base.fields[0], area: 0.1 }, 3, 50).kg, 0.3)
})

test('backward compatibility: current farm shape round-trips unchanged', () => {
  const farm = demo(todayNG())
  const withEntries = {
    ...farm,
    entries: [e('k1', 'Expense', 12000.5, 0, { note: 'Fertiliser' })],
  }
  assert.deepEqual(farmSchema.parse(farm), farm)
  assert.deepEqual(farmSchema.parse(withEntries), withEntries)
  assert.deepEqual(farmSchema.parse(JSON.parse(JSON.stringify(withEntries))), withEntries)
})

test('farmSchema explains why a backup is rejected', () => {
  const dupe = farmSchema.safeParse({ ...base, tasks: [...base.tasks, base.tasks[0]] })
  assert.equal(dupe.success, false)
  assert.match(dupe.error.issues.map((i) => i.message).join(' '), /unique id/)
  const orphan = farmSchema.safeParse({ ...base, tasks: [{ ...base.tasks[0], field: 'nope' }] })
  assert.equal(orphan.success, false)
  assert.match(orphan.error.issues.map((i) => i.message).join(' '), /belong to a field/)
  const range = farmSchema.safeParse({ ...base, tasks: [{ ...base.tasks[0], date: '1800-01-01' }] })
  assert.match(range.error.issues.map((i) => i.message).join(' '), /between 1900 and 2200/)
})

// ---- Wave 2: money per hectare, expense types, harvest outlook, backups ----
import { expenseBreakdown, nextHarvests, backupDue, fertilizers } from '../src/model.ts'

test('totals: sold weight and average price use only sales with a weight', () => {
  const r = totals([
    e('1', 'Sale', 30000, 200),
    e('2', 'Sale', 10000, 0), // no weight recorded
    e('3', 'Sale', 0.1 + 0.2, 0.1),
    e('4', 'Harvest', 0, 500),
  ])
  assert.equal(r.sales, 40000.3)
  assert.equal(r.soldKg, 200.1)
  assert.equal(r.pricePerKg, Math.round((30000.3 / 200.1) * 100) / 100)
  assert.equal(r.kg, 500)
  assert.equal(totals([e('5', 'Sale', 100)]).pricePerKg, null)
})

test('fieldSummary: cost and balance per hectare and break-even cost per kg', () => {
  const f = base.fields[0] // 2.5 ha
  const farm = {
    ...base,
    entries: [e('x1', 'Expense', 100000), e('x2', 'Sale', 150000), e('x3', 'Harvest', 0, 800)],
  }
  const s = fieldSummary(farm, f)
  assert.equal(s.costPerHa, 40000)
  assert.equal(s.balancePerHa, 20000)
  assert.equal(s.costPerKg, 125)
  assert.equal(s.yieldPerHa, 320)
  const none = fieldSummary({ ...base, entries: [e('x4', 'Expense', 1000)] }, f)
  assert.equal(none.costPerKg, null)
  assert.equal(none.balancePerHa, -400)
  const noArea = fieldSummary(farm, { ...f, area: 0 })
  assert.deepEqual([noArea.costPerHa, noArea.balancePerHa], [0, 0])
})

test('expenseBreakdown groups expenses by type, largest first, untyped as Other', () => {
  const r = expenseBreakdown([
    e('a', 'Expense', 500, 0, { sub: 'Seed' }),
    e('b', 'Expense', 0.1, 0, { sub: 'Labour' }),
    e('c', 'Expense', 0.2, 0, { sub: 'Labour' }),
    e('d', 'Expense', 700),
    e('f', 'Expense', 300, 0, { sub: 'Other' }),
    e('g', 'Sale', 9999, 0, { sub: 'Seed' }),
  ])
  assert.deepEqual(r, [
    { sub: 'Other', amount: 1000 },
    { sub: 'Seed', amount: 500 },
    { sub: 'Labour', amount: 0.3 },
  ])
  assert.deepEqual(expenseBreakdown([]), [])
})

test('entriesCsv writes the expense type in the trailing Type column only for expenses', () => {
  const csv = entriesCsv(base, [
    e('t1', 'Expense', 100, 0, { sub: 'Machine hire', date: '2026-12-01' }),
    e('t2', 'Sale', 50, 0, { sub: 'Seed', date: '2026-12-02' }),
  ])
  const lines = csv.slice(1).split('\r\n')
  assert.equal(lines[1], '2026-12-01,North Field,Maize,Expense,100,0,,Machine hire')
  assert.equal(lines[2], '2026-12-02,North Field,Maize,Sale,50,0,,')
})

test('nextHarvests lists open, planted fields by estimated harvest date', () => {
  const f = base.fields
  const farm = {
    ...base,
    fields: [
      { ...f[0], id: 'late', name: 'Late', start: add(today, -10), days: 100 },
      { ...f[0], id: 'past', name: 'Past', start: add(today, -120), days: 100 },
      { ...f[0], id: 'planned', name: 'Planned', start: add(today, 5) },
      { ...f[0], id: 'closed', name: 'Closed', start: add(today, -50), closed: true },
      { ...f[0], id: 'soon', name: 'Soon', start: add(today, -95), days: 100 },
    ],
  }
  const r = nextHarvests(farm, today)
  assert.deepEqual(r.map((x) => x.field.id), ['past', 'soon', 'late'])
  assert.deepEqual(r.map((x) => x.days), [-20, 5, 90])
  assert.equal(r[1].date, add(today, 5))
  assert.equal(nextHarvests({ ...base, fields: [] }, today).length, 0)
})

test('backupDue: never for demo or empty farms, then after 14 days or with no backup', () => {
  const real = { ...base, demo: false }
  assert.equal(backupDue(undefined, base, today), false)
  assert.equal(backupDue(undefined, { ...real, fields: [], tasks: [], entries: [] }, today), false)
  assert.equal(backupDue(undefined, real, today), true)
  assert.equal(backupDue('garbage', real, today), true)
  assert.equal(backupDue(add(today, -13), real, today), false)
  assert.equal(backupDue(add(today, -14), real, today), true)
  assert.equal(backupDue(add(today, -14) + 'T10:00:00Z', real, today), true)
  assert.equal(backupDue(add(today, -3), real, today, 3), true)
})

test('fertilizer reference lists bag grades without rates', () => {
  const by = Object.fromEntries(fertilizers.map((x) => [x.name, x]))
  assert.deepEqual([by.Urea.n, by.Urea.p, by.Urea.k], [46, 0, 0])
  assert.deepEqual([by.DAP.n, by.DAP.p], [18, 46])
  assert.equal(fertilizers.length, 8)
  for (const x of fertilizers) {
    assert.ok(x.n + x.p + x.k > 0 && x.n + x.p + x.k <= 100, x.name)
    assert.deepEqual(Object.keys(x).sort(), ['k', 'n', 'name', 'p'])
  }
})
