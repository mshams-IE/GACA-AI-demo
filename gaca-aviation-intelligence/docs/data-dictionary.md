# GACA Executive Aviation Intelligence: data dictionary

Everything in this demo is **synthetic** except the figures marked **Published**. It is generated deterministically from fixed seeds. The same build always shows the same numbers, and every figure the presenter or the experts say is computed from these tables (`src/domain/facts.ts`), never typed in.

- **Simulated now:** 2 May 2027, 10:00 AST. This is the run-up to Hajj 1448. The Arafah date is approximate (about 15 May 2027).
- **Data version:** `GACA-SYN-2027.05.02-1000`
- **Export:** `npm run data:export` writes one CSV per table to `data-export/`. It also writes `validation.json`, which records key, range and storyline checks. The command exits non-zero if any check fails.

## Published versus synthetic

| Kind | Where | Used for |
|---|---|---|
| **Published** (GACA website) | `PUBLISHED` in `src/data/aviation/master.ts`, `published.csv` | 2030 targets: 330M passengers, 250 destinations, 4.5 Mt cargo. 2025 results: 140.9M passengers (76M international, 65M domestic), 176 international destinations, 1.18 Mt cargo, JED 146k passengers a day at 107% utilisation, MED above 137%, DMM above 112%. Hajj 1446: 19M air passengers, 1.4M pilgrims by air, 253k by Haramain rail. |
| **Synthetic** | Every other table | Daily operations, hourly Hajj queues, maintenance, rail seats, buses, cargo, passenger experience, compliance. Calibrated loosely to the published totals. These are not GACA data. |

The screens tag each KPI as *Published* or *Synthetic* (`SourceTag`).

## Lakehouse tables (illustrative Iceberg namespaces)

The catalogue in `src/data/aviation/catalog.ts` names the governed tables the AI layer would read in an enterprise-connected deployment. Owners are the providers: Airports, Matarat, SAR, SAL, MoTLS and GACA.

| Table | Owner | Grain | Export file |
|---|---|---|---|
| `lakehouse.airports.ops_daily` | Airports | airport × day (60 days back, 9 days ahead) | `ops_daily.csv` |
| `lakehouse.airports.passenger_processing` | Airports | airport × hour (JED, Hajj horizon) | `jed_hajj_hourly_baseline.csv` |
| `lakehouse.airports.monthly_traffic` | Airports | airport × month, 2019–2027 | `monthly_traffic.csv` |
| `lakehouse.airports.passenger_feedback` | Airports | airport × journey stage | `passenger_experience.csv` |
| `lakehouse.matarat.maintenance_plan` | Matarat | work order | `maintenance_plan.csv` |
| `lakehouse.matarat.capital_projects` | Matarat | project | `capital_projects.csv` |
| `lakehouse.sar.haramain_seats` | SAR | station / corridor | `rail_stations.csv`, `rail_corridors.csv` |
| `lakehouse.sal.cargo_handling` | SAL | hub | `cargo_hubs.csv` |
| `lakehouse.gaca.compliance` | GACA | operator | `operator_compliance.csv` |
| reference | GACA | airport, destination | `airports.csv`, `destinations.csv` |

## Columns

### airports.csv
| Column | Meaning |
|---|---|
| `id`, `icao` | IATA and ICAO codes (public) |
| `name_*`, `city_*` | English and Arabic names |
| `regionId` | Administrative region |
| `coordinates` | [lng, lat] |
| `category` | international / regional / domestic |
| `operator_*` | Operating company (illustrative) |
| `pax2025M` | 2025 passengers, millions. Synthetic, except where it matches a published total. |
| `capacityM` | Annual design capacity, millions (illustrative) |
| `intlShare` | Share of international passengers |
| `hajj` | Hajj gateway airport |
| `cargo2025Kt` | 2025 cargo, thousand tonnes |

### ops_daily.csv
| Column | Meaning |
|---|---|
| `airportId`, `date` | Key |
| `scheduledFlights`, `arrivals`, `departures` | Movements |
| `pax`, `capacity` | Passengers and declared daily processing capacity |
| `delayedDepartures` | Departures more than 15 minutes late. This is the conventional report's ranking. |
| `cancellations` | Cancelled flights |
| `otp` | On-time performance (0–1) |
| `avgDelayMin` | Average delay of delayed departures |
| `pxi` | Passenger experience index (0–100) |
| `complaints` | Complaints received |
| `cargoTonnes` | Cargo handled |

### jed_hajj_hourly_baseline.csv (no-intervention scenario)
| Column | Meaning |
|---|---|
| `date`, `h`, `day` | Hour index from 2 May 00:00 AST |
| `demand`, `capacity`, `processed`, `backlog`, `held` | Arrivals processing queue (passengers) |
| `waitMin` | Processing wait. The planning threshold is 60 minutes. |
| `railDemand`, `railSeats`, `busDemand`, `busSeats` | Onward transport to Makkah |
| `onwardBacklog`, `onwardWaitMin` | Onward queue and wait. The threshold is 60 minutes. |
| `gseUtil` | Utilisation of the shared ground-equipment pool (baggage and SAL cargo) |
| `cargoT` | Cargo tonnes handled in the hour |
| `pxi` | Passenger experience index for the hour |

### maintenance_plan.csv
`capacityLoss` is the share of processing capacity removed while the work runs. `deferrable` is false for safety-critical works, which are never deferred.

### capital_projects.csv
`addsCapacityM` is in millions of passengers a year. `plannedYear` is the planned opening year. `capexSarB` is in SAR billions (illustrative). `maxAccelerationYears` is used by the Vision 2030 page.

### cargo_hubs.csv
`capacityT` is annual handling capacity in tonnes. `warehouseUtil` is 0–1. `importDwellH` and `exportDwellH` are dwell times in hours. `slaMet` is the share of shipments within the SLA. `growth` is annual growth.

### passenger_experience.csv
Scores (0–100) per journey stage. The *terminal score* averages processing, baggage and connection. The *journey index* also weighs booking, arrival and onward transport, plus the weakest stage. It shows gaps that no single entity sees.

### operator_compliance.csv
`otp`, `complaintsPer100k`, `resolvedInSla`, `compensationCompliance` and `anomalies` feed an inspection **priority**. This is a recommendation for review, not a determination.

## Models (in `src/domain/models`)

- **hajjModel.ts.** An hourly queue model of JED over a 9-day horizon. It covers processing capacity, onward rail and bus, the shared equipment pool and maintenance. Its levers each have an owner, lead time, cost and constraint. `optimize()` searches every feasible lever combination and keeps the cheapest that meets both 60-minute standards.
- **forecast.ts.** OLS trend and seasonality on the monthly history. It projects passengers and cargo to 2030 with P10–P90 bands.
- **risk.ts.** A 7-factor risk score: forecast utilisation, its trend, maintenance, onward transport, shared equipment, weather and recent disruption. It sits beside the conventional delay ranking.

## Validation (`validation.json`)

The checks are:
- Airport keys are unique and every row resolves to one.
- OTP is between 0 and 1, delays never exceed flights, and passengers are positive.
- The storyline holds. Jeddah breaches capacity 60–84 hours ahead without action, and the AI-optimised plan meets both standards.

The unit tests in `src/tests` repeat the model invariants and check the EN/AR question bank.
