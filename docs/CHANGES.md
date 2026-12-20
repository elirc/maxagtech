# Farmwise changes

# Second pass, December 2026

This compares the app after the first pass (commit `c5ec179`) with the app after the second. Farms saved by earlier versions and their JSON backups still load: the saved format only gained optional values (an expense type, backup dates in the preferences) and six more crop names.

| Check | Before | After |
| --- | --- | --- |
| Unit tests | 43 | 106, all passing (about 3 s) |
| Browser tests | 20 | 52, all passing (about 2 minutes with 3 at a time, plus a 5–10 s build) |
| Type check, build | clean | clean |
| Build time on the test computer | 65–157 s | 3–10 s |

Build times depend heavily on how busy the computer is. Most of the gain comes from importing each icon from its own file: the bundler now reads 191 files instead of 2,332.

## New features and content

- **Six more crops**: yam, sorghum, millet, cowpea, groundnut and soybean, each with a typical maturity range, stages, planting, feeding, scouting, harvest and storage notes, and a source. Crops without their own photo use the landscape picture. Generated plans add a "Scout for pests and disease" reminder.
- **Guides library**: searchable and grouped (getting started, crops, seasons, pests and disease, spray safety, storage, records and profit, FAQ and glossary), with a planting calendar by region (north, Middle Belt, south). A field opens its own crop guide.
- **Overview**: a one-line weather headline; season balance, harvest, area and next harvest at a glance; a **Harvest outlook** beside "Upcoming this week"; a one-line note on the sample farm (**Set up my farm**, can be hidden); a **Get started** checklist on a new farm; a **Back up now** reminder when a farm with records has not been backed up for two weeks. On a phone the weather card is on the first screen.
- **Field panel**: actions first (Log activity, Log harvest, Add task, Farm calculators, Edit field), then records, tasks and crop advice. Harvested fields offer **Start next season**. Panels opened from the field panel return to it.
- **Farm calculators**: fertilizer (with common bag grades and "start from a nutrient amount"), plant population and seed, area conversion, profit and break-even from the field's records, and spray mixing.
- **Tasks**: repeat every week, two weeks or month (separate tasks); date shortcuts; **Move** to a picked date; ticking a task can be undone; **Mark done** and **Reopen task** in the task form. The calendar has Open, Next 7 days, Overdue, Done and day filters; on phones it shows one week at a time (**Show month** for the full grid).
- **Records**: expense types, quantity and price per kg for sales, **Save and log another**, monthly money in and out, where the money went, cost per kg and per hectare, a Type column in the CSV, **Print** (with the farm name, filters and date, and every filtered row, not only the first 60 shown on screen), and on phones the filters behind a **Filters** button.
- **Weather**: 10 days are fetched and a week summary, day labels (rain likely, windy, storms, calmer and drier) and **Try again** were added.
- **Navigation**: the address keeps the page and field, so reload stays in place; the phone's Back button closes the top dialog, then returns to the overview. A skip link was added.
- **Forms**: the app's own messages replace the browser's validation bubbles; number boxes keep what was typed (so "0.05" no longer turns into "5"); a dialog no longer closes when a text selection is dragged out of it, or when the backdrop is tapped with unsaved input; on touch screens the dialog title takes focus instead of opening the keyboard; field form details fold under **More details**.
- **Backups**: **Share backup** where the device supports sharing files; import accepts a list of farms (farms already in this browser are skipped and the message says so); imported farms are never treated as the sample farm; unreadable data is downloaded as a .json file that can be imported again.
- **Guides** on wide screens have a sticky list of sections on the left.

## Fixed in the review round

- Editing a field no longer creates reminders dated in the past (an overdue reminder that already existed is kept), and no longer brings back reminders you deleted.
- **Undo** after **Start next season** removes the new field and its reminders, and in general Undo now removes what the action added.
- Two-column form rows line up when a label wraps (for example in the Profit calculator).
- Backup dates recorded in another tab are kept.
- Yield is shown with one decimal (kg/ha) and prices per kg with two.

**Fields from earlier versions** keep their existing reminders. Because deleted reminders are not brought back, editing such a field does not add the new "Scout for pests and disease" reminder either; add it with **Add task** if you want it.

## Fixed during testing

- Records widened the page by 86 px on 320 px phones (a hidden summary table ignored its 1 px width). (src/views.tsx)
- The Records **Filters** button also showed on wide screens, next to the filters it opens. (src/views.css)
- The "Storms" forecast label took the padding of an unrelated warning box, which stretched its row. (src/forms.css)
- Field cards in a row of uneven height pushed their photos down. (src/style.css)
- On phones, the today card stretched to the weather card's height, leaving empty space around a single task; the overview totals cut off "₦60,000 sales · ₦177,000 costs"; at 320 px the wind speed broke over two lines. (src/style.css)
- Dialog labels on phones were 13 px while labels elsewhere were 14 px. (src/forms.css)
- Printed Records showed the page title "Records" above their own print heading. (src/style.css)

## How it was checked

Four agents changed the model, views, forms and app shell in separate files; a fifth extended the tests and inspected the result. The browser tests were run on the finished tree with the weather service replaced by fixed answers (normal, HTTP 500, malformed, network down). Screens were inspected by eye at 390 × 844 and 1440 × 900 in light and dark, with automated overflow checks at 320 and 360 px, a print preview of Records, an offline reload through the service worker, and Back, forward and reload.

The crop source links were opened on 18 December 2026. The sorghum, millet, cowpea, groundnut, soybean, yam, rice and tomato links opened. The maize link (biblio.iita.org) returned "403 Forbidden" and the cassava PDF on iita.org returned "404 Not found"; both date from before this pass and still need current addresses.

**Not tested:** Safari, Firefox, real phones and tablets, a real Open-Meteo response, actual file sharing (the share sheet), GPS, printing to paper (only the print view of the page was checked), screen readers or an automated accessibility scan, installation as an app and its shortcuts, and every one of the 27 guide articles (search, two crop guides and the planting calendar were opened). Crop and guide content was written as planning guidance and has not been reviewed by an agronomist.

## Known limits

- The app script is 873 KB (227 KB compressed), mostly the validation library (zod). Moving to its smaller "mini" build was deferred.
- On the wide overview, "Upcoming this week" and "Harvest outlook" can differ in height.
- Printed record rows still show the small arrow used on screen.
- `Farmwise-source.zip` and `Farmwise-web.zip` still contain an old version.

## Screenshots

![Overview](screenshots/overview-light.png)
![Records](screenshots/records-light.png)
![Calendar in dark mode](screenshots/calendar-dark.png)
![Phone overview in dark mode](screenshots/overview-mobile-dark.png)
![Field panel on a phone](screenshots/field-panel-mobile.png)
![Farm calculators](screenshots/calculators-mobile.png)
![Forecast in dark mode](screenshots/forecast-mobile-dark.png)
![Guides library](screenshots/guides-mobile.png)
![Guides on a wide screen](screenshots/guides-desktop.png)
![Phone calendar week strip](screenshots/calendar-week-mobile.png)
![Get started checklist](screenshots/checklist-mobile.png)
![Undo over an open dialog](screenshots/dialog-undo-390.png)

# First pass, December 2026

This compares the app before the pass (commit `3fd6973`) with the app after it. Existing farms and JSON backups load as before: the saved farm format has not changed.

| Check | Before | After |
| --- | --- | --- |
| Unit tests (`npm test`) | 6 | 43, all passing |
| Browser tests (`npm run test:e2e`) | none in the project | 20, all passing |
| Type check, build | clean | clean |

## New features

- **Needs attention.** Overdue tasks now appear on the overview, above today's tasks. The bell shows how many tasks are due or overdue.
- **Upcoming this week.** The overview lists tasks for the next seven days.
- **Reschedule.** Move a task by a day or a week from any task list. Overdue tasks move relative to today.
- **Undo.** Available for about six seconds after deleting a task, activity, field or farm, rescheduling a task, or closing or reopening a season.
- **Dark mode.** Choose System, Light or Dark in the farm menu.
- **Records.** Filter by text, category, field and date. Export the filtered list as CSV. Records are grouped by month, and a "By field" table compares costs, sales, balance, harvest and kg/ha.
- **Field summary.** Each field page shows its costs, sales, balance and yield, with a link to its records.
- **Calendar.** Separate marks for overdue, open and completed tasks, a "Next 7 days" list, date headings and arrow-key navigation.
- **Weather.** A cautious spraying hint based on wind and rain, a clear offline state, and the age of a saved forecast.
- **Any farm can be deleted**, not only the current one. Deleting the last one starts a new sample farm.
- **Calculator** tasks can be given any date.
- **Guides** has a quick start and a glossary.
- **New version notice.** The app offers a reload when an update has been installed.
- **App shortcuts** for Log activity, Add task and Calendar when installed.

## Bugs fixed

### Saved data

- One unreadable farm used to hide every farm and stop all later saving. Readable farms now load, and the original data is set aside where it can be downloaded from the farm menu.
- If there is no room to set that data aside, the app does not save anything until you have downloaded it.
- Changes made in another tab now appear in this one instead of being overwritten later.
- A field that failed validation closed the form and lost what was typed.
- Edits and deletes could act on an out-of-date copy of a record.

### Calculations and display

- Negative balances showed as `₦-500`. They now show as `-₦500`.
- Growth stages could change slightly early because the percentage was rounded first.
- Fertilizer totals could show rounding noise such as `0.30000000000000004`.
- One missing rain chance made the whole forecast unavailable.
- The app failed to create records when opened over plain http on a local network address.

### Layout and accessibility

- Long farm names made the page scroll sideways on phones. Long field names covered the crop and area.
- "Log activity" was hidden on phones.
- Forms now explain what is wrong beside the button. Focus returns to where you were when a dialog closes.
- Low-contrast text and skipped heading levels were corrected.

### Offline

- Reloading any page address now works offline. Updates bypass the browser's own cache, so a new version cannot install old files.

## How it was checked

Three agents made the changes in separate files. A fourth wrote the browser tests and inspected the screens. A fifth reviewed the code without editing it. It reported ten issues, seven of them confirmed; all ten were then addressed, with tests added for the main ones.

Screens were inspected by eye at 390 and 1440 px in both themes. At 320 and 768 px the checks were mostly automated. The weather service was replaced by a fixed forecast in the browser tests.

**Not tested:** Safari, Firefox and real phones. The reschedule menu was changed to avoid a likely Safari problem, but this has not been confirmed on a Safari device.

## Code changes

| File | Change |
| --- | --- |
| `src/storage.ts` | New. Loading, saving, recovery, tab sync, preferences, downloads |
| `src/model.ts` | Totals, overdue and upcoming lists, CSV, undo |
| `src/main.tsx`, `src/forms.tsx`, `src/style.css` | App shell, forms, theme colours |
| `src/views.tsx`, `src/views.css` | Tasks, calendar, records, guides |
| `src/weather.tsx` | Forecast checks, offline state, spraying hint |
| `worker.js` | Offline page loads, safer updates |
| `tests/` | Three new unit test files and `e2e/run.mjs` |

`playwright-core` was added for the browser tests. It is not part of the published app.

## Known limits and ideas

- `Farmwise-source.zip` and `Farmwise-web.zip` still contain the **old** version. Rebuild them before sharing.
- Editing a field's schedule with "Replace pending automatic reminders" ticked also resets reminders you had rescheduled.
- Long task titles are shortened in lists. Open the task to read the full title.
- Possible next steps: repeating tasks, a backup reminder, choosing any date when rescheduling, and comparing seasons on the same field.

## Screenshots

The images were refreshed in the second pass and show the current version.

![Overview](screenshots/overview-light.png)
![Records](screenshots/records-light.png)
![Calendar in dark mode](screenshots/calendar-dark.png)
![Phone overview in dark mode](screenshots/overview-mobile-dark.png)
![Undo over an open dialog](screenshots/dialog-undo-390.png)
