# Farmwise improvement pass, December 2026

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

![Overview](screenshots/overview-light.png)
![Records](screenshots/records-light.png)
![Calendar in dark mode](screenshots/calendar-dark.png)
![Phone overview in dark mode](screenshots/overview-mobile-dark.png)
![Undo over an open dialog](screenshots/dialog-undo-390.png)
