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

test('undoing "mark season harvested" reopens the field and brings back its open tasks', () => {
  const id = before.fields[0].id
  const after = {
    ...before,
    fields: before.fields.map((x) => (x.id === id ? { ...x, closed: true } : x)),
    tasks: before.tasks.filter((t) => t.field !== id || t.done),
  }
  const now = { ...after, entries: [{ id: 'later', field: id, category: 'Observation', date: '2026-12-18', note: 'x', amount: 0, kg: 0 }, ...after.entries] }
  const r = undoChange(before, after, now)
  assert.equal(r.fields.find((x) => x.id === id).closed, false)
  assert.deepEqual(
    r.tasks.map((t) => t.id).sort(),
    before.tasks.map((t) => t.id).sort(),
  )
  assert.ok(r.entries.some((x) => x.id === 'later'))
  assert.equal(farmSchema.safeParse(r).success, true)
})

test('undoing an entry edit restores only the edited properties and keeps order', () => {
  const [e1, e2] = before.entries
  const after = { ...before, entries: before.entries.map((x) => (x.id === e1.id ? { ...x, amount: 1, note: 'typo' } : x)) }
  const now = { ...after, entries: after.entries.map((x) => (x.id === e1.id ? { ...x, date: '2026-12-01' } : x)) }
  const r = undoChange(before, after, now)
  assert.deepEqual(r.entries.map((x) => x.id), before.entries.map((x) => x.id))
  const got = r.entries[0]
  assert.deepEqual([got.amount, got.note, got.date], [e1.amount, e1.note, '2026-12-01'])
  assert.deepEqual(r.entries[1], e2)
})

test('undoing an action that added a field and tasks removes them, keeping items added since', () => {
  const field = { ...before.fields[0], id: 'next-season', closed: false }
  const added = { id: 'next-task', title: 'Plan', field: 'next-season', kind: 'Other', date: '2027-01-02', done: false, note: '' }
  const after = { ...before, fields: [...before.fields, field], tasks: [...before.tasks, added] }
  const mine = { id: 'mine', title: 'Mend fence', field: before.fields[1].id, kind: 'Other', date: '2026-12-20', done: false, note: '' }
  const entry = { id: 'later-e', field: before.fields[1].id, category: 'Observation', date: '2026-12-18', note: 'x', amount: 0, kg: 0 }
  const now = { ...after, tasks: [mine, ...after.tasks], entries: [entry, ...after.entries] }
  const r = undoChange(before, after, now)
  assert.equal(r.fields.some((x) => x.id === 'next-season'), false)
  assert.equal(r.tasks.some((x) => x.id === 'next-task'), false)
  assert.ok(r.tasks.some((x) => x.id === 'mine'))
  assert.ok(r.entries.some((x) => x.id === 'later-e'))
  assert.deepEqual(r.fields, before.fields)
  assert.equal(farmSchema.safeParse(r).success, true)
})

test('tasks the user added to a field that the undone action created go with that field', () => {
  const field = { ...before.fields[0], id: 'new-f', closed: false }
  const after = { ...before, fields: [...before.fields, field] }
  const own = { id: 'own-t', title: 'Weed', field: 'new-f', kind: 'Other', date: '2026-12-20', done: false, note: '' }
  const r = undoChange(before, after, { ...after, tasks: [own, ...after.tasks] })
  assert.equal(r.tasks.some((x) => x.id === 'own-t'), false)
  assert.equal(farmSchema.safeParse(r).success, true)
})
