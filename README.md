# Farmwise Nigeria

Farmwise is a mobile-first, installable React and TypeScript application. One person can manage multiple farms on a phone or computer. There is no account, shared database or cross-device sync. It opens on an editable demonstration farm with example weather.

## Run locally

Use Node.js 22.16 or newer and npm.

```sh
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:5173). The development command builds once, then serves the files. Run `npm run build` after editing, and reload after the service worker updates. The `PORT` environment variable changes the local port, and `DIST_DIR` builds into another folder.

Checks (each npm script is a plain `node` command; on a busy computer run them directly, because npm itself can take half a minute to start):

| Check | npm | Direct |
| --- | --- | --- |
| Unit tests | `npm test` | `node --experimental-strip-types --test tests/*.test.mjs` |
| Type check | `npm run typecheck` | `node node_modules/typescript/bin/tsc --noEmit` |
| Build | `npm run build` | `node build.mjs` |
| Browser tests | `npm run test:e2e` | `node tests/e2e/run.mjs` |

The browser tests build the app into a temporary folder (so they never touch `dist/` or another run), serve it on a free local port and run the scenarios in tests/e2e with the installed Google Chrome. The weather API is replaced by a fixed forecast, so no network is needed. Options: `E2E_ONLY=records,undo` runs scenarios whose names contain either word, `E2E_SKIP_BUILD=1` serves an existing build (`E2E_DIST`, default `dist/`), `E2E_KEEP=1` keeps the temporary build, `E2E_HEADED=1` shows the browser, `E2E_WORKERS=1` runs one scenario at a time (two by default), `E2E_TIMEOUT` and `E2E_BUILD_TIMEOUT` raise the time limits, `E2E_LIST=1` lists the scenarios and `E2E_CHANNEL=` uses a Playwright-downloaded Chromium.

To publish, run `npm run build` and serve the contents of `dist/` at the root of a dedicated HTTPS origin. Serve sw.js with revalidation enabled. GPS, offline caching and installation require a secure origin, including localhost for development. Visit online once and let the service worker finish before going offline. Opening index.html directly from disk is unsupported.

## Start a farm

1. Select **Set up my farm** on the sample farm, or open the farm menu in the top bar and select **Create farm**. Select a Nigerian town, enter coordinates or use GPS while on the farm. Town locations approximate city centres. The coordinate limits are a bounding rectangle for Nigeria. A new farm shows a **Get started** checklist until it has a field and a record.
2. Select **Add field**. Ten crops are available: maize, cassava, rice, tomato, yam, sorghum, millet, cowpea, groundnut and soybean. One field record covers one crop cycle. For rice and tomato, include nursery time in the days counted from sowing. Enter the variety’s own maturity period. A future date creates a plan. Variety, soil and water source are under **More details**. Check the generated tasks in **Calendar**. Changing an existing schedule rebuilds outstanding automatic reminders but keeps the ones you moved or edited, never adds reminders dated in the past and never brings back ones you deleted. (So fields from earlier versions do not gain the new "Scout for pests and disease" reminder when edited; add it with **Add task** if wanted.) Completed tasks stay in the history.
3. Open a field for its next steps (**Log activity**, **Log harvest**, **Add task**, **Farm calculators**, **Edit field**), records, tasks, planting and harvest checks, local weather and a link to its crop guide. The calculators cover fertilizer, plant population, area, profit and spray mixing. Enter a product weight per hectare approved for one application. Confirm that grade, crop stage and conditions are appropriate before applying. Bags are rounded up for purchasing only.
4. Tasks can repeat (every week, two weeks or month; each copy is a separate task). Tick a task to mark it done; the toast offers **Undo**. **Move** shifts a task by a day or a week, or to a picked date.
5. Enter expenses (with an optional type of cost), sales (with optional quantity and price per kg), observations and harvests under **Records**. **Save and log another** keeps the field, activity and date. Record multiple pickings separately. Records shows monthly money in and out, where the money went and a by-field table; it can be filtered, exported as CSV and printed. After the final harvest, mark the season harvested from the field page and select **Start next season** for the next cycle. Cash balance is recorded sales minus recorded expenses. Harvest weight is the sum of recorded pickings.
6. **Guides** is a searchable offline library: crop guides, seasons and a planting calendar by region, pests and disease, spray safety, storage, records and profit, FAQ and glossary.
7. Use **Back up now** (shown when a farm with records has not been backed up for two weeks) or the farm menu to export a JSON backup, and save it somewhere private. **Share backup** appears where the device can share files. Import creates a separate copy. It accepts a single farm or a list of farms; farms from a list that are still in this browser are skipped. Backups include field coordinates, notes and financial data. Anyone using this browser profile can access all local farms. Avoid public devices, concurrent editing in several tabs and private browsing. Clearing site data can erase records.

The address bar keeps the current page (`?page=records`, `&field=…`), so reload stays put, and the phone's Back button closes the top dialog and then returns to the overview.

See [docs/CHANGES.md](docs/CHANGES.md) for the two December 2026 improvement passes.

## Decisions and limitations

* Dates use West Africa Time. Stage labels are based on approximate fractions of the entered crop duration. The last reminder is a maturity inspection. The estimate is not a prediction of actual yield or ripeness.
* Rainfed planning uses a coarse reminder to begin monitoring settled rains in March below 7.6°N, May from 7.6°N to below 10°N and June further north. This simplified heuristic is not a district forecast. Irrigated plots prompt a water supply check. Confirm current local onset, cessation, dry spells and second seasons with [NiMet](https://nimet.gov.ng/) and an extension officer.
* Task dates, example durations and stage boundaries are editable planning assumptions. Verify with local agronomists and cultivar information before field deployment. The code and crop guide links are in src/model.ts; guide text is in src/content.ts. Sources include [IITA on maize](https://biblio.iita.org/documents/U20BkKamaraMaizeNothomNodev.pdf-0fe7595936d0dfc6f3535474610e8cbe.pdf), [IITA on cassava](https://www.iita.org/wp-content/uploads/2016/06/Growing_cassava_in_Nigeria.pdf), [NAERLS on tomatoes](https://nfhl.naerls.gov.ng/index.php?action=faq&artlang=en&cat=138&id=90), the [Sustainable Rice Platform](https://sustainablerice.org/wp-content/uploads/2022/12/NO-202308-ST-EN-SRP-Standard-for-Rice-Cultivation-V2.2.pdf) and ICRISAT, IITA and CGIAR guides for the other crops. On 18 December 2026 the maize link returned "403 Forbidden" and the cassava link "404 Not found"; replace them when current addresses are confirmed.
* [Open-Meteo](https://open-meteo.com/) provides weather. The app sends coordinates to the provider, with no farm records attached. It saves same-day forecasts on this device. A rain chance of 60% or 10 mm in either of the first two days triggers a caution. This is a planning threshold. Check actual soil moisture and field conditions.
* The default free weather endpoint is for non-commercial usage within [Open-Meteo limits](https://open-meteo.com/en/pricing). Before business use, arrange a suitable provider plan or host the service. Set `WEATHER_ENDPOINT` during build to a compatible forecast URL without query parameters, e.g. a same-origin /api/forecast proxy. Keep credentials on the server. The value is compiled into the browser bundle. Keep appropriate provider attribution.
* English UI, metric units and Nigerian naira. Alerts are in-app only. There is no background SMS delivery. For multi-user deployment, add authentication, access controls and a backed-up server data store before relying on shared access.
