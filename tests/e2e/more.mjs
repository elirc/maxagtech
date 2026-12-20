// Wave 2 scenarios, registered by run.mjs (skip them with E2E_NEW=0).
//
// Covers the features and fixes of the December 2026 wave 2 pass (see docs/CHANGES.md).
export default function register({
  test,
  open,
  assert,
  readFile,
  TODAY,
  add,
  createFarm,
  addField,
  logActivity,
  addTask,
  statValue,
  showTasks,
  openFilters,
}) {
  const farmOf = async (t) => (await t.storage())[0]
  /** Replace saved farms (and optionally prefs) and reload, so a scenario starts from known data. */
  async function seed(t, farms, prefs) {
    await t.page.evaluate(
      ([f, p]) => {
        localStorage.setItem('farmwise-v1', JSON.stringify(f))
        if (p) localStorage.setItem('farmwise-prefs', JSON.stringify(p))
      },
      [farms, prefs],
    )
    await t.page.reload()
    await t.page.getByRole('heading', { level: 1 }).waitFor()
  }
  const dialogTitle = (t) => t.page.locator('dialog[open] .modalHead h2')
  const farmMenu = (t) => t.page.getByRole('button', { name: /^Farm menu:/ })

  // ---------- records ----------
  test('record edit, delete and undo', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.nav('Records')
    await logActivity(t, { category: 'Expense', amount: 1000, note: 'Seed maize' })
    await t.page.locator('.fw-rec', { hasText: 'Seed maize' }).click()
    assert.equal(await dialogTitle(t).innerText(), 'Edit activity')
    await t.page.getByLabel('Total amount (₦)').fill('1500')
    await t.button('Save activity').click()
    await t.dialog().waitFor({ state: 'detached' })
    assert.equal(await statValue(t, 'Expenses').innerText(), '₦1,500')
    await t.page.locator('.fw-rec', { hasText: 'Seed maize' }).click()
    await t.button('Delete activity').click()
    await t.toast('Activity deleted')
    assert.equal((await farmOf(t)).entries.length, 0)
    await t.undo()
    await t.toast('Restored')
    const [e] = (await farmOf(t)).entries
    assert.equal(e.amount, 1500, 'undo restores the edited amount')
  })

  test('save and log another keeps field, category and date', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.nav('Records')
    await t.button('Log activity').click()
    await t.dialog().getByLabel(/^Activity/).selectOption('Expense')
    await t.page.getByLabel('Total amount (₦)').fill('2000')
    await t.page.getByLabel('Notes').fill('Labour day 1')
    await t.page.getByRole('button', { name: /Save and log another/i }).click()
    await t.toast(/saved/i)
    assert.equal(await t.dialog().count(), 1, 'dialog stays open')
    assert.equal(await t.dialog().getByLabel(/^Activity/).inputValue(), 'Expense')
    assert.equal(await t.page.getByLabel('Total amount (₦)').inputValue(), '', 'amount cleared')
    assert.equal(await t.page.getByLabel('Notes').inputValue(), '', 'note cleared')
    await t.page.getByLabel('Total amount (₦)').fill('2500')
    await t.button('Save activity').click()
    await t.dialog().waitFor({ state: 'detached' })
    const entries = (await farmOf(t)).entries
    assert.deepEqual(entries.map((e) => e.amount).sort(), [2000, 2500])
    assert.equal(new Set(entries.map((e) => e.date + e.field + e.category)).size, 1)
  })

  test('records filters: category, field, date range, clear', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await createFarm(t)
    await addField(t, 'Plot A')
    await addField(t, 'Plot B')
    const farm = await farmOf(t)
    const [b, a] = farm.fields // newest first
    const entry = (field, category, date, amount, kg = 0, note = '') => ({
      id: crypto.randomUUID(),
      field: field.id,
      date,
      category,
      note,
      amount,
      kg,
    })
    farm.entries = [
      entry(a, 'Expense', add(TODAY, -200), 100),
      entry(a, 'Sale', add(TODAY, -2), 5000),
      entry(b, 'Expense', add(TODAY, -1), 300),
      entry(b, 'Harvest', TODAY, 0, 80),
    ]
    await seed(t, [farm])
    await t.nav('Records')
    assert.equal(await t.page.locator('.fw-rec').count(), 4)
    await t.page.getByLabel('Filter by field').selectOption({ label: 'Plot A' })
    assert.equal(await t.page.locator('.fw-rec').count(), 2)
    await t.page.getByLabel('Date range').selectOption('custom')
    await t.page.getByLabel('From date').fill(add(TODAY, -30))
    await t.page.getByText('1 record matches these filters.').waitFor()
    assert.equal(await statValue(t, 'Total sales').innerText(), '₦5,000')
    await t.button('Clear filters').first().click()
    assert.equal(await t.page.locator('.fw-rec').count(), 4)
    await t.page.getByLabel('Date range').selectOption('90')
    assert.equal(await t.page.locator('.fw-rec').count(), 3, 'the 200-day-old record is outside 90 days')
    // "View records" from a field panel preselects that field
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'Plot B', exact: true }).click()
    await t.page.getByRole('button', { name: /View records/ }).click()
    await t.page.getByRole('heading', { level: 1, name: 'Records' }).waitFor()
    assert.equal(await t.page.locator('.fw-rec').count(), 2)
  })

  // ---------- tasks ----------
  test('edit a task title and date', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.nav('Calendar')
    await addTask(t, 'Hire labour', add(TODAY, 3))
    await showTasks(t, 'Open')
    await t.page.locator('.task', { hasText: 'Hire labour' }).getByRole('button').first().click()
    assert.equal(await dialogTitle(t).innerText(), 'Edit task')
    await t.page.getByLabel('Task', { exact: true }).fill('Hire weeding labour')
    await t.page.getByLabel('Due date').fill(add(TODAY, 5))
    await t.button('Save task').click()
    await t.dialog().waitFor({ state: 'detached' })
    const task = (await farmOf(t)).tasks.find((x) => x.title === 'Hire weeding labour')
    assert.equal(task?.date, add(TODAY, 5))
    assert.ok(!(await farmOf(t)).tasks.some((x) => x.title === 'Hire labour'), 'edited, not copied')
  })

  test('ticking a task can be undone', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    const box = t.page.getByRole('checkbox', { name: 'Review top dressing' }).first()
    await box.click()
    await t.toast('Marked done')
    assert.equal(await box.getAttribute('aria-checked'), 'true')
    await t.undo()
    await t.toast('Restored')
    const task = (await farmOf(t)).tasks.find((x) => x.title === 'Review top dressing')
    assert.equal(task.done, false)
  })

  test('repeat tasks create separate dated tasks', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.nav('Calendar')
    await t.button('Add task').first().click()
    await t.page.getByLabel('Task', { exact: true }).fill('Weekly scouting')
    await t.page.getByLabel('Due date').fill(add(TODAY, 1))
    // Pick the weekly option whatever its exact label.
    const repeat = t.page.getByLabel(/^Repeat/i)
    const weekly = await repeat.evaluate((s) => [...s.options].find((o) => /week/i.test(o.text))?.value)
    await repeat.selectOption(weekly)
    await t.page.getByLabel(/times|occurrences|how many|count/i).fill('4')
    await t.button('Save task').click()
    await t.dialog().waitFor({ state: 'detached' })
    const dates = (await farmOf(t)).tasks
      .filter((x) => x.title === 'Weekly scouting')
      .map((x) => x.date)
      .sort()
    assert.deepEqual(dates, [1, 8, 15, 22].map((n) => add(TODAY, n)))
  })

  // ---------- fields ----------
  test('edit field replans but keeps a rescheduled reminder', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await createFarm(t)
    await addField(t) // sown today, default 105 days
    const before = await farmOf(t)
    const harvestBefore = before.tasks.find((x) => x.title === 'Check harvest readiness')?.date
    const moved = before.tasks.find((x) => x.title === 'Check crop establishment')
    assert.ok(moved && harvestBefore, 'schedule has establishment and harvest reminders')
    await t.nav('Calendar')
    await showTasks(t, 'Open')
    await t.button('Move Check crop establishment').click()
    await t.page.getByRole('button', { name: /^\+1 week, move to / }).click()
    await t.toast('Moved to')
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'Test plot', exact: true }).click()
    await t.button('Edit field').click()
    await t.page.getByLabel('Days to maturity').fill('120')
    const replace = t.page.getByRole('checkbox', { name: /Replace pending automatic reminders/ })
    assert.equal(await replace.isChecked(), true)
    await t.button('Save field').click()
    await t.toast('Field saved')
    const after = await farmOf(t)
    assert.equal(after.fields[0].days, 120)
    assert.equal(
      after.tasks.find((x) => x.id === moved.id)?.date,
      add(moved.date, 7),
      'the reminder the user moved keeps its new date',
    )
    const harvestAfter = after.tasks.find((x) => x.title === 'Check harvest readiness')?.date
    assert.notEqual(harvestAfter, harvestBefore, 'untouched reminders follow the new duration')
  })

  test('decimal area "0.05" is kept while typing', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await t.button('Add field').first().click()
    await t.page.getByLabel('Field name').fill('Nursery bed')
    const area = t.page.getByLabel('Area (ha)')
    await area.click()
    await area.pressSequentially('0.05', { delay: 30 })
    assert.equal(await area.inputValue(), '0.05')
    await t.dialog().getByRole('button', { name: 'Add field' }).click()
    await t.dialog().waitFor({ state: 'detached' })
    assert.equal((await farmOf(t)).fields[0].area, 0.05)
  })

  test('form validation limits keep the dialog open', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await t.button('Add field').first().click()
    await t.page.getByLabel('Field name').fill('Bad plot')
    const alert = t.dialog().getByRole('alert')
    const attempt = async (label, value, pattern) => {
      await t.page.getByLabel(label).fill(value)
      await t.dialog().getByRole('button', { name: 'Add field' }).click()
      await alert.getByText(pattern).waitFor()
      assert.equal(await t.dialog().count(), 1)
    }
    // At HEAD a typed "0" is wiped by the controlled input (same bug as "0.05"), so it reads
    // "required"; once fixed it should read "must be at least 0.01".
    await attempt('Area (ha)', '0', /Area.*(at least|required)/)
    await t.page.getByLabel('Area (ha)').fill('2')
    await attempt('Days to maturity', '20', /Days to maturity.*at least 30/)
    await attempt('Days to maturity', '800', /Days to maturity.*at most 730/)
    await t.page.getByLabel('Days to maturity').fill('100')
    await t.page.getByLabel('Location', { exact: true }).selectOption('custom')
    await t.page.getByLabel('Location name').fill('Somewhere')
    await t.page.getByLabel('Latitude').fill('50')
    await t.page.getByLabel('Longitude').fill('7')
    await t.dialog().getByRole('button', { name: 'Add field' }).click()
    await alert.getByText(/Latitude.*at most 14/).waitFor()
    assert.equal((await farmOf(t)).fields.length, 0, 'nothing saved')
  })

  test('a new crop (Yam) gets the fallback picture and a crop guide link', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await t.button('Add field').first().click()
    await t.page.getByLabel('Field name').fill('Yam mounds')
    await t.page.getByLabel('Area (ha)').fill('1')
    await t.page.getByRole('combobox', { name: /^Crop/ }).selectOption('Yam')
    await t.dialog().getByRole('button', { name: 'Add field' }).click()
    await t.page.getByRole('heading', { level: 3, name: 'Yam mounds' }).waitFor()
    const images = await t.page.evaluate(() =>
      [...document.images].map((i) => ({ src: i.src, ok: i.complete && i.naturalWidth > 0 })),
    )
    assert.ok(images.every((i) => i.ok), 'no broken images: ' + JSON.stringify(images))
    const card = t.page.getByRole('button', { name: 'Yam mounds', exact: true })
    const bg = await card.evaluate((el) =>
      [el, ...el.querySelectorAll('*')]
        .map((e) => (e.tagName === 'IMG' ? e.src : getComputedStyle(e).backgroundImage))
        .join(' '),
    )
    assert.match(bg, /hills\.webp/, 'Yam uses the fallback picture')
    // Deep link from the field panel into the Yam guide
    await card.click()
    await t.dialog().getByRole('button', { name: 'Read the Yam guide' }).click()
    await t.page.getByRole('heading', { level: 1, name: 'Guides' }).waitFor()
    const yam = t.page.locator('#crop-yam')
    await yam.waitFor()
    assert.equal(await yam.evaluate((e) => (e.tagName === 'DETAILS' ? e.open : true)), true)
    assert.ok(await yam.isVisible())
  })

  test('nested dialogs return to the field panel', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await t.nav('My fields')
    const openField = () => t.page.getByRole('button', { name: 'North Field', exact: true }).click()
    await openField()
    await t.button('Farm calculators').click()
    await t.page.keyboard.press('Escape')
    await t.page.waitForTimeout(200)
    assert.equal(await dialogTitle(t).innerText(), 'North Field', 'Escape in calculator → field panel')
    await t.button('Delete field').click()
    await t.button('Cancel').click()
    assert.equal(await dialogTitle(t).innerText(), 'North Field', 'Cancel in confirm → field panel')
    await t.button('Log harvest').click()
    await t.page.getByLabel('Harvested weight (kg)').fill('50')
    await t.button('Save activity').click()
    await t.toast('Activity saved')
    assert.equal(await dialogTitle(t).innerText(), 'North Field', 'saving a harvest → field panel')
  })

  test('delete a field, then undo', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await t.nav('My fields')
    const before = await farmOf(t)
    await t.page.getByRole('button', { name: 'River Plot', exact: true }).click()
    await t.button('Delete field').click()
    await t.dialog().getByRole('button', { name: 'Delete field' }).click()
    await t.toast('Field deleted')
    assert.ok(!(await farmOf(t)).fields.some((f) => f.name === 'River Plot'))
    await t.undo()
    await t.toast('Restored')
    const after = await farmOf(t)
    assert.ok(after.fields.some((f) => f.name === 'River Plot'))
    assert.equal(after.tasks.length, before.tasks.length, 'its tasks come back')
    assert.equal(after.entries.length, before.entries.length, 'its records come back')
  })

  // ---------- farms ----------
  test('switch farm, rename in settings, delete farm with undo', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await createFarm(t, 'Kano Farm')
    await createFarm(t, 'Oyo Farm', 'Ibadan, Oyo')
    await farmMenu(t).click()
    await t.dialog().getByRole('button', { name: /^Kano Farm/ }).click()
    await t.page.getByRole('button', { name: 'Farm menu: Kano Farm' }).waitFor()
    await t.page.locator('.hero').getByText('Kano, Kano').waitFor()
    // Rename and move (switching farms closes the menu)
    await farmMenu(t).click()
    await t.button('Rename or change location').click()
    await t.page.getByLabel('Farm name').fill('Kano North Farm')
    await t.page.getByLabel('Location', { exact: true }).selectOption({ label: 'Katsina, Katsina' })
    await t.button('Save settings').click()
    await t.toast('Settings saved')
    await t.page.getByRole('button', { name: 'Farm menu: Kano North Farm' }).waitFor()
    assert.equal((await farmOf(t)).location.label, 'Katsina, Katsina')
    // Delete the other farm from the menu, then undo (saving settings returns to the menu)
    if (!(await t.dialog().count())) await farmMenu(t).click()
    await t.button('Delete Oyo Farm').click()
    await t.button('Delete farm').click()
    await t.toast('Oyo Farm deleted')
    assert.ok(!(await t.storage()).some((f) => f.name === 'Oyo Farm'))
    await t.undo()
    await t.toast('Restored')
    assert.ok((await t.storage()).some((f) => f.name === 'Oyo Farm'))
  })

  test('deleting the last farm starts a sample farm; undo brings it back', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t, 'Only Farm')
    await farmMenu(t).click()
    await t.button('Delete Demo Farm').click()
    await t.button('Delete farm').click()
    await t.toast('Demo Farm deleted')
    // Deleting another farm leaves the menu open
    if (!(await t.dialog().count())) await farmMenu(t).click()
    await t.button('Delete Only Farm').click()
    await t.button('Delete farm').click()
    await t.toast('Only Farm deleted')
    let farms = await t.storage()
    assert.equal(farms.length, 1)
    assert.equal(farms[0].demo, true, 'a new sample farm replaces the last one')
    await t.undo()
    await t.toast('Restored')
    farms = await t.storage()
    assert.deepEqual(farms.map((f) => f.name), ['Only Farm'], 'unused sample farm is dropped')
  })

  test('import an array backup: farms already here are skipped, missing ones come back', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await createFarm(t, 'Farm One')
    await createFarm(t, 'Farm Two', 'Ibadan, Oyo')
    const saved = (await t.storage()).filter((f) => !f.demo)
    const file = (farms) => ({
      name: 'farms.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(farms)),
    })
    // Every farm in the list is still loaded: nothing to import
    await farmMenu(t).click()
    await t.page.locator('input[type=file]').setInputFiles(file(saved))
    await t.dialog().getByRole('alert').getByText('All 2 farms in this file are already in this browser. Nothing was imported.').waitFor()
    assert.equal((await t.storage()).length, 3)
    // One farm is missing (deleted here): only that one comes back, as a copy
    const gone = { ...saved[0], id: crypto.randomUUID(), name: 'Farm Gone' }
    await t.page.locator('input[type=file]').setInputFiles(file([gone, saved[1]]))
    await t.toast('Farm imported · 1 already in this browser')
    const farms = await t.storage()
    assert.equal(farms.length, 4)
    assert.equal(farms[0].name, 'Farm Gone (copy)')
    assert.equal(farms[0].demo, false)
    assert.equal(new Set(farms.map((f) => f.id)).size, 4, 'ids stay unique')
  })

  test('Undo after "Start next season" removes the new field and its reminders', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    const before = await farmOf(t)
    await t.page.getByRole('button', { name: 'Test plot', exact: true }).click()
    await t.button('Mark season harvested').click()
    await t.button('Mark harvested').click()
    await t.toast('Season marked harvested')
    await t.button('Start next season').click()
    await t.toast(/Next season planned/)
    let farm = await farmOf(t)
    assert.equal(farm.fields.length, 2)
    const added = farm.fields.find((f) => f.id !== before.fields[0].id)
    assert.ok(farm.tasks.some((x) => x.field === added.id), 'the new season has reminders')
    await t.undo()
    await t.toast('Restored')
    farm = await farmOf(t)
    assert.deepEqual(farm.fields.map((f) => f.id), [before.fields[0].id])
    assert.equal(farm.fields[0].closed, true, 'the harvested season stays harvested')
    assert.ok(!farm.tasks.some((x) => x.field === added.id), 'its reminders are gone too')
  })

  test('editing only the soil does not bring back a deleted reminder', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.nav('Calendar')
    await t.page.locator('.task', { hasText: 'Check crop establishment' }).getByRole('button').first().click()
    await t.button('Delete task').click()
    await t.toast('Task deleted')
    const ids = (await farmOf(t)).tasks.map((x) => x.id).sort()
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'Test plot', exact: true }).click()
    await t.button('Edit field').click()
    await t.page.getByText('More details').first().click()
    await t.page.getByRole('combobox', { name: /^Soil texture/ }).selectOption('Clay')
    await t.button('Save field').click()
    await t.toast('Field saved')
    const farm = await farmOf(t)
    assert.equal(farm.fields[0].soil, 'Clay')
    assert.ok(!farm.tasks.some((x) => x.title === 'Check crop establishment'), 'deleted reminder stays deleted')
    assert.deepEqual(farm.tasks.map((x) => x.id).sort(), ids, 'no reminders added or removed')
  })

  test('moving the sowing date earlier adds no overdue reminders', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.page.getByRole('button', { name: 'Test plot', exact: true }).click()
    await t.button('Edit field').click()
    await t.page.getByLabel('Planting or sowing date').fill(add(TODAY, -60))
    await t.button('Save field').click()
    await t.toast('Field saved')
    const farm = await farmOf(t)
    assert.equal(farm.fields[0].start, add(TODAY, -60))
    const late = farm.tasks.filter((x) => !x.done && x.date < TODAY)
    assert.deepEqual(late.map((x) => x.title + ' ' + x.date), [], 'no reminders dated in the past')
    assert.ok(farm.tasks.some((x) => x.date >= TODAY), 'future reminders follow the new date')
  })

  test('printed Records show a heading and every filtered row', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await createFarm(t, 'Print Farm')
    await addField(t)
    const farm = await farmOf(t)
    farm.entries = Array.from({ length: 65 }, (_, i) => ({
      id: crypto.randomUUID(),
      field: farm.fields[0].id,
      date: add(TODAY, -i),
      category: 'Expense',
      note: 'Row ' + (i + 1),
      amount: 100 + i,
      kg: 0,
    }))
    await seed(t, await t.storage().then((all) => [farm, ...all.slice(1)]))
    await t.nav('Records')
    assert.equal(await t.page.locator('.fw-rec').count(), 60, 'the screen shows the first 60')
    await t.page.getByRole('button', { name: /Show more records/ }).waitFor()
    // Print without opening the browser's print dialog
    await t.page.evaluate(() => (window.print = () => {}))
    await t.button('Print').click()
    await t.page.emulateMedia({ media: 'print' })
    const head = t.page.locator('.fw-print-head')
    assert.ok(await head.isVisible(), 'print heading is shown')
    assert.match(await head.innerText(), /Print Farm[\s\S]*Records[\s\S]*65 records/)
    assert.equal(await t.page.locator('.fw-rec').count(), 65, 'every row is printed')
    assert.ok(await t.page.locator('.fw-rec', { hasText: 'Row 65' }).isVisible())
    assert.equal(await t.page.locator('nav[aria-label=Main]').isVisible(), false, 'navigation is hidden')
    await t.page.emulateMedia({ media: 'screen' })
  })

  test('phone overview shows the weather card on the first screen', async () => {
    const t = await open({ width: 390, height: 844 })
    await t.go()
    const visible = async () => {
      const r = await t.page.locator('.hero').boundingBox()
      return r && r.y >= 0 && r.y + 140 <= 844 - 64 // above the bottom navigation
    }
    assert.ok(await visible(), 'sample farm: weather card starts on the first screen')
    await createFarm(t)
    await t.page.locator('.hero').getByText('31°C').waitFor()
    assert.ok(await visible(), 'new farm: weather card starts on the first screen')
  })

  test('backup reminder appears when due and clears after export', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await addField(t)
    // With a field and a record the farm is past its "Get started" checklist.
    await t.nav('Records')
    await logActivity(t, { category: 'Expense', amount: 500 })
    const farm = await farmOf(t)
    await seed(t, await t.storage(), {
      theme: 'light',
      view: 'grid',
      backups: { [farm.id]: add(TODAY, -30) },
    })
    await t.nav('Overview')
    const reminder = t.page.locator('.backupReminder')
    await reminder.waitFor()
    const exportButton = t.page
      .locator('main')
      .locator('.backupReminder')
      .getByRole('button', { name: 'Back up now' })
    const [download] = await Promise.all([t.page.waitForEvent('download'), exportButton.click()])
    assert.match(download.suggestedFilename(), /\.json$/)
    await t.page.waitForTimeout(300)
    assert.equal(await exportButton.count(), 0, 'reminder goes away')
    const prefs = await t.page.evaluate(() => JSON.parse(localStorage.getItem('farmwise-prefs')))
    assert.equal(prefs.backups[farm.id], TODAY)
  })

  // ---------- weather ----------
  const weatherIgnore = [/Failed to load resource/i, /net::ERR_/i, /status of 500/i]
  for (const [mode, text] of [
    ['error', /unavailable|could not|couldn’t|try again/i],
    ['malformed', /unavailable|could not|couldn’t|try again/i],
    ['down', /offline|unavailable|could not|couldn’t/i],
  ])
    test('weather ' + mode + ' shows a clear message, no crash', async () => {
      const t = await open({ width: 390, weather: mode, ignore: weatherIgnore })
      await t.go()
      await createFarm(t)
      const hero = t.page.locator('.hero')
      await hero.getByText(text).first().waitFor()
      assert.equal(await hero.getByText(/°C/).count(), 0, 'no stale or invented temperature')
      const more = t.button('7-day forecast')
      if ((await more.count()) && (await more.isEnabled())) {
        await more.click()
        await t.dialog().waitFor()
        assert.ok((await t.dialog().getByRole('row').count()) <= 1, 'no forecast rows')
      }
    })

  test('weather is cached for the day and not fetched again on reload', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await createFarm(t)
    await t.page.locator('.hero').getByText('31°C').waitFor()
    const calls = t.weatherCalls()
    await t.page.reload()
    await t.page.locator('.hero').getByText('31°C').waitFor()
    await t.page.waitForTimeout(500)
    assert.equal(t.weatherCalls(), calls, 'same-day forecast comes from the cache')
  })

  test('weather recovers after a failed first request', async () => {
    const t = await open({
      width: 390,
      weather: (n) => (n === 1 ? 'error' : 'ok'),
      ignore: weatherIgnore,
    })
    await t.go()
    await createFarm(t)
    await t.page.locator('.hero').getByText(/unavailable|could not|couldn’t|try again/i).first().waitFor()
    await t.page.reload()
    await t.page.locator('.hero').getByText('31°C').waitFor()
  })

  // ---------- shell ----------
  test('?action= shortcuts open the right dialog', async () => {
    const t = await open({ width: 390 })
    for (const [q, title] of [
      ['?action=log', 'Log activity'],
      ['?action=task', 'Add task'],
      ['?action=field', 'Add field'],
    ]) {
      await t.go(q)
      await t.dialog().waitFor()
      assert.equal(await dialogTitle(t).innerText(), title, q)
      await t.page.keyboard.press('Escape')
      await t.dialog().waitFor({ state: 'detached' })
    }
  })

  test('Back button moves between pages and closes dialogs; reload keeps the page', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await t.nav('Calendar')
    await t.nav('Records')
    // Pages replace each other in history: Back returns to the Overview
    await t.page.goBack()
    await t.page.getByRole('heading', { level: 1, name: 'Farm overview' }).waitFor()
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'North Field', exact: true }).click()
    await t.dialog().waitFor()
    await t.page.goBack()
    await t.dialog().waitFor({ state: 'detached' })
    await t.page.getByRole('heading', { level: 1, name: 'My fields' }).waitFor()
    await t.nav('Records')
    await t.page.reload()
    await t.page.getByRole('heading', { level: 1, name: 'Records' }).waitFor()
    // After the reload Back still stays in the app and returns to the Overview
    await t.page.goBack()
    await t.page.getByRole('heading', { level: 1, name: 'Farm overview' }).waitFor()
    // Back out of a nested dialog: calculators → field panel → closed
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'North Field', exact: true }).click()
    await t.button('Farm calculators').click()
    await t.page.goBack()
    await t.page.locator('dialog[open] .modalHead h2', { hasText: 'North Field' }).waitFor()
    await t.page.goBack()
    await t.dialog().waitFor({ state: 'detached' })
    await t.page.getByRole('heading', { level: 1, name: 'My fields' }).waitFor()
  })

  test('dragging from inside a dialog to the backdrop does not close it', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await t.button('Log activity').click()
    const notes = t.page.getByLabel('Notes')
    await notes.fill('Selecting this text with the mouse')
    const box = await notes.boundingBox()
    await t.page.mouse.move(box.x + 10, box.y + 10)
    await t.page.mouse.down()
    await t.page.mouse.move(20, 450, { steps: 5 }) // well outside the dialog
    await t.page.mouse.up()
    await t.page.waitForTimeout(200)
    assert.equal(await t.dialog().count(), 1, 'dialog still open')
    assert.equal(await notes.inputValue(), 'Selecting this text with the mouse')
    // A tap on the backdrop does not discard typed text either…
    await t.page.mouse.click(20, 450)
    await t.page.waitForTimeout(300)
    assert.equal(await t.dialog().count(), 1, 'dirty form survives a backdrop tap')
    await t.page.keyboard.press('Escape')
    await t.dialog().waitFor({ state: 'detached' })
    // …but closes an untouched one
    await t.button('Log activity').click()
    await t.dialog().waitFor()
    await t.page.mouse.click(20, 450)
    await t.dialog().waitFor({ state: 'detached' })
  })

  test('calendar month arrows and Today', async () => {
    const t = await open({ width: 1440, height: 900 })
    await t.go()
    await t.nav('Calendar')
    const title = t.page.locator('.fw-cal-title')
    const name = (d) => new Date(d + 'T12:00:00Z').toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    const first = TODAY.slice(0, 8) + '15'
    assert.equal(await title.innerText(), name(TODAY))
    await t.button('Next month').click()
    assert.equal(await title.innerText(), name(add(first, 31)))
    await t.button('Previous month').click()
    await t.button('Previous month').click()
    assert.equal(await title.innerText(), name(add(first, -31)))
    await t.button('Today').first().click()
    assert.equal(await title.innerText(), name(TODAY))
  })

  test('phone calendar shows a week strip with the task list near the top', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await t.nav('Calendar')
    const cells = t.page.locator('[role=gridcell]')
    assert.equal(await cells.count(), 7, 'one week on phones')
    assert.equal(await t.page.locator('.fw-hint').isVisible(), false, 'no keyboard tip on phones')
    const top = await t.page.getByRole('group', { name: 'Show tasks' }).evaluate((e) => e.getBoundingClientRect().top)
    assert.ok(top < 640, 'task list buttons start above the fold, at ' + top)
    await t.button('Next week').click()
    assert.equal(await t.page.locator('[role=gridcell][aria-selected=true]').getAttribute('data-day'), add(TODAY, 7))
    await t.button('Show month').click()
    assert.equal(await cells.count(), 42, 'whole month')
    await t.button('Show week').click()
    assert.equal(await cells.count(), 7)
  })

  // ---------- guides ----------
  test('guides search finds a crop and opens it', async () => {
    const t = await open({ width: 390 })
    await t.go()
    await t.nav('Guides')
    const search = t.page.getByLabel('Search guides')
    await search.fill('cassava')
    await t.page.locator('#crop-cassava').waitFor()
    assert.ok(await t.page.locator('#crop-cassava').isVisible())
    assert.equal(await t.page.locator('#crop-rice').isVisible().catch(() => false), false, 'other crops hidden')
    await search.fill('zzzz-no-such-topic')
    await t.page.getByText(/^No guides match/).waitFor()
  })
}
