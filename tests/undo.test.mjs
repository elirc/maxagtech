import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo, farmSchema, undoChange } from '../src/model.ts'

const before = demo('2026-12-17')
const [a, b] = before.tasks

test('undoing a delete keeps edits made afterwards', () => {
  const after = { ...before, tasks: before.tasks.filter((t) => t.id !== a.id) }
  const now = {
    ...after,
    name: 'Renamed',
    tasks: after.tasks.map((t) => (t.id === b.id ? { ...t, done: true } : t)),
  }
  const r = undoChange(before, after, now)
  assert.deepEqual(r.tasks[0], a)
  assert.equal(r.tasks.find((t) => t.id === b.id).done, true)
  assert.equal(r.name, 'Renamed')
  assert.equal(r.tasks.length, before.tasks.length)
})

test('undoing a move resets the date but not a later tick', () => {
  const move = (t) => (t.id === a.id ? { ...t, date: '2026-12-24' } : t)
  const after = { ...before, tasks: before.tasks.map(move) }
  const now = { ...after, tasks: after.tasks.map((t) => ({ ...t, done: true })) }
  const t = undoChange(before, after, now).tasks.find((x) => x.id === a.id)
  assert.deepEqual([t.date, t.done], [a.date, true])
})

test('undoing a field delete brings back its tasks, and the result is valid', () => {
  const id = before.fields[1].id
  const after = {
    ...before,
    fields: before.fields.filter((f) => f.id !== id),
    tasks: before.tasks.filter((t) => t.field !== id),
  }
  const r = undoChange(before, after, after)
  assert.deepEqual(r.fields, before.fields)
  assert.equal(r.tasks.length, before.tasks.length)
  assert.equal(farmSchema.safeParse(r).success, true)
})

test('a restored task is dropped when its field has since been deleted', () => {
  const after = { ...before, tasks: before.tasks.filter((t) => t.id !== a.id) }
  const now = {
    ...after,
    fields: after.fields.filter((f) => f.id !== a.field),
    tasks: after.tasks.filter((t) => t.field !== a.field),
  }
  const r = undoChange(before, after, now)
  assert.equal(r.tasks.some((t) => t.id === a.id), false)
  assert.equal(farmSchema.safeParse(r).success, true)
})
