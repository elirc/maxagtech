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
