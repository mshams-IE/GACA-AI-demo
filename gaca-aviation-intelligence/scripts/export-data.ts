/**
 * Exports the synthetic GACA dataset to CSV (one file per lakehouse table) and validates it.
 *
 *   npm run data:export            -> data-export/*.csv + data-export/validation.json
 *   npm run data:export -- out/dir
 *
 * Every row is generated deterministically from fixed seeds: the same build always produces the same files.
 * Published figures (GACA results and national targets) are written to published.csv and tagged as such.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { AIRPORTS, DATA_VERSION, DESTINATIONS, MAINTENANCE, PROJECTS, PUBLISHED, RAIL_CORRIDORS, RAIL_STATIONS } from '../src/data/aviation/master'
import { OPS } from '../src/data/aviation/operations'
import { MONTHLY } from '../src/data/aviation/monthly'
import { CARGO_HUBS } from '../src/data/aviation/cargo'
import { EXPERIENCE, STAGES } from '../src/data/aviation/experience'
import { OPERATORS } from '../src/data/aviation/regulatory'
import { HAJJ_DATES, runScenario } from '../src/domain/models/hajjModel'

const out = resolve(process.argv[2] ?? 'data-export')
mkdirSync(out, { recursive: true })

type Row = Record<string, unknown>
const cell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const flat = (r: Row): Row =>
  Object.fromEntries(
    Object.entries(r).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) && 'en' in v && 'ar' in v ? [[`${k}_en`, (v as { en: string }).en], [`${k}_ar`, (v as { ar: string }).ar]] : [[k, v]],
    ),
  )
function csv(name: string, rows: Row[]) {
  const flatRows = rows.map(flat)
  const cols = [...new Set(flatRows.flatMap((r) => Object.keys(r)))]
  writeFileSync(join(out, `${name}.csv`), [cols.join(','), ...flatRows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n') + '\n')
  return flatRows.length
}

const baseline = runScenario('none')
const counts: Record<string, number> = {
  airports: csv('airports', AIRPORTS as unknown as Row[]),
  ops_daily: csv('ops_daily', OPS as unknown as Row[]),
  monthly_traffic: csv('monthly_traffic', MONTHLY as unknown as Row[]),
  jed_hajj_hourly_baseline: csv('jed_hajj_hourly_baseline', baseline.hours.map((h) => ({ date: HAJJ_DATES[h.day], ...h })) as unknown as Row[]),
  maintenance_plan: csv('maintenance_plan', MAINTENANCE as unknown as Row[]),
  capital_projects: csv('capital_projects', PROJECTS as unknown as Row[]),
  rail_stations: csv('rail_stations', RAIL_STATIONS as unknown as Row[]),
  rail_corridors: csv('rail_corridors', RAIL_CORRIDORS as unknown as Row[]),
  destinations: csv('destinations', DESTINATIONS as unknown as Row[]),
  cargo_hubs: csv('cargo_hubs', CARGO_HUBS as unknown as Row[]),
  passenger_experience: csv('passenger_experience', EXPERIENCE.map((e) => ({ airportId: e.airportId, ...Object.fromEntries(STAGES.map((s) => [`stage_${s}`, e.stages[s]])) })) as Row[]),
  operator_compliance: csv('operator_compliance', OPERATORS as unknown as Row[]),
  published: csv('published', [{ source: 'GACA (published)', ...flattenPublished(PUBLISHED) }]),
}

function flattenPublished(o: object, prefix = ''): Row {
  return Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(flattenPublished(v, `${prefix}${k}.`)) : [[`${prefix}${k}`, v]])))
}

// ---------------------------------------------------------------------------------------------
// Validation: keys resolve, values are in range, and the storyline holds.

const ids = new Set(AIRPORTS.map((a) => a.id))
const checks: { check: string; ok: boolean; detail?: string }[] = []
const check = (name: string, ok: boolean, detail?: string) => checks.push({ check: name, ok, detail })

check('airport ids are unique', ids.size === AIRPORTS.length)
check('every ops row references a known airport', OPS.every((o) => ids.has(o.airportId)))
check('every monthly row references a known airport', MONTHLY.every((m) => ids.has(m.airportId)))
check('every maintenance window references a known airport', MAINTENANCE.every((m) => ids.has(m.airportId)))
check('on-time performance is between 0 and 1', OPS.every((o) => o.otp >= 0 && o.otp <= 1))
check('delays never exceed scheduled flights', OPS.every((o) => o.delayedDepartures <= o.scheduledFlights))
check('passenger counts are positive', OPS.every((o) => o.pax > 0))
check('Jeddah breaches capacity 60–84 hours ahead without action', (baseline.firstBreachInHours ?? -1) >= 60 && (baseline.firstBreachInHours ?? 999) <= 84, `${baseline.firstBreachInHours} h`)
check('the AI-optimised scenario meets both wait standards', runScenario('optimized').maxWaitMin <= 60 && runScenario('optimized').maxOnwardWaitMin <= 60)

const report = { dataVersion: DATA_VERSION, generatedFrom: 'deterministic seeds', tables: counts, checks, ok: checks.every((c) => c.ok) }
writeFileSync(join(out, 'validation.json'), JSON.stringify(report, null, 2) + '\n')
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.check}${c.detail ? ` (${c.detail})` : ''}`)
console.log(`\n${Object.values(counts).reduce((a, b) => a + b, 0).toLocaleString('en-US')} rows in ${Object.keys(counts).length} tables -> ${out}`)
if (!report.ok) process.exit(1)
