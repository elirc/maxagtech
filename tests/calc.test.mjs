import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACRE_HA,
  areaUnits,
  breakEven,
  fertilizerNeed,
  gramsPerStand,
  hectares,
  nutrientsSupplied,
  plantPopulation,
  productForNutrient,
  rectangleHa,
  repeatDates,
  round,
  seedKg,
  sprayMix,
  toNum,
} from '../src/calc.ts'

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' ≈ ' + b)

test('typed numbers parse safely', () => {
  assert.equal(toNum('0.05'), 0.05)
  assert.equal(toNum(''), 0)
  assert.equal(toNum('  '), 0)
  assert.equal(toNum('abc'), 0)
  assert.equal(toNum(undefined), 0)
  assert.equal(toNum(3), 3)
  assert.equal(round(0.1 + 0.2, 2), 0.3)
  assert.equal(round(1.005, 2), 1.01)
  assert.equal(round(NaN), 0)
})

test('area conversions', () => {
  close(hectares(1, 'acre'), 0.40468564224)
  close(hectares(10000, 'm2'), 1)
  close(hectares(1, 'ha'), 1)
  close(rectangleHa(100, 100, 'm'), 1)
  // A 50 × 100 ft plot is about 464.5 m²
  close(rectangleHa(50, 100, 'ft') * 1e4, 464.5152, 1e-3)
  assert.equal(hectares(-2, 'acre'), 0)
  assert.equal(rectangleHa(0, 10), 0)
  const u = areaUnits(ACRE_HA * 2)
  close(u.acres, 2)
  close(u.m2, ACRE_HA * 2e4)
  assert.deepEqual(areaUnits(0), { ha: 0, acres: 0, m2: 0 })
})

test('fertilizer: product from a nutrient target, totals and bags', () => {
  // 60 kg N from urea (46% N) ≈ 130.4 kg urea
  close(productForNutrient(60, 46), 60 / 0.46)
  assert.equal(productForNutrient(60, 0), 0)
  assert.equal(productForNutrient(60, 120), 0)
  assert.equal(productForNutrient(0, 46), 0)
  const s = nutrientsSupplied(100, { n: 15, p: 15, k: 15 })
  assert.deepEqual(s, { n: 15, p: 15, k: 15 })
  assert.deepEqual(fertilizerNeed(2.5, 45, 50), { kg: 112.5, bags: 3, cost: 0 })
  assert.deepEqual(fertilizerNeed(2, 50, 50, 30000), { kg: 100, bags: 2, cost: 60000 })
  // Float noise does not add a bag: 0.3 ha × 100 kg = 30 kg, exactly 0.6 of a 50 kg bag
  assert.equal(fertilizerNeed(0.1 + 0.2, 100, 50).bags, 1)
  assert.equal(fertilizerNeed(0.1 + 0.2, 100, 50).kg, 30)
  assert.deepEqual(fertilizerNeed(0, 45, 50), { kg: 0, bags: 0, cost: 0 })
  assert.equal(fertilizerNeed(1, 45, 0).bags, 0)
})

test('plants, seed and dose per stand', () => {
  // 75 cm × 25 cm, one plant per stand = 53,333 plants/ha
  const p = plantPopulation(75, 25)
  close(p.stands, 1e8 / 1875)
  close(p.plants, p.stands)
  close(plantPopulation(75, 50, 2).plants, 2 * (1e8 / 3750))
  assert.deepEqual(plantPopulation(0, 25), { stands: 0, plants: 0 })
  // 50,000 seeds at 300 g per 1,000 = 15 kg
  close(seedKg(50000, 300), 15)
  assert.equal(seedKg(50000, 0), 0)
  // 100 kg/ha over 40,000 stands = 2.5 g each
  close(gramsPerStand(100, 40000), 2.5)
  assert.equal(gramsPerStand(100, 0), 0)
})

test('break-even figures', () => {
  const b = breakEven(100000, 2000, 80)
  assert.equal(b.price, 50)
  assert.equal(b.kg, 1250)
  assert.equal(b.balance, 60000)
  assert.deepEqual(breakEven(100000, 0, 0), { price: null, kg: null, balance: null })
  assert.equal(breakEven(0, 100, 50).balance, 5000)
  assert.equal(breakEven(-5, 100, 50).price, 0)
})

test('spray mix for a knapsack', () => {
  // 1 L/ha at 200 L/ha in 16 L tanks: 12.5 tanks/ha, 80 mL per tank
  const m = sprayMix(1, 200, 16, 2)
  close(m.tanksPerHa, 12.5)
  close(m.perTank * 1000, 80)
  assert.equal(m.tanks, 25)
  close(m.product, 2)
  close(m.water, 400)
  assert.equal(sprayMix(1, 200, 16, 0).tanks, 0)
  assert.deepEqual(sprayMix(0, 200, 16, 1), { tanksPerHa: 0, perTank: 0, tanks: 0, product: 0, water: 0 })
})

test('repeat dates: weekly, fortnightly and monthly with short months', () => {
  assert.deepEqual(repeatDates('2026-12-19', 'week', 4), ['2026-12-19', '2026-12-26', '2027-01-02', '2027-01-09'])
  assert.deepEqual(repeatDates('2026-12-19', '2weeks', 3), ['2026-12-19', '2027-01-02', '2027-01-16'])
  assert.deepEqual(repeatDates('2027-01-31', 'month', 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  assert.deepEqual(repeatDates('2028-01-31', 'month', 2), ['2028-01-31', '2028-02-29'])
  assert.deepEqual(repeatDates('nope', 'week', 3), [])
  assert.deepEqual(repeatDates('2026-12-19', 'week', 0), [])
  assert.equal(repeatDates('2026-12-19', 'week', 1000).length, 52)
  assert.deepEqual(repeatDates('2200-12-20', 'week', 3), ['2200-12-20', '2200-12-27'])
})
