import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cropNames, crops } from '../src/model.ts'
import {
  bands,
  cropGuideId,
  cropNotes,
  guideText,
  guides,
  months,
  topics,
} from '../src/content.ts'

const nonEmpty = (s, where) => {
  assert.equal(typeof s, 'string', where + ' is a string')
  assert.ok(s.trim().length > 0, where + ' is not empty')
  assert.equal(s, s.trim(), where + ' has no stray spaces')
}

test('every crop in the model has complete guide notes and nothing extra', () => {
  assert.deepEqual(Object.keys(cropNotes).sort(), [...cropNames].sort())
  assert.equal(cropNames.length, Object.keys(crops).length)
  for (const c of cropNames) {
    const n = cropNotes[c]
    for (const k of ['group', 'intro', 'land', 'spacing', 'weeds']) nonEmpty(n[k], c + '.' + k)
    assert.ok(n.mistakes.length >= 2, c + ' lists common mistakes')
    n.mistakes.forEach((m, i) => nonEmpty(m, c + '.mistakes[' + i + ']'))
    for (const b of bands) {
      const m = n.calendar[b.id]
      assert.ok(m, c + ' has a ' + b.id + ' calendar')
      for (const list of [m.sow, m.harvest])
        for (const x of list) assert.ok(Number.isInteger(x) && x >= 1 && x <= 12, c + ' month ' + x)
      // Empty months must be explained (not grown there, or harvest spread over many months).
      if (!m.sow.length || !m.harvest.length) nonEmpty(m.note ?? '', c + '.' + b.id + '.note')
      if (m.note !== undefined) nonEmpty(m.note, c + '.' + b.id + '.note')
    }
    // At least one band grows it.
    assert.ok(bands.some((b) => n.calendar[b.id].sow.length), c + ' is sown somewhere')
  }
})

test('model crop facts used by the guides are present', () => {
  for (const c of cropNames) {
    for (const k of ['plant', 'feed', 'harvest', 'source', 'url']) nonEmpty(crops[c][k], c + '.' + k)
    // Added by the model in this wave; checked only when present so this file does not break
    // while the model changes land.
    for (const k of ['scout', 'store']) if (k in crops[c]) nonEmpty(crops[c][k], c + '.' + k)
  }
})

test('guide ids are unique and do not clash with crop guide ids', () => {
  const ids = [...guides.map((g) => g.id), ...cropNames.map(cropGuideId)]
  assert.equal(new Set(ids).size, ids.length, 'unique ids: ' + ids.join(', '))
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9-]*$/, 'id is a safe anchor: ' + id)
})

test('every guide is complete and belongs to a known topic', () => {
  const topicIds = new Set(topics.map((t) => t.id))
  for (const t of topics) nonEmpty(t.label, 'topic ' + t.id)
  for (const g of guides) {
    assert.ok(topicIds.has(g.topic), g.id + ' topic')
    nonEmpty(g.title, g.id + '.title')
    nonEmpty(g.summary, g.id + '.summary')
    assert.ok(g.blocks.length > 0, g.id + ' has content')
    g.blocks.forEach((b, i) => {
      const where = g.id + '.blocks[' + i + ']'
      assert.ok(b.p || b.list || b.warn || b.terms, where + ' has a body')
      for (const k of ['h', 'p', 'warn']) if (k in b) nonEmpty(b[k], where + '.' + k)
      b.list?.forEach((x, j) => nonEmpty(x, where + '.list[' + j + ']'))
      b.terms?.forEach(([term, text], j) => {
        nonEmpty(term, where + '.terms[' + j + '][0]')
        nonEmpty(text, where + '.terms[' + j + '][1]')
      })
    })
    for (const s of g.sources ?? []) {
      nonEmpty(s.label, g.id + ' source label')
      assert.match(s.url, /^https:\/\//, g.id + ' source url')
    }
  }
  // Every topic has something in it (crops come from cropNotes).
  for (const t of topics)
    assert.ok(t.id === 'crops' || guides.some((g) => g.topic === t.id), t.id + ' has guides')
})

test('every related link points to an existing guide', () => {
  const ids = new Set([...guides.map((g) => g.id), ...cropNames.map(cropGuideId)])
  const links = [
    ...guides.flatMap((g) => (g.related ?? []).map((r) => [g.id, r])),
    ...cropNames.flatMap((c) => (cropNotes[c].related ?? []).map((r) => [c, r])),
  ]
  assert.ok(links.length > 0)
  for (const [from, to] of links) {
    assert.ok(ids.has(to), from + ' links to missing guide ' + to)
    assert.notEqual(from, to, from + ' links to itself')
  }
  // The guides the app links to directly exist.
  for (const id of ['season-calendar', 'pests-scouting', 'safety-spraying', 'storage-drying'])
    assert.ok(ids.has(id), id)
})

test('content avoids product doses and fertilizer rates', () => {
  const all = guides.map(guideText).join(' ') + JSON.stringify(cropNotes).toLowerCase()
  assert.doesNotMatch(all, /\b\d+(\.\d+)?\s*(kg|l|litres?|ml|g|bags?)\s*(\/|per)\s*(ha|hectare|acre)\b/)
  assert.doesNotMatch(all, /\b(ml|millilitres?)\s+per\s+(litre|knapsack)\b/)
})

test('search text covers titles, lists and definitions', () => {
  const g = guides.find((x) => x.id === 'help-glossary')
  assert.ok(guideText(g).includes('witchweed'))
  assert.equal(months.length, 12)
})
