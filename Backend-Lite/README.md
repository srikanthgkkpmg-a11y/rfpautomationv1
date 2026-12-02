# Backend-Lite: RFP Orchestrator + Sales Hub API

One FastAPI app (`main.py`) serving two feature sets:

| Feature | Routes | Storage |
|---|---|---|
| RFP orchestrator (LangGraph agents) | `/api/rfps…`, `/ws/rfps/{id}` | PostgreSQL / Cloud SQL |
| Sales hub data, sign-in and Territory Scorecard | `/api/auth/login`, `/api/vanguard/…`, `/api/tables…`, `/api/clients…` | PostgreSQL `vanguard` schema, imported from `Project Echo Mock Data_v2.xlsx` |

## Layout

```
main.py                     app entry: lifespan, CORS, routers, /api/health
api/
  models/                   pydantic request models (rfp.py, auth.py)
  routes/                   rfps.py, websocket.py | auth.py, scorecard.py, vanguard.py
db/
  rfp_store.py              PostgreSQL ORM for RFPs
  settings.py               shared PostgreSQL connection settings
  vanguard_db.py            read-only PostgreSQL access for the sales hub data
  load_data.py              explicit workbook import into the vanguard schema
  vanguard.db               legacy SQLite file (unused, retained as a backup)
graph/ persistence/         LangGraph workflow + Postgres checkpointer
services/
  config.py llm.py …        RFP services
  vanguard_mappers.py       workbook rows -> shapes in src/lib/vanguard-data.ts
  scorecard.py              Territory Scorecard metrics per rep
  users.py                  static logins mapped to the sales_reps sheet
uploads/                    uploaded RFP documents
```

## Run

```powershell
cd Backend-Lite
python -m pip install -r requirements.txt
python -m db.load_data                             # WRITES to configured PostgreSQL; run only when ready
python -m uvicorn main:app --reload --port 8000     # docs: http://localhost:8000/docs
```

Configure PostgreSQL in `.env` before importing or running the API. `DATABASE_URL` takes precedence; otherwise
the app uses `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD`.
If no host is set, `CLOUD_SQL_INSTANCE` selects a mounted Cloud SQL Unix socket.
The loader and API use the same settings. No SQLite fallback is used.

The explicit import creates tables and upserts rows by ID in a single transaction. It does not drop tables or
delete existing rows. It leaves workflow tables in the default schema untouched, including their incompatible
`rfps` table. Reimporting updates matching workbook IDs; errors roll back the entire import.
Imports require schema/table creation and write permissions; API reads use read-only transactions.
Starting the API never imports data.

To switch from the old workbook to Echo without counting obsolete clients or activity, explicitly run
`python -m db.load_data --replace`. This removes rows absent from Echo only in the imported sales tables,
within the same transaction. The `rep_client_map` convenience sheet is skipped; `clients.rep_id` is authoritative.

If PostgreSQL is unreachable or data is not imported, sales endpoints (including login and health) return 503.
RFP startup failures are logged separately (`"rfp": false` when health is available).
On Windows, async psycopg cannot run on uvicorn's default event loop, so the
RFP features are intended for Linux / Cloud Run (see `Dockerfile`).

The web app (repo root, `npm run dev`) calls this API from its server for **sign-in** and the **Territory Scorecard**.
Point it elsewhere with the `BACKEND_URL` environment variable (default `http://127.0.0.1:8000`).

| Env var | Default | Purpose |
|---|---|---|
| `VANGUARD_SCHEMA` | `vanguard` | Dedicated workbook schema (must not be `public` or a system schema) |
| `VANGUARD_AS_OF` | `2026-11-19` | Workbook as-of date for "2 days ago" labels and weekly touchpoints |

## Logins and the Territory Scorecard

Each static login in `services/users.py` is mapped to a person's exact `full_name` in the **sales_reps** sheet; the
profile (title, region, manager) always comes from that sheet.

| User ID | Password | `full_name` (sales_reps) |
|---|---|---|
| `mbell` | `Vanguard@1` | Marcus Bell (Regional Sales Director, Midwest; manages 3 reps) |
| `tgrant` | `Vanguard@2` | Tyler Grant |
| `owhitaker` | `Vanguard@3` | Owen Whitaker |
| `jellis` | `Vanguard@4` | Jordan Ellis |

- `POST /api/auth/login` `{ userId, password }` returns the rep profile, or 401.
- `GET /api/vanguard/scorecard?rep=<full_name>` returns everything the Territory Scorecard shows. A rep's territory is
  the clients with `clients.rep_id` = that rep, including managers. No hierarchy is applied.
  Metrics: book AUM (current clients), FY2026 closed AUM vs quota (`sales_results`), retention risk (latest
  `client_scores`), participation (latest `plan_health_snapshots`), NBA completion (`next_best_actions`), touchpoints
  (`meetings` up to the as-of date), CRM completeness (`client_scores`), and the team leaderboard / forecast / at-risk plans.
  Team metrics, forecast and at-risk plans include all reps across all regions. The leaderboard displays the top 5
  by quota attainment (name breaks ties), or the top 4 plus the logged-in user when they rank outside the top 5.
  With fewer than 5 reps, all are shown.

## Sales hub endpoints

Any `{client_id}` accepts a frontend id (`meridian`) or a workbook UUID.

**Shaped like `vanguard-data.ts`**
- `GET /api/vanguard/bootstrap`: `{ clients, planHealth, nbas, crmCards }` for the mapped clients
- `GET /api/vanguard/clients`, `/api/vanguard/clients/{client_id}`: `Client`
- `GET /api/vanguard/clients/{client_id}/plan-health | nbas | crm-cards`
- `GET /api/vanguard/client-map`

**Raw tables**
- `GET /api/health`, `GET /api/tables`
- `GET /api/tables/{table}?client_id=&limit=&offset=`
- `GET /api/clients?status=current|prospect`
- `GET /api/clients/{client_id}`: the client plus all related rows (scores, signals, meetings, attendees, action items, …)

## Client mapping

Each workbook sheet becomes a table. The `client_map` table (`CLIENT_MAP` in `db/load_data.py`) links the frontend
`ClientId`s to workbook clients by closest profile:

| Frontend id | Workbook client |
|---|---|
| `apex` | Glenbrook Industrial Group |
| `meridian` | Brightgate Health System |
| `horizon` | Summitwood Technologies |
| `cascade` | Larkford Energy |

## Mapping notes

- `aum` is in $M (`aum_usd / 1e6`).
- `risk` is `attrition_risk_score`. Prospects have none, so it falls back to `100 - propensity`.
- Transcript, notes, analysis and history come from the client's most recent completed meetings. `storyline` is
  composed from the latest meeting summary, the top signals and any RFP stage.
- Plan-health fees are stored in bps. The UI shows annual $/participant (`bps × AUM ÷ participants ÷ 10,000`).
