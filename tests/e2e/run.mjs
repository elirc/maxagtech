// End-to-end suite for Farmwise. Plain Node + node:assert, driven by playwright-core.
//
//   node tests/e2e/run.mjs              build into a temporary folder, serve it on a free port,
//                                       run every scenario, delete the folder
//   E2E_ONLY=records,undo ...           run scenarios whose name contains any of these words
//   E2E_SKIP_BUILD=1 ...                serve an existing build instead: E2E_DIST (default ./dist)
//   E2E_DIST=C:/tmp/fw ...              with E2E_SKIP_BUILD, the folder to serve
//   E2E_KEEP=1 ...                      keep the temporary build and print its path
//   E2E_HEADED=1 ...                    watch it run
//   E2E_WORKERS=1 ...                   scenarios side by side (default 2)
//   E2E_TIMEOUT=30000 ...               per-action timeout in ms (default 20000)
//   E2E_BUILD_TIMEOUT=900 ...           seconds allowed for the build (default 600)
//   E2E_NEW=0 ...                       skip the scenarios in more.mjs
//   E2E_LIST=1 ...                      print scenario names and exit
//
// Each run builds into its own folder, so runs never overwrite ./dist or each other. Prefer
// `node tests/e2e/run.mjs` to `npm run test:e2e` on a busy computer: npm adds 30 s or more.
//
// Browser: the installed Google Chrome (channel "chrome"); set E2E_CHANNEL="" to use a
// Playwright-downloaded Chromium instead. playwright-core is a devDependency; if it is missing,
// set PLAYWRIGHT_CORE to the path of its index.mjs.
//
// The weather API is never contacted: every non-local request is aborted and Open-Meteo calls
// get a fixed forecast (one day has a null rain chance) unless a scenario passes `weather` to
// open(). Any console error or uncaught page error fails the scenario it happened in.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { AsyncLocalStorage } from 'node:async_hooks'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

async function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE && pathToFileURL(resolve(process.env.PLAYWRIGHT_CORE)).href,
    'playwright-core',
    pathToFileURL(join(root, 'test-results', 'package', 'index.mjs')).href,
  ].filter(Boolean)
  for (const c of candidates) {
    try {
      return await import(c)
    } catch {}
  }
  throw Error('playwright-core not found: run npm install, or set PLAYWRIGHT_CORE')
}

// ---------- dates (West Africa Time, same as the app) ----------
const todayNG = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10)
const add = (s, n) => new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10)
const TODAY = todayNG()

// ---------- weather fixture ----------
function forecastFixture() {
  const time = Array.from({ length: 7 }, (_, i) => add(TODAY, i))
  return {
    current: {
      temperature_2m: 31.4,
      relative_humidity_2m: 54,
      wind_speed_10m: 9.6,
      weather_code: 1,
    },
    daily: {
      time,
      weather_code: [1, 2, 3, 61, 95, 0, 0],
      temperature_2m_max: [33, 34, 32, 30, 29, 33, 35],
      temperature_2m_min: [22, 23, 22, 21, 21, 22, 23],
      // Day 3 has no rain chance (Open-Meteo returns null for some days).
      precipitation_probability_max: [10, 20, null, 70, 80, 5, 0],
      precipitation_sum: [0, 0.4, 1.2, 8, 14, 0, 0],
      wind_speed_10m_max: [12, 14, 15, 18, 22, 11, 10],
    },
  }
}

// ---------- build + server ----------
/** Builds the app into `dir` with `node build.mjs` (no npm), without a weather endpoint. */
function buildInto(dir) {
  const env = { ...process.env, DIST_DIR: dir }
  delete env.WEATHER_ENDPOINT
  const seconds = Number(process.env.E2E_BUILD_TIMEOUT) || 600
  const child = spawn(process.execPath, [join(root, 'build.mjs')], { cwd: root, env })
  let log = ''
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => {
      child.kill()
      fail(Error('Build took longer than ' + seconds + ' s (set E2E_BUILD_TIMEOUT):\n' + log))
    }, seconds * 1000)
    child.stdout.on('data', (b) => (log += b))
    child.stderr.on('data', (b) => (log += b))
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) ok(log.trim())
      else fail(Error('Build failed with exit code ' + code + ':\n' + log))
    })
  })
}
const mime = {
  html: 'text/html',
  txt: 'text/plain; charset=utf-8',
  webmanifest: 'application/manifest+json',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
  png: 'image/png',
}
/** Serves `dir` like build.mjs --serve: no-cache, extensionless paths get the app shell. */
function serve(dir) {
  const server = createServer(async (req, res) => {
    try {
      const path = req.url.split('?')[0]
      const filename = path === '/' || !/\.[a-z0-9]+$/i.test(path) ? 'index.html' : path.slice(1)
      if (!/^[a-z0-9_.-]+$/i.test(filename) || !mime[filename.split('.').pop()]) throw Error()
      const body = await readFile(join(dir, filename))
      res.writeHead(200, { 'Content-Type': mime[filename.split('.').pop()], 'Cache-Control': 'no-cache' })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  return new Promise((ok, fail) => {
    server.on('error', fail)
    server.listen(0, '127.0.0.1', () =>
      ok({ base: 'http://127.0.0.1:' + server.address().port + '/', stop: () => server.close() }),
    )
  })
}
async function startServer() {
  let dir,
    temporary = false
  if (process.env.E2E_SKIP_BUILD) {
    dir = resolve(process.env.E2E_DIST || join(root, 'dist'))
    await access(join(dir, 'index.html')).catch(() => {
      throw Error('E2E_SKIP_BUILD: no build in ' + dir + ' (set E2E_DIST or build first)')
    })
    console.log('Serving the existing build in ' + dir)
  } else {
    dir = await mkdtemp(join(tmpdir(), 'farmwise-e2e-'))
    temporary = true
    const t0 = Date.now()
    console.log('Building into ' + dir + ' …')
    await buildInto(dir).catch(async (e) => {
      await rm(dir, { recursive: true, force: true }).catch(() => {})
      throw e
    })
    console.log('Built in ' + ((Date.now() - t0) / 1000).toFixed(0) + 's')
  }
  const server = await serve(dir)
  return {
    base: server.base,
    async stop() {
      server.stop()
      if (!temporary) return
      if (process.env.E2E_KEEP) console.log('Build kept in ' + dir)
      else await rm(dir, { recursive: true, force: true }).catch(() => {})
    },
  }
}

// ---------- harness ----------
let browser, base
const tests = []
/** Contexts opened by the running scenario; closed (and checked for errors) after it. */
const scenario = new AsyncLocalStorage()
const test = (name, fn) => tests.push({ name, fn })

/**
 * Weather API answers for open({ weather }): 'ok' (the fixture), 'error' (HTTP 500), 'malformed'
 * (200 with a body that is not a forecast), 'down' (network failure), or a function of the call
 * number (1, 2, …) returning one of those names or { status, body }.
 */
function weatherReply(mode, n) {
  const m = typeof mode === 'function' ? mode(n) : mode
  if (m === 'down') return 'abort'
  if (m === 'error') return { status: 500, body: '{"error":true,"reason":"test"}' }
  if (m === 'malformed') return { status: 200, body: '{"current":{"temperature_2m":"hot"},"daily":[]}' }
  if (m && typeof m === 'object') return m
  return { status: 200, body: JSON.stringify(forecastFixture()) }
}
const timeout = Number(process.env.E2E_TIMEOUT) || 20000

/**
 * A fresh, isolated browser context (empty storage) with network blocked and error capture.
 * `ignore`: regular expressions for console errors this scenario expects (e.g. a failed request).
 */
async function open({
  width = 390,
  height = 844,
  serviceWorkers = 'block',
  theme,
  weather = 'ok',
  ignore = [],
  geolocation,
} = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    serviceWorkers,
    acceptDownloads: true,
    colorScheme: theme ?? 'light',
    ...(geolocation ? { geolocation, permissions: ['geolocation'] } : {}),
  })
  const errors = []
  let weatherCalls = 0
  await context.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(base)) return route.continue()
    if (url.includes('open-meteo.com')) {
      const reply = weatherReply(weather, ++weatherCalls)
      if (reply === 'abort') return route.abort('internetdisconnected')
      return route.fulfill({ contentType: 'application/json', ...reply })
    }
    return route.abort()
  })
  const watch = (page) => {
    page.setDefaultTimeout(timeout)
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const text = m.text()
      // A blocked or failed weather request is reported by the browser itself, not the app.
      if (ignore.some((r) => r.test(text))) return
      errors.push('console.error: ' + text)
    })
    return page
  }
  context.on('page', watch)
  const page = await context.newPage()
  const h = helpers(page)
  const t = {
    context,
    page,
    ...h,
    errors,
    weatherCalls: () => weatherCalls,
    async newPage() {
      const p = await context.newPage()
      return { page: p, ...helpers(p) }
    },
  }
  scenario.getStore().push(t)
  return t
}

function helpers(page) {
  const button = (name, exact = true) => page.getByRole('button', { name, exact })
  return {
    button,
    async go(where) {
      await page.goto(base + (where || ''))
      await page.getByRole('heading', { level: 1 }).waitFor()
    },
    async nav(name) {
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true }).click()
      await page.getByRole('heading', { level: 1, name: name === 'Overview' ? 'Farm overview' : name }).waitFor()
    },
    dialog: () => page.getByRole('dialog'),
    async storage() {
      return page.evaluate(() => JSON.parse(localStorage.getItem('farmwise-v1') || 'null'))
    },
    async toast(text) {
      await page.locator('.toast').filter({ hasText: text }).waitFor()
    },
    async undo() {
      await page.locator('.toast').getByRole('button', { name: 'Undo' }).click()
    },
    async overflow() {
      return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    },
  }
}

// Shared flows ----------------------------------------------------------------------------
async function createFarm(t, name = 'Kano Farm', town = 'Kano, Kano') {
  await t.page.getByRole('button', { name: /^Farm menu:/ }).click()
  await t.dialog().getByRole('button', { name: 'Create farm' }).click()
  await t.page.getByLabel('Farm name').fill(name)
  await t.page.getByLabel('Location', { exact: true }).selectOption({ label: town })
  await t.dialog().getByRole('button', { name: 'Create farm' }).click()
  await t.page.getByRole('button', { name: 'Farm menu: ' + name }).waitFor()
  await t.dialog().waitFor({ state: 'detached' })
}
async function addField(t, name = 'Test plot', area = '2.5') {
  await t.button('Add field').first().click()
  await t.page.getByLabel('Field name').fill(name)
  await t.page.getByLabel('Area (ha)').fill(area)
  await t.dialog().getByRole('button', { name: 'Add field' }).click()
  await t.page.getByRole('heading', { level: 1, name: 'My fields' }).waitFor()
  await t.page.getByRole('heading', { level: 3, name }).waitFor()
}
async function logActivity(t, { category = 'Expense', amount, kg, note = '' }) {
  await t.button('Log activity').click()
  await t.dialog().getByLabel(/^Activity/).selectOption(category)
  if (amount) await t.page.getByLabel('Total amount (₦)').fill(String(amount))
  if (kg) await t.page.getByLabel('Harvested weight (kg)').fill(String(kg))
  if (note) await t.page.getByLabel('Notes').fill(note)
  await t.button('Save activity').click()
  await t.dialog().waitFor({ state: 'detached' })
}
async function addTask(t, title, date) {
  await t.button('Add task').first().click()
  await t.page.getByLabel('Task', { exact: true }).fill(title)
  await t.page.getByLabel('Due date').fill(date)
  await t.button('Save task').click()
  await t.dialog().waitFor({ state: 'detached' })
}
/** Calendar list mode: the "Show tasks" buttons are named like "Open 4" or "Overdue 1". */
async function showTasks(t, mode) {
  await t.page
    .getByRole('group', { name: 'Show tasks' })
    .getByRole('button', { name: new RegExp('^' + mode + '\\b') })
    .click()
}
/** On phones (≤760px) the Records category, field and date selects sit behind "Filters". */
async function openFilters(t) {
  const btn = t.page.locator('.fw-filter-btn')
  if ((await btn.isVisible()) && (await btn.getAttribute('aria-expanded')) !== 'true') await btn.click()
}
const statValue = (t, label) =>
  t.page.locator('.stats > div').filter({ has: t.page.locator('small', { hasText: label }) }).locator('h3')

// Scenarios -------------------------------------------------------------------------------
for (const width of [390, 1440]) {
  test('demo farm first load @' + width, async () => {
    const t = await open({ width })
    await t.go()
    await t.page.getByRole('heading', { level: 1, name: 'Farm overview' }).waitFor()
    await t.page.getByRole('button', { name: 'Farm menu: Demo Farm' }).waitFor()
    for (const f of ['North Field', 'River Plot', 'East Field'])
      await t.page.getByRole('heading', { level: 3, name: f }).waitFor()
    await t.page.getByText('Sample weather').first().waitFor()
    assert.equal(t.weatherCalls(), 0, 'demo farm must not call the weather API')
    // Three demo tasks due today
    assert.equal(await t.page.locator('.today [role=checkbox]').count(), 3)
  })

  test('create farm, fields, tasks, snooze, undo @' + width, async () => {
    const t = await open({ width })
    await t.go()
    await createFarm(t)
    // Weather comes from the fixture
    await t.page.locator('.hero').getByText('31°C').waitFor()
    await t.page.locator('.hero').getByText('Kano, Kano').waitFor()
    await t.button('7-day forecast').click()
    const rows = t.dialog().getByRole('row')
    await rows.nth(3).waitFor()
    assert.equal(await rows.count(), 8)
    assert.match(await rows.nth(3).innerText(), /–/, 'null rain chance shows a dash')
    await t.button('Close').click()

    // Add field → generated tasks in Calendar
    await addField(t)
    await t.nav('Calendar')
    for (const title of ['Confirm planting conditions', 'Check crop establishment', 'Check harvest readiness'])
      await t.page.getByRole('checkbox', { name: title }).first().waitFor()
    assert.equal(
      await t.page.getByRole('checkbox', { name: 'Prepare field and test soil' }).count(),
      0,
      'reminders dated before today are skipped',
    )

    // Toggle done persists after reload (reload keeps the Calendar page; the Overview shows it)
    await t.page.getByRole('checkbox', { name: /^Confirm planting conditions/ }).click()
    await t.toast('Marked done')
    await t.page.reload()
    await t.page.getByRole('heading', { level: 1, name: 'Calendar' }).waitFor()
    await t.nav('Overview')
    const done = t.page.locator('.today').getByRole('checkbox', { name: /^Confirm planting conditions/ })
    assert.equal(await done.getAttribute('aria-checked'), 'true')

    // Overdue task → snooze to tomorrow
    await t.nav('Calendar')
    await addTask(t, 'Old weeding', add(TODAY, -3))
    await t.nav('Overview')
    await t.page.getByRole('heading', { name: /Needs attention/ }).waitFor()
    await t.page.getByText('1 overdue task').waitFor()
    const line = t.page.locator('.today .fw-due small')
    assert.ok(await line.evaluate((e) => e.scrollWidth <= e.clientWidth), 'overdue date is not cut off')
    await t.nav('Calendar')
    await showTasks(t, 'Overdue')
    await t.button('Move Old weeding').click()
    await t.page.getByRole('button', { name: /^Tomorrow, move to / }).click()
    await t.toast('Moved to')
    let farm = (await t.storage())[0]
    assert.equal(farm.tasks.find((x) => x.title === 'Old weeding').date, add(TODAY, 1))
    await t.page.getByText('No overdue tasks.').waitFor()

    // Delete → Undo restores
    await showTasks(t, 'Open')
    await t.page.locator('.task', { hasText: 'Old weeding' }).getByRole('button').first().click()
    await t.button('Delete task').click()
    await t.toast('Task deleted')
    farm = (await t.storage())[0]
    assert.ok(!farm.tasks.some((x) => x.title === 'Old weeding'))
    await t.undo()
    await t.toast('Restored')
    farm = (await t.storage())[0]
    assert.ok(farm.tasks.some((x) => x.title === 'Old weeding'), 'undo restores the task')
    assert.equal(t.weatherCalls() > 0, true)
  })

  test('records, filters, CSV, field summary, calculator, harvest + undo @' + width, async () => {
    const t = await open({ width })
    await t.go()
    await createFarm(t)
    await addField(t)
    await t.nav('Records')
    await logActivity(t, { category: 'Expense', amount: 22000, note: '=SUM(A1:A9)' })
    await logActivity(t, { category: 'Sale', amount: 50000, note: 'maize sale, "grade A"' })
    await logActivity(t, { category: 'Harvest', kg: 123 })
    assert.equal(await statValue(t, 'Total sales').innerText(), '₦50,000')
    assert.equal(await statValue(t, 'Expenses').innerText(), '₦22,000')
    assert.equal(await statValue(t, 'Cash balance').innerText(), '₦28,000')
    assert.equal(await statValue(t, 'Harvested').innerText(), '123 kg')

    // Per-field table
    const row = t.page.locator('.fw-table tbody tr', { hasText: 'Test plot' })
    assert.equal(await row.locator('td[data-label=Costs]').innerText(), '₦22,000')
    assert.equal(await row.locator('td[data-label=Sales]').innerText(), '₦50,000')
    assert.equal(await row.locator('td[data-label="kg/ha"]').innerText(), '49.2')

    // Filters
    await openFilters(t)
    await t.page.getByLabel('Category').selectOption('Sale')
    await t.page.getByText('1 record matches this filter.').waitFor()
    assert.equal(await t.page.locator('.fw-rec').count(), 1)
    assert.equal(await statValue(t, 'Expenses').innerText(), '₦0')
    await t.button('Clear filters').first().click()
    assert.equal(await t.page.locator('.fw-rec').count(), 3)
    // (Search also matches field, crop and category, so use a word only the note has.)
    await t.page.getByLabel('Search records').fill('grade')
    await t.page.getByText('1 record matches this filter.').waitFor()
    await t.page.getByLabel('Search records').fill('nothing-like-this')
    await t.page.getByText('No records match these filters.').waitFor()
    await t.button('Clear filters').first().click()

    // CSV export
    const [download] = await Promise.all([t.page.waitForEvent('download'), t.button('Export CSV').click()])
    assert.match(download.suggestedFilename(), /^Kano Farm-records-\d{4}-\d{2}-\d{2}\.csv$/)
    const csv = await readFile(await download.path(), 'utf8')
    assert.equal(csv.charCodeAt(0), 0xfeff, 'CSV starts with a BOM')
    const lines = csv.slice(1).split('\r\n')
    assert.equal(lines[0], 'Date,Field,Crop,Category,Amount (NGN),Weight (kg),Note,Type')
    assert.equal(lines.length, 5, 'header + 3 rows + trailing newline')
    assert.ok(lines.some((l) => l.includes(",'=SUM(A1:A9),")), 'formula is neutralised: ' + csv)
    assert.ok(lines.some((l) => l.includes(',"maize sale, ""grade A""",')), 'quotes escaped')

    // Field panel season summary
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'Test plot', exact: true }).click()
    const summary = t.dialog().locator('dl.summary')
    const dd = (label) => summary.locator('div', { has: t.page.locator('dt', { hasText: label }) }).locator('dd')
    assert.equal(await dd('Costs').innerText(), '₦22,000')
    assert.equal(await dd('Sales').innerText(), '₦50,000')
    assert.equal(await dd('Balance').innerText(), '₦28,000')
    assert.equal(await dd('Harvested').innerText(), '123 kg')
    assert.equal(await dd('Yield').innerText(), '49.2 kg/ha')

    // Fertilizer calculator creates a task, then returns to the field panel
    await t.button('Farm calculators').click()
    await t.page.getByRole('tab', { name: 'Fertilizer' }).click()
    await t.page.getByPlaceholder('Product name and grade').fill('Urea')
    await t.page.getByLabel('Product rate (kg/ha)').fill('45')
    await t.dialog().getByText('112.5 kg for 2.5 ha').waitFor()
    await t.button('Create task for today').click()
    await t.toast('Task saved')
    assert.equal(await t.page.locator('dialog[open] .modalHead h2').innerText(), 'Test plot')
    await t.button('Close').click()
    await t.dialog().waitFor({ state: 'detached' })
    await t.nav('Calendar')
    await t.page.getByRole('checkbox', { name: /^Check Urea application/ }).waitFor()

    // Mark season harvested → Undo
    await t.nav('My fields')
    await t.page.getByRole('button', { name: 'Test plot', exact: true }).click()
    await t.button('Mark season harvested').click()
    await t.dialog().getByText('Mark this season harvested').waitFor()
    await t.button('Mark harvested').click()
    await t.toast('Season marked harvested')
    let farm = (await t.storage())[0]
    assert.equal(farm.fields[0].closed, true)
    const openBefore = farm.tasks.filter((x) => !x.done).length
    assert.equal(openBefore, 0, 'open tasks removed')
    await t.page.getByText('No matching fields.').or(t.page.getByText('Add a field to create a crop plan.')).waitFor()
    await t.undo()
    await t.toast('Restored')
    farm = (await t.storage())[0]
    assert.equal(farm.fields[0].closed, false)
    assert.ok(farm.tasks.some((x) => x.title === 'Check Urea application'), 'tasks come back')
  })
}

test('theme, backup export/import, invalid import @1440', async () => {
  const t = await open({ width: 1440, height: 900 })
  await t.go()
  await createFarm(t)
  // Dark theme persists after reload
  await t.page.getByRole('button', { name: /^Farm menu:/ }).click()
  await t.button('Dark').click()
  assert.equal(await t.page.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(await t.button('Dark').getAttribute('aria-pressed'), 'true')
  await t.page.reload()
  await t.page.getByRole('heading', { level: 1 }).waitFor()
  assert.equal(await t.page.evaluate(() => document.documentElement.dataset.theme), 'dark')
  assert.equal(
    await t.page.locator('meta[name="theme-color"]').getAttribute('content'),
    '#17211b',
  )

  // Export backup then import it → "(copy)" farm
  await t.page.getByRole('button', { name: /^Farm menu:/ }).click()
  const [download] = await Promise.all([t.page.waitForEvent('download'), t.button('Export backup').click()])
  assert.match(download.suggestedFilename(), /^Kano Farm-\d{4}-\d{2}-\d{2}\.json$/)
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(backup.name, 'Kano Farm')
  await t.page.locator('input[type=file]').setInputFiles(await download.path())
  await t.page.getByRole('button', { name: 'Farm menu: Kano Farm (copy)' }).waitFor()
  await t.toast('Farm imported')
  const farms = await t.storage()
  assert.deepEqual(
    farms.map((f) => f.name),
    ['Kano Farm (copy)', 'Kano Farm', 'Demo Farm'],
  )
  assert.notEqual(farms[0].id, farms[1].id)

  // Invalid imports show a specific error
  await t.page.getByRole('button', { name: /^Farm menu:/ }).click()
  const input = t.page.locator('input[type=file]')
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{not json') })
  await t.dialog().getByRole('alert').getByText(/This file is not JSON\./).waitFor()
  await input.setInputFiles({
    name: 'wrong.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...backup, location: { label: 'X', lat: 50, lon: 3 } })),
  })
  await t.dialog().getByRole('alert').getByText(/Problem: .*location\.lat/).waitFor()
  assert.equal((await t.storage()).length, 3, 'nothing imported')
})

test('corrupt storage keeps good farms and shows a notice', async () => {
  const t = await open({ width: 390 })
  await t.go()
  await createFarm(t, 'Good Farm', 'Ibadan, Oyo')
  const farms = await t.storage()
  await t.page.evaluate((list) => {
    localStorage.setItem('farmwise-v1', JSON.stringify([list[0], { id: 'broken', name: 42 }]))
  }, farms)
  await t.page.reload()
  await t.page.getByRole('alert').getByText('1 farm could not be read').waitFor()
  await t.page.getByRole('button', { name: 'Farm menu: Good Farm' }).waitFor()
  const keys = await t.page.evaluate(() => Object.keys(localStorage))
  assert.ok(keys.some((k) => k.startsWith('farmwise-v1-corrupt-')), 'original kept as backup')
  await t.page.getByRole('alert').getByRole('button', { name: 'Dismiss' }).click()
  assert.equal(await t.page.getByText('could not be read').count(), 0)
})

test('two tabs stay in sync', async () => {
  const t = await open({ width: 1440, height: 900 })
  await t.go()
  const other = await t.newPage()
  await other.go()
  await t.page.getByRole('checkbox', { name: /^Review top dressing/ }).click()
  await other.toast('Updated from another tab')
  assert.equal(
    await other.page.getByRole('checkbox', { name: /^Review top dressing/ }).getAttribute('aria-checked'),
    'true',
  )
  // And back the other way
  await addField(other, 'Synced plot')
  await t.toast('Updated from another tab')
  await t.nav('My fields')
  await t.page.getByRole('heading', { level: 3, name: 'Synced plot' }).waitFor()
})

test('calendar keyboard navigation', async () => {
  const t = await open({ width: 1440, height: 900 })
  await t.go()
  await t.nav('Calendar')
  const selected = t.page.locator('[role=gridcell][aria-selected=true]')
  assert.equal(await selected.getAttribute('data-day'), TODAY)
  await selected.focus()
  await t.page.keyboard.press('ArrowRight')
  assert.equal(await selected.getAttribute('data-day'), add(TODAY, 1))
  assert.equal(await t.page.evaluate(() => document.activeElement?.getAttribute('data-day')), add(TODAY, 1))
  await t.page.keyboard.press('ArrowDown')
  assert.equal(await selected.getAttribute('data-day'), add(TODAY, 8))
  await t.page.keyboard.press('ArrowLeft')
  assert.equal(await selected.getAttribute('data-day'), add(TODAY, 7))
  await t.page.keyboard.press('Enter')
  await t.page.getByRole('heading', { level: 3, name: new RegExp(String(+add(TODAY, 7).slice(8))) }).first().waitFor()
  const day = new Date(add(TODAY, 7) + 'T12:00:00Z').toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const pressed = t.page.getByRole('group', { name: 'Show tasks' }).locator('[aria-pressed=true]')
  assert.match(await pressed.innerText(), new RegExp('^' + day), 'the list shows the chosen day')
})

test('alerts dialog: snooze menu Escape, focus return, heading order', async () => {
  const t = await open({ width: 390 })
  await t.go()
  const bell = t.page.getByRole('button', { name: /^Notifications/ })
  await bell.click()
  await t.dialog().getByRole('button', { name: 'Move Review top dressing' }).click()
  await t.page.getByRole('button', { name: /^\+1 day, move to / }).waitFor()
  await t.page.keyboard.press('Escape')
  assert.equal(await t.page.locator('.fw-snooze-menu').count(), 0, 'menu closes')
  assert.equal(await t.page.locator('dialog[open]').count(), 1, 'dialog stays open')
  await t.page.keyboard.press('Escape')
  await t.dialog().waitFor({ state: 'detached' })
  assert.equal(await bell.evaluate((b) => b === document.activeElement), true, 'focus returns to the bell')
  // Every page: headings never skip a level
  for (const p of ['Overview', 'My fields', 'Calendar', 'Records', 'Guides']) {
    await t.nav(p)
    const skip = await t.page.evaluate(() => {
      let last = 0
      for (const h of document.querySelectorAll('main h1, main h2, main h3, main h4')) {
        const l = +h.tagName[1]
        if (last && l > last + 1) return h.tagName + ' ' + h.textContent
        last = l
      }
      return ''
    })
    assert.equal(skip, '', p + ' skips a heading level')
  }
})

test('no horizontal overflow at 320px', async () => {
  const t = await open({ width: 320, height: 640 })
  await t.go()
  for (const p of ['Overview', 'My fields', 'Calendar', 'Records', 'Guides']) {
    await t.nav(p)
    assert.ok((await t.overflow()) <= 0, p + ' overflows at 320px by ' + (await t.overflow()) + 'px')
  }
  // Records with data, the list layout and an open field panel too
  await t.nav('Records')
  await logActivity(t, { category: 'Sale', amount: 1234567.89, note: 'A long note '.repeat(12) })
  assert.ok((await t.overflow()) <= 0, 'Records with data overflows')
  await t.nav('My fields')
  await t.button('List view').click()
  assert.ok((await t.overflow()) <= 0, 'list view overflows')
  await t.page.getByRole('button', { name: 'River Plot' }).click()
  const inner = await t.page.evaluate(() => {
    const d = document.querySelector('dialog .inside')
    return d.scrollWidth - d.clientWidth
  })
  assert.ok(inner <= 0, 'field panel overflows by ' + inner + 'px')
})

test('header fits with a long farm name at common widths', async () => {
  const t = await open({ width: 390 })
  await t.go()
  await createFarm(t, 'Bello Family Farms Kaduna')
  for (const width of [320, 360, 366, 375, 390, 412, 768, 1101]) {
    await t.page.setViewportSize({ width, height: 800 })
    assert.ok((await t.overflow()) <= 0, 'page overflows at ' + width + 'px')
    const past = await t.page.evaluate(
      () =>
        document.querySelector('.profile > svg').getBoundingClientRect().right -
        document.querySelector('.top').getBoundingClientRect().right,
    )
    assert.ok(past <= 0.5, 'farm menu sticks out ' + past + 'px at ' + width + 'px')
  }
})

test('offline reload after service worker install', async () => {
  const t = await open({ width: 390, serviceWorkers: 'allow' })
  await t.go()
  await t.page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }))
    return reg.active?.state
  })
  await t.context.setOffline(true)
  await t.page.reload()
  await t.page.getByRole('heading', { level: 1, name: 'Farm overview' }).waitFor()
  await t.page.getByRole('heading', { level: 3, name: 'North Field' }).waitFor()
  // Images and fonts come from the cache too
  const broken = await t.page.evaluate(async () => {
    await document.fonts.ready
    return [...document.images].filter((i) => !i.complete || !i.naturalWidth).map((i) => i.src)
  })
  assert.deepEqual(broken, [])
  await t.nav('Records')
  await logActivity(t, { category: 'Observation', note: 'Logged offline' })
  await t.page.getByText('Logged offline').waitFor()
})

test('undo reverses only its own change', async () => {
  // Ticking a task replaces the "Task deleted" toast with its own Undo: that Undo must reverse
  // only the tick and leave the deletion in place.
  const t = await open({ width: 1440, height: 900 })
  await t.go()
  await t.page.locator('.today').getByText('Review top dressing').click()
  await t.button('Delete task').click()
  await t.toast('Task deleted')
  await t.page.getByRole('checkbox', { name: /^Check soil moisture/ }).first().click()
  await t.toast('Marked done')
  await t.undo()
  await t.toast('Restored')
  const [farm] = await t.storage()
  const tasks = farm.tasks.filter((x) => x.date === TODAY)
  assert.equal(tasks.find((x) => x.title === 'Review top dressing'), undefined, 'still deleted')
  assert.equal(tasks.find((x) => x.title === 'Check soil moisture')?.done, false, 'tick undone')
})

test('undo works while a dialog is open', async () => {
  const t = await open({ width: 390 })
  await t.go()
  await t.page.getByRole('button', { name: /^Notifications/ }).click()
  const before = (await t.storage())[0].tasks
  await t.dialog().getByRole('button', { name: 'Move Review top dressing' }).click()
  await t.dialog().getByRole('button', { name: /^\+1 day/ }).click()
  await t.dialog().locator('.toast').getByRole('button', { name: 'Undo' }).click()
  await t.toast('Restored')
  assert.equal(await t.dialog().count(), 1)
  assert.deepEqual((await t.storage())[0].tasks, before)
})

test('snoozing keeps keyboard focus in the list', async () => {
  const t = await open({ width: 1440, height: 900 })
  await t.go()
  await t.page.getByRole('button', { name: 'Move Review top dressing' }).focus()
  await t.page.keyboard.press('Enter')
  await t.page.keyboard.press('Enter')
  await t.toast('Moved to')
  await t.page.waitForFunction(() => document.activeElement?.matches('.fw-snooze-btn'))
})

test('unreadable data is never overwritten when no copy fits', async () => {
  const t = await open({ width: 390 })
  await t.go()
  const raw = '[{"id":"future","name":"Yam farm"}]'
  await t.page.evaluate((x) => localStorage.setItem('farmwise-v1', x), raw)
  await t.page.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k.includes('-corrupt-')) throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, k, v)
    }
  })
  await t.page.reload()
  const alert = t.page.getByRole('alert')
  await alert.getByText('Changes are not being saved').waitFor()
  await t.page.getByRole('checkbox').first().click()
  assert.equal(await t.page.evaluate(() => localStorage.getItem('farmwise-v1')), raw)
  const [file] = await Promise.all([
    t.page.waitForEvent('download'),
    alert.getByRole('button', { name: 'Download' }).click(),
  ])
  assert.equal(await readFile(await file.path(), 'utf8'), raw)
  await t.page.waitForFunction(
    (x) => localStorage.getItem('farmwise-v1') !== x,
    raw,
  )
})

test('odd shortcut links open the overview', async () => {
  const t = await open({ width: 390 })
  for (const q of ['__proto__', 'hasOwnProperty', 'nope']) {
    await t.go('?page=' + q)
    await t.page.getByRole('heading', { level: 1, name: 'Farm overview' }).waitFor()
  }
  await t.go('?page=calendar')
  await t.page.getByRole('heading', { level: 1, name: 'Calendar' }).waitFor()
})

test('a new version offers a reload', async () => {
  const t = await open({ width: 390, serviceWorkers: 'allow' })
  await t.go()
  await t.page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((ok) =>
        navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }),
      )
  })
  assert.equal(await t.page.getByText('new version of Farmwise').count(), 0, 'not on first install')
  await t.page.reload()
  await t.page.getByRole('heading', { level: 1 }).waitFor()
  await t.page.evaluate(() =>
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange')),
  )
  await t.page.getByText('new version of Farmwise').waitFor()
  assert.ok((await t.overflow()) <= 0)
  await t.button('Reload').click()
  await t.page.getByText('new version of Farmwise').waitFor({ state: 'detached' })
})

// More scenarios (wave 2) -----------------------------------------------------------------
if (process.env.E2E_NEW !== '0') {
  const { default: register } = await import('./more.mjs')
  register({
    test,
    open,
    assert,
    readFile,
    TODAY,
    add,
    forecastFixture,
    createFarm,
    addField,
    logActivity,
    addTask,
    statValue,
    showTasks,
    openFilters,
    base: () => base,
  })
}

// Runner ----------------------------------------------------------------------------------
const only = (process.env.E2E_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean)
const selected = tests.filter((x) => !only.length || only.some((o) => x.name.includes(o)))
if (process.env.E2E_LIST) {
  for (const x of selected) console.log(x.name)
  process.exit(0)
}
if (!selected.length) throw Error('No scenario matches E2E_ONLY=' + process.env.E2E_ONLY)
const { chromium } = await loadPlaywright()
const server = await startServer()
base = server.base
let failed = 0
const started = Date.now()
async function runScenario({ name, fn }) {
  const t0 = Date.now()
  const opened = []
  try {
    await scenario.run(opened, fn)
    const errors = opened.flatMap((t) => t.errors)
    if (errors.length) throw Error('Console/page errors:\n  ' + errors.join('\n  '))
    console.log('  ok   ' + name + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)')
  } catch (e) {
    failed++
    const errors = opened.flatMap((t) => t.errors)
    console.log('  FAIL ' + name + '\n' + String(e?.stack || e).replace(/^/gm, '       '))
    if (errors.length && !String(e).startsWith('Error: Console/page errors'))
      console.log('       also: ' + errors.join('\n       also: '))
  } finally {
    for (const t of opened) await t.context.close().catch(() => {})
  }
}
try {
  browser = await chromium.launch({
    channel: process.env.E2E_CHANNEL ?? 'chrome',
    headless: !process.env.E2E_HEADED,
    timeout: 180000,
  })
  console.log('Farmwise e2e against ' + base + ' (' + selected.length + ' scenarios)')
  // Scenarios have isolated storage, so a few can share the browser side by side.
  const queue = [...selected]
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await runScenario(next)
  }
  const workers = Math.max(1, Number(process.env.E2E_WORKERS) || 2)
  await Promise.all(Array.from({ length: workers }, worker))
} finally {
  await browser?.close().catch(() => {})
  await server.stop()
}
console.log(
  (failed ? failed + ' failed, ' : '') +
    (selected.length - failed) +
    ' passed in ' +
    ((Date.now() - started) / 1000).toFixed(0) +
    's',
)
process.exitCode = failed ? 1 : 0
