# College DataOps

OpenClaw skills and pipelines for aggregating college data.

## Project Structure

```
college-dataops/
├── skills/
│   ├── scorecard_sync/     # College Scorecard API ingestion
│   ├── ipeds_sync/        # IPEDS/NCES data (planned)
│   ├── dapip_sync/        # Accreditation data (planned)
│   └── campus_safety/     # Clery safety data (planned)
├── pipelines/             # Deterministic ETL scripts
├── schemas/               # Canonical data schemas
├── docs/                  # Runbooks, data dictionary
└── data/                  # Output directory (gitignored)
    ├── raw/
    ├── normalized/
    └── reports/
```

## Getting Started

### 1. Get a College Scorecard API Key

1. Go to https://data.gov/developers/docs
2. Register for an API key
3. Copy `.env.example` to `.env` and add your key:

```bash
cd skills/scorecard_sync
cp .env.example .env
# Edit .env with your API key
```

### 2. Test the Sync

```bash
cd skills/scorecard_sync
npm install
node scorecard_sync.js
```

### 3. Run via OpenClaw

Once configured in `openclaw.json`:

```
run scorecard_sync
```

## Skills

| Skill | Status | Description |
|-------|--------|-------------|
| `scorecard_sync` | ✅ Ready | Ingest institution data from College Scorecard |
| `ipeds_sync` | 📋 Planned | IPEDS enrollments, completions |
| `dapip_sync` | 📋 Planned | Accreditation verification |
| `campus_safety_sync` | 📋 Planned | Clery safety data |

## Data Schema

See `schemas/institution.json` for the canonical schema.

## License

MIT
