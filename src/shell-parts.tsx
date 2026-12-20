/** Presentational pieces of the app shell. State lives in main.tsx; these only take props. */
import { useEffect, useState, type ReactNode } from 'react'
import ArrowRight from 'lucide-react/icons/arrow-right'
import Calc from 'lucide-react/icons/calculator'
import Check from 'lucide-react/icons/check'
import ChevronRight from 'lucide-react/icons/chevron-right'
import CircleCheck from 'lucide-react/icons/circle-check'
import Download from 'lucide-react/icons/download'
import HardDrive from 'lucide-react/icons/hard-drive'
import Monitor from 'lucide-react/icons/monitor'
import Moon from 'lucide-react/icons/moon'
import NotebookPen from 'lucide-react/icons/notebook-pen'
import PenLine from 'lucide-react/icons/pen-line'
import Plus from 'lucide-react/icons/plus'
import RotateCcw from 'lucide-react/icons/rotate-ccw'
import Settings2 from 'lucide-react/icons/settings-2'
import Share2 from 'lucide-react/icons/share-2'
import Sprout from 'lucide-react/icons/sprout'
import Sun from 'lucide-react/icons/sun'
import Trash2 from 'lucide-react/icons/trash-2'
import Upload from 'lucide-react/icons/upload'
import Wheat from 'lucide-react/icons/wheat'
import X from 'lucide-react/icons/x'
import {
  fmt,
  full,
  growth,
  money,
  nextHarvests,
  num,
  todayNG,
  totals,
  type Farm,
  type Field,
  type Totals,
} from './model'
import type { Prefs } from './storage'
import { signedMoney as signed } from './views'

export const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')

/** "In 5 days", "Tomorrow", "Today", "3 days past". */
export function countdown(days: number) {
  return days > 1
    ? 'In ' + days + ' days'
    : days === 1
      ? 'Tomorrow'
      : days === 0
        ? 'Today'
        : plural(-days, 'day') + ' past'
}

/** Season numbers for the overview: money and harvest of open fields, area and next harvest. */
export function Glance({ farm, today }: { farm: Farm; today: string }) {
  const open = farm.fields.filter((f) => !f.closed)
  const ids = new Set(open.map((f) => f.id))
  const season = open.length ? farm.entries.filter((e) => ids.has(e.field)) : farm.entries
  const t = totals(season)
  const next = nextHarvests(farm, today)[0]
  const ha = open.reduce((s, f) => s + f.area, 0)
  return (
    <section className="glance" aria-label="Farm at a glance">
      <div>
        <span>{open.length ? 'Season balance' : 'Cash balance'}</span>
        <b className={t.balance < 0 ? 'negative' : ''}>{signed(t.balance)}</b>
        <small>
          {money(t.sales)} sales · {money(t.expense)} costs
        </small>
      </div>
      <div>
        <span>Harvested</span>
        <b>{num(t.kg)} kg</b>
        <small>{open.length ? 'Open fields this season' : 'All records'}</small>
      </div>
      <div>
        <span>Growing</span>
        <b>{num(ha)} ha</b>
        <small>{plural(open.length, 'open field')}</small>
      </div>
      <div>
        <span>Next harvest</span>
        <b>{next ? countdown(next.days) : '—'}</b>
        <small>{next ? next.field.name + ' · ' + full(next.date) : 'No crop in the ground'}</small>
      </div>
    </section>
  )
}

/** A short note on the sample farm. Kept to one or two lines so the weather stays in view. */
export function DemoBanner({ setup, hide }: { setup: () => void; hide: () => void }) {
  return (
    <div className="tip notice demoBanner" role="note">
      <Sprout size={18} aria-hidden="true" />
      <p>
        <b>Sample farm.</b>
        <span className="more"> Its fields, records and weather are examples.</span>{' '}
        <button className="link" onClick={setup}>
          Set up my farm
        </button>
      </p>
      <button className="icon" aria-label="Hide the sample farm note" onClick={hide}>
        <X size={18} />
      </button>
    </div>
  )
}

/** Open fields by harvest date, soonest first, for the overview. */
export function HarvestOutlook({
  farm,
  today,
  open,
}: {
  farm: Farm
  today: string
  open: (f: Field) => void
}) {
  const list = nextHarvests(farm, today)
  if (!list.length) return null
  return (
    <section className="card upcoming outlook" aria-labelledby="outlookHead">
      <div className="between">
        <h2 id="outlookHead">
          Harvest outlook <span className="badge">{list.length}</span>
        </h2>
      </div>
      <ul>
        {list.slice(0, 4).map(({ field: f, date, days }) => {
          const g = growth(f, today)
          return (
            <li key={f.id}>
              <button onClick={() => open(f)}>
                <span className="when">
                  <b>{days > 0 ? plural(days, 'day') : days === 0 ? 'Today' : 'Due'}</b>
                  {fmt(date)}
                </span>
                <span className="what">
                  <strong>{f.name}</strong>
                  <small>
                    {f.crop} · {g.stage}
                  </small>
                  <span className="track" aria-hidden="true">
                    <span style={{ width: g.pct + '%' }} />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function BackupReminder({ last, backup }: { last?: string; backup: () => void }) {
  return (
    <div className="warning notice backupReminder" role="note">
      <HardDrive size={20} aria-hidden="true" />
      <p>
        <b>Back up your records.</b> They are kept only in this browser.{' '}
        {last ? 'Last backup: ' + full(last) + '.' : 'This farm has not been backed up yet.'}
      </p>
      <button className="secondary" onClick={backup}>
        <Download size={16} aria-hidden="true" />
        Back up now
      </button>
    </div>
  )
}

/** First steps for a new farm. Shown until it has a field and a record. */
export function Checklist({
  farm,
  backedUp,
  sample,
  addField,
  logRecord,
  backup,
  removeSample,
}: {
  farm: Farm
  backedUp: boolean
  /** Name of a sample farm still in the farm list, if any. */
  sample?: string
  addField: () => void
  logRecord: () => void
  backup: () => void
  removeSample: () => void
}) {
  const steps: { done: boolean; title: string; text: string; action?: ReactNode }[] = [
    {
      done: farm.fields.length > 0,
      title: 'Add your first field',
      text: 'One field record covers one crop cycle. Farmwise plans its main tasks for you.',
      action: (
        <button className="primary" onClick={addField}>
          <Plus size={18} aria-hidden="true" />
          Add field
        </button>
      ),
    },
    {
      done: farm.entries.length > 0,
      title: 'Log your first record',
      text: 'Costs, sales, harvests and observations build your field balance and yield.',
      action: farm.fields.length ? (
        <button className="secondary" onClick={logRecord}>
          <NotebookPen size={16} aria-hidden="true" />
          Log a record
        </button>
      ) : undefined,
    },
    {
      done: backedUp,
      title: 'Back up your records',
      text: 'Records stay in this browser only. Save a backup file somewhere private.',
      action: (
        <button className="secondary" onClick={backup}>
          <Download size={16} aria-hidden="true" />
          Back up now
        </button>
      ),
    },
  ]
  const left = steps.filter((s) => !s.done).length
  return (
    <section className="card checklist" aria-labelledby="startHead">
      <h2 id="startHead">
        Get started <span className="badge">{3 - left}/3</span>
      </h2>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title} className={s.done ? 'done' : ''}>
            <span className="step" aria-hidden="true">
              {s.done ? <Check size={16} /> : i + 1}
            </span>
            <div>
              <strong>
                {s.title}
                {s.done && <span className="fw-sr"> (done)</span>}
              </strong>
              {!s.done && <small>{s.text}</small>}
              {!s.done && s.action}
            </div>
          </li>
        ))}
      </ol>
      {sample && (
        <p className="sampleNote">
          The sample farm “{sample}” is still in your farm menu.{' '}
          <button className="link" onClick={removeSample}>
            Remove sample farm
          </button>
        </p>
      )}
    </section>
  )
}

type MenuProps = {
  farms: Farm[]
  farm: Farm
  theme: Prefs['theme']
  setTheme: (t: Prefs['theme']) => void
  lastBackup?: string
  canShare: boolean
  copies: { key: string; time: number }[]
  switchFarm: (f: Farm) => void
  askDelete: (f: Farm) => void
  create: () => void
  settings: () => void
  exportFarm: () => void
  shareFarm: () => void
  importFile: (file: File) => void
  downloadCopy: (key: string) => void
  deleteCopy: (key: string) => void
}

function useStorageUse() {
  const [used, setUsed] = useState<string>()
  useEffect(() => {
    let live = true
    navigator.storage
      ?.estimate?.()
      .then((e) => {
        if (!live || e.usage === undefined) return
        const kb = e.usage / 1024
        setUsed(kb < 1024 ? Math.max(1, Math.round(kb)) + ' KB' : num(Math.round(kb / 102.4) / 10) + ' MB')
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return used
}

export function FarmMenu(p: MenuProps) {
  const used = useStorageUse()
  return (
    <div className="stack farmMenu">
      <h3 className="menuHead">Farms</h3>
      <div>
        {p.farms.map((f) => (
          <div key={f.id} className="farmItem">
            <button
              className="farmRow"
              aria-current={f.id === p.farm.id ? 'true' : undefined}
              onClick={() => p.switchFarm(f)}
            >
              <span>
                {f.name}
                <small>
                  {f.location.label} · {plural(f.fields.length, 'field')}
                  {f.demo ? ' · Sample data' : ''}
                </small>
              </span>
              {f.id === p.farm.id ? <Check /> : <ChevronRight />}
            </button>
            <button
              className="icon danger"
              aria-label={'Delete ' + f.name}
              onClick={() => p.askDelete(f)}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </div>
      <button className="primary" onClick={p.create}>
        <Plus size={18} />
        Create farm
      </button>

      <h3 className="menuHead">This farm</h3>
      <button className="secondary" onClick={p.settings}>
        <Settings2 size={17} />
        Rename or change location
      </button>
      <div className={p.canShare ? 'two' : 'stack'}>
        <button className="secondary" onClick={p.exportFarm}>
          <Download size={16} />
          Export backup
        </button>
        {p.canShare && (
          <button className="secondary" onClick={p.shareFarm}>
            <Share2 size={16} />
            Share backup
          </button>
        )}
      </div>
      <small className="lastBackup">
        {p.lastBackup
          ? 'Last backup of ' + p.farm.name + ': ' + full(p.lastBackup)
          : p.farm.demo
            ? 'Sample farms do not need a backup.'
            : 'Not backed up yet. Backups include coordinates, notes and money records: keep them private.'}
      </small>

      <h3 className="menuHead">App</h3>
      <div className="setting">
        <strong id="themeLabel">Appearance</strong>
        <div className="segmented" role="group" aria-labelledby="themeLabel">
          {(
            [
              ['system', 'System', Monitor],
              ['light', 'Light', Sun],
              ['dark', 'Dark', Moon],
            ] as const
          ).map(([value, label, Icon]) => (
            <button key={value} aria-pressed={p.theme === value} onClick={() => p.setTheme(value)}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <label className="secondary">
        <Upload size={16} />
        Import copy
        <input
          className="file"
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) p.importFile(file)
            e.target.value = ''
          }}
        />
      </label>
      <p className="menuNote">
        Records are stored in this browser only{used ? ' (' + used + ' used)' : ''}. Export
        regularly to protect against device loss or cleared data. Import adds a separate copy.
      </p>
      {p.copies.length > 0 && <h3 className="menuHead">Unreadable data</h3>}
      {p.copies.map((c) => (
        <div key={c.key} className="farmItem">
          <button className="farmRow" onClick={() => p.downloadCopy(c.key)}>
            <span>
              Unreadable data
              <small>
                Set aside {c.time ? full(todayNG(new Date(c.time))) : 'earlier'} · Tap to download
              </small>
            </span>
            <Download size={18} />
          </button>
          <button
            className="icon danger"
            aria-label="Delete unreadable data"
            onClick={() => p.deleteCopy(c.key)}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
    </div>
  )
}

type FieldActions = {
  logActivity: () => void
  logHarvest: () => void
  addTask: () => void
  calculators: () => void
  edit: () => void
  viewRecords: () => void
  harvested: () => void
  reopen: () => void
  nextSeason: () => void
  remove: () => void
}

/** Top of the field panel: status line, main actions and the field's money summary. */
export function FieldHead({
  field,
  today,
  summary,
  actions: a,
}: {
  field: Field
  today: string
  summary: Totals & { yieldPerHa: number }
  actions: FieldActions
}) {
  const g = growth(field, today)
  const left = Math.round((Date.parse(g.target) - Date.parse(today)) / 86400000)
  return (
    <>
      <div className="fieldMeta">
        <span className={'stage ' + (g.pct >= 85 || field.closed ? 'gold' : '')}>
          <span />
          {g.stage}
        </span>
        <span>
          {field.crop}
          {field.variety ? ' (' + field.variety + ')' : ''} · {num(field.area)} ha
        </span>
        <span>
          {field.closed
            ? 'Season complete'
            : g.age < 0
              ? 'Starts ' + full(field.start)
              : 'Day ' + g.age + ' of ' + field.days}
        </span>
        {!field.closed && (
          <span>
            Est. harvest {full(g.target)} ({countdown(left).toLowerCase()})
          </span>
        )}
      </div>
      {field.closed ? (
        <div className="two fieldActions">
          <button className="primary" onClick={a.nextSeason}>
            <Sprout size={17} />
            Start next season
          </button>
          <button className="secondary" onClick={a.reopen}>
            <RotateCcw size={16} />
            Reopen field
          </button>
        </div>
      ) : (
        <div className="fieldActions grid">
          <button className="primary" onClick={a.logActivity}>
            <NotebookPen size={17} />
            Log activity
          </button>
          <button className="secondary" onClick={a.logHarvest}>
            <Wheat size={17} />
            Log harvest
          </button>
          <button className="secondary" onClick={a.addTask}>
            <Plus size={17} />
            Add task
          </button>
          <button className="secondary" onClick={a.calculators}>
            <Calc size={17} />
            Farm calculators
          </button>
          <button className="secondary" onClick={a.edit}>
            <PenLine size={16} />
            Edit field
          </button>
        </div>
      )}
      <section className="season" aria-labelledby="seasonHead">
        <div className="between">
          <h3 id="seasonHead">Field records</h3>
          <button className="link" onClick={a.viewRecords}>
            View records <ArrowRight size={16} />
          </button>
        </div>
        <dl className="summary">
          <div>
            <dt>Costs</dt>
            <dd>{money(summary.expense)}</dd>
          </div>
          <div>
            <dt>Sales</dt>
            <dd>{money(summary.sales)}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd className={summary.balance < 0 ? 'negative' : ''}>{signed(summary.balance)}</dd>
          </div>
          <div>
            <dt>Harvested</dt>
            <dd>{num(summary.kg)} kg</dd>
          </div>
          <div>
            <dt>Yield</dt>
            <dd>{summary.kg ? num(summary.yieldPerHa) + ' kg/ha' : '—'}</dd>
          </div>
        </dl>
        {!summary.count && (
          <small>No records yet. Log costs, sales and harvests to see this field’s balance.</small>
        )}
      </section>
    </>
  )
}

/** Bottom of the field panel: season and destructive actions. */
export function FieldFoot({ field, actions: a }: { field: Field; actions: FieldActions }) {
  return (
    <div className="stack spaced fieldFoot">
      {!field.closed && (
        <button className="secondary" onClick={a.harvested}>
          <CircleCheck size={16} />
          Mark season harvested
        </button>
      )}
      <button className="danger" onClick={a.remove}>
        <Trash2 size={16} />
        Delete field
      </button>
    </div>
  )
}
