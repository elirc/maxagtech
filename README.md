# Farmwise Nigeria

Farmwise is a mobile-first, installable React and TypeScript application. One person can manage multiple farms on a phone or computer. There is no account, shared database or cross-device sync. It opens on an editable demonstration farm with example weather.

## Run locally

Use Node.js 22.16 or newer and npm.

```sh
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:5173). The development command builds once, then serves the files. Run `npm run build` after editing, and reload after the service worker updates. The `PORT` environment variable changes the local port. Use `npm test` and `npm run typecheck` to check changes. `npm run test:e2e` builds the app, serves it on a free local port and runs the browser tests in tests/e2e with the installed Google Chrome. The weather API is replaced by a fixed forecast, so no network is needed. Set `E2E_ONLY=<text>` to run matching scenarios, `E2E_HEADED=1` to watch, `E2E_WORKERS=1` on a slow computer (two scenarios run at once by default), or `E2E_CHANNEL=` to use a Playwright-downloaded Chromium.

To publish, run `npm run build` and serve the contents of `dist/` at the root of a dedicated HTTPS origin. Serve sw.js with revalidation enabled. GPS, offline caching and installation require a secure origin, including localhost for development. Visit online once and let the service worker finish before going offline. Opening index.html directly from disk is unsupported.

## Start a farm

1. Open **Demo Farm** in the top bar and select **Create farm**. Select a Nigerian town, enter coordinates or use GPS while on the farm. Town locations approximate city centres. The coordinate limits are a bounding rectangle for Nigeria.
2. Select **Add field**. One field record covers one crop cycle. For rice and tomato, include nursery time in the days counted from sowing. Enter the variety’s own maturity period. A future date creates a plan. Check the generated tasks in **Calendar**. Changing an existing schedule can replace outstanding automatic tasks. Completed tasks stay in the history.
3. Open a field to see planting and harvest checks, local weather and the fertilizer calculator. Enter a product weight per hectare approved for one application. Confirm that grade, crop stage and conditions are appropriate before applying. Bags are rounded up for purchasing only.
4. Enter expenses, sales, observations and harvests under **Records**. Record multiple pickings separately. After the final harvest, mark the season harvested from the field page. Add a fresh field record for the next cycle. Cash balance is recorded sales minus recorded expenses. Harvest weight is the sum of recorded pickings.
5. Use the farm menu to export a JSON backup and save it somewhere private. Import creates a separate copy. Backups include field coordinates, notes and financial data. Anyone using this browser profile can access all local farms. Avoid public devices, concurrent editing in several tabs and private browsing. Clearing site data can erase records.

See [docs/CHANGES.md](docs/CHANGES.md) for the December 2026 improvements.

## Decisions and limitations

* Dates use West Africa Time. Stage labels are based on approximate fractions of the entered crop duration. The last reminder is a maturity inspection. The estimate is not a prediction of actual yield or ripeness.
* Rainfed planning uses a coarse reminder to begin monitoring settled rains in March below 7.6°N, May from 7.6°N to below 10°N and June further north. This simplified heuristic is not a district forecast. Irrigated plots prompt a water supply check. Confirm current local onset, cessation, dry spells and second seasons with [NiMet](https://nimet.gov.ng/) and an extension officer.
* Task dates, example durations and stage boundaries are editable planning assumptions. Verify with local agronomists and cultivar information before field deployment. The code and crop guide links are in src/model.ts. Sources include [IITA on maize](https://biblio.iita.org/documents/U20BkKamaraMaizeNothomNodev.pdf-0fe7595936d0dfc6f3535474610e8cbe.pdf), [IITA on cassava](https://www.iita.org/wp-content/uploads/2016/06/Growing_cassava_in_Nigeria.pdf), [NAERLS on tomatoes](https://nfhl.naerls.gov.ng/index.php?action=faq&artlang=en&cat=138&id=90) and the [Sustainable Rice Platform](https://sustainablerice.org/wp-content/uploads/2022/12/NO-202308-ST-EN-SRP-Standard-for-Rice-Cultivation-V2.2.pdf).
* [Open-Meteo](https://open-meteo.com/) provides weather. The app sends coordinates to the provider, with no farm records attached. It saves same-day forecasts on this device. A rain chance of 60% or 10 mm in either of the first two days triggers a caution. This is a planning threshold. Check actual soil moisture and field conditions.
* The default free weather endpoint is for non-commercial usage within [Open-Meteo limits](https://open-meteo.com/en/pricing). Before business use, arrange a suitable provider plan or host the service. Set `WEATHER_ENDPOINT` during build to a compatible forecast URL without query parameters, e.g. a same-origin /api/forecast proxy. Keep credentials on the server. The value is compiled into the browser bundle. Keep appropriate provider attribution.
* English UI, metric units and Nigerian naira. Alerts are in-app only. There is no background SMS delivery. For multi-user deployment, add authentication, access controls and a backed-up server data store before relying on shared access.
