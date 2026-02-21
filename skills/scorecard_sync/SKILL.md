# Skill: scorecard_sync

**Purpose:** Ingest college data from the U.S. Department of Education's College Scorecard API, normalize it to the canonical schema, and track provenance.

**Trigger:** `"run scorecard sync"` or `"sync college scorecard data"`

---

## What This Skill Does

1. **Fetches** institutions from College Scorecard API (all or by state)
2. **Stores** raw JSON responses in `raw/scorecard/{year}/`
3. **Normalizes** to canonical schema in `normalized/institutions/`
4. **Validates** data quality and logs issues
5. **Reports** summary: records added/updated/failed

---

## API Details

**Endpoint:** `https://api.data.gov/ed/collegescorecard/v1/schools`

**API Key:** Requires `COLLEGE_SCORECARD_API_KEY` env var

**Rate Limit:** 1,000 requests/day (free tier)

**Fields Available:** 100+ fields including:
- `id` (OPE ID)
- `latest.student.enrollment.undergrad_total`
- `latest.cost.attendance.academic_year`
- `latest.cost.attendance.tuition_in_state`
- `latest.cost.attendance.tuition_out_of_state`
- `latest.cost.net_price.public.by_income_level.0_30000`
- `latest.admissions.admission_rates.overall`
- `latest.completion.completion_rate.4_year`
- `latest.completion.completion_rate.6_year`
- `latest.earnings.10_yrs_after_entry.median`
- `latest.accreditation.accreditor`
- `latest.school.city`, `school.state`, `school.lat`, `school.lon`

---

## Provenance Schema

Every normalized record includes:

```json
{
  "institution_id": "STRING - Scorecard ID or OPEID",
": "STRING  "name",
  "data": { ... },
  "provenance": {
    "source": "College Scorecard API",
    "source_url": "https://api.data.gov/...",
    "retrieved_at": "ISO-8601 timestamp",
    "data_year": 2024,
    "field_level": "institution | program",
    "confidence": "high | medium | low"
  }
}
```

---

## Output Structure

```
college-dataops/
├── raw/
│   └── scorecard/
│       └── 2024/
│           ├── institutions.jsonl  (all schools)
│           └── metadata.json       (API response info)
├── normalized/
│   └── institutions/
│       └── {institution_id}.json
├── logs/
│   └── scorecard_sync_YYYY-MM-DD.log
└── reports/
    └── sync_report_YYYY-MM-DD.json
```

---

## Usage

```bash
# Sync all institutions
run scorecard_sync

# Sync specific state (2-letter code)
run scorecard_sync state=CA

# Sync with custom year
run scorecard_sync year=2023
```

---

## QA Checks

| Check | Description | Action on Fail |
|-------|-------------|----------------|
| `required_fields` | Name, ID, state present | Log warning, skip record |
| `id_format` | Valid OPEID/Scorecard ID | Log error, flag for review |
| `numeric_ranges` | Cost 0-100k, rates 0-1 | Log warning, note in report |
| `duplicate_check` | No duplicate institution IDs | Log error, keep first |
| `null_handling` | Nulls allowed but flagged | Include in report |

---

## Dependencies

- `axios` - HTTP requests
- `dotenv` - Environment variables
- `zod` - Schema validation (optional)

---

## Environment Variables

```env
COLLEGE_SCORECARD_API_KEY=your_api_key_here
DATA_OUTPUT_DIR=./data
LOG_LEVEL=info
```

---

## Example Output

```
=== Scorecard Sync Report ===
Date: 2026-02-21T10:00:00Z
API: College Scorecard v1
Year: 2024
Total fetched: 6,442
Successfully normalized: 6,438
Failed: 4
Duration: 45s

QA Issues:
- 23 records missing tuition data
- 12 records missing graduation rates
- 0 duplicate IDs detected

Next refresh: 2026-02-22 (or triggered manually)
```

---

## Error Handling

- **API errors:** Retry 3x with exponential backoff, then skip and log
- **Partial failures:** Continue processing, aggregate failures in report
- **Auth failures:** Exit immediately with clear error message

---

## Notes

- Scorecard data is updated annually (Fall release)
- Use `latest.*` fields for most recent data
- Consider pagination for full institution list (100 per page max)
