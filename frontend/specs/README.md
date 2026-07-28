# Frontend Specs — Home Dashboard Filters, Anomaly Alerts, B2B vs B2C

Specification for three finance-team feature requests. This document
covers endpoints, types, valid parameters, and edge cases. Component-level
detail lives in `components.md`; TypeScript types live in `api-types.ts`
and `param-types.ts`.

All shapes below were verified against the Pydantic models and endpoint
signatures in `backend/app/routes.py` (equivalent to what `GET /docs`
renders), not inferred from the feature-request text alone. Where the
feature request's wording and the actual API behavior diverge, that
divergence is called out explicitly so no implementer has to guess.

---

## Feature 1 — Date range filter on the home dashboard

### Endpoints consumed
- `GET /api/metrics/facets` — no query params. Returns the available date range and filter option lists.
- `GET /api/metrics` (existing endpoint, filters extension) — accepts `start_date`, `end_date`, `category`, `operation_type`, all optional. This feature only uses `start_date`/`end_date`; `category`/`operation_type` are out of scope for Feature 1.

### Types used
- Request: `DateRangeFilter` (`param-types.ts`).
- Response (for the hint): `FacetsResponse` (`api-types.ts`).
- Response (for the filtered dashboard data): existing `FinancialMovement[]` (`frontend/src/lib/financial-types.ts`) — unchanged shape, just called with extra query params.

### Valid values and constraints
- `start_date`, `end_date`: optional, `YYYY-MM-DD` strings. No client-side min/max enforced beyond what `FacetsResponse.min_date`/`max_date` suggest as the meaningful range (the API does not reject out-of-dataset-range dates — it just returns fewer/no rows).
- The API does not validate `end_date >= start_date`; if violated, it returns `[]` rather than a 4xx error.

### Edge cases
1. **Only one input filled.** See `components.md` for the exact behavior — the unfilled side must be sent as an omitted key (not `""`), producing a one-sided open range.
2. **`end_date` before `start_date`.** API returns an empty array with a 200 status, not an error. The dashboard must not display this as "genuinely no data" without qualification — Feature 1's date bar shows the inline validation message `End date must be on or after start date` and skips the request entirely in this state.
3. **Facets request fails** (network error, backend down). The date range hint must show `Available range unknown` (see `components.md`) rather than crashing the page or hiding the date inputs — the inputs themselves remain usable even without the hint, since `start_date`/`end_date` are freeform valid dates regardless of whether facets loaded.
4. **Dates outside the available range.** E.g. user manually types a date before `min_date`. The API still accepts it and simply returns no matching rows for that portion of the range — no client-side rejection is required, but the UI relies on the hint text so users understand why a chosen range returned little/no data.

---

## Feature 2 — Anomaly alerts table on the home dashboard

### Endpoint consumed
- `GET /api/metrics/alerts?threshold=<ratio>` — also accepts `group_by` (`"day" | "week" | "month"`, default `"month"`), `start_date`, `end_date`, `business_type`, all optional. Feature 2 only ever sends `threshold` plus the active `start_date`/`end_date` from Feature 1; it never sends `group_by` or `business_type` (no UI control for either is specified), so the backend's default `group_by="month"` applies, and no business-line split is applied to this table.

### Types used
- Request: `AlertsParams` (`param-types.ts`), which extends `DateRangeFilter`.
- Response: `AlertsResponse` = `AlertEntry[]` (`api-types.ts`).

### Valid values and constraints
- `threshold`: UI-level range `[0.01, 1.0]`, default `0.3`, step `0.01`. **Important:** the backend's actual `Query` validator only enforces `threshold >= 0` (`ge=0`), with no upper bound and no `0.01` floor. The `[0.01, 1.0]` range is therefore a product/UI decision this spec enforces client-side — the frontend must never rely on the API to reject an out-of-range value, because it won't.
- `start_date`/`end_date`: same rules as Feature 1 (this table "respects the date range set in Feature 1 if active," per the feature request).

### How `baseline_average` is actually computed (discrepancy note)
The feature request describes the third column as "rolling average of the previous 3 periods." The backend's `detect_outcome_alerts` function instead computes `baseline_average` as the **cumulative mean of every period before the current one** (a running average over the whole history so far, not a fixed 3-period window). This spec's types and column definitions in `components.md` reflect the real field (`baseline_average` as returned), not the 3-period description. If the finance team specifically needs a strict trailing-3-period average, that requires a backend change; this spec deliberately documents the API as it actually behaves rather than inventing a client-side recomputation that would silently diverge from what `increase_ratio` (also backend-computed from the same baseline) implies.

### Edge cases
1. **No anomalies for the current threshold.** `GET /api/metrics/alerts` returns `[]` (a valid empty array, not an error). The table must render the explicit empty-state message (see `components.md`), never disappear or render nothing.
2. **First period in the series.** The first period can never appear as an alert row regardless of threshold, because the backend only starts comparing against a baseline once at least one prior period exists. This is expected behavior, not a bug — no special UI message is required for it beyond the general empty state if it results in zero rows overall.
3. **Threshold input out of range.** See `components.md` "Threshold input receiving an out-of-range value" — values are clamped to `[0.01, 1.0]` client-side before any request is sent; invalid/non-numeric input reverts to the last valid value with an inline message, rather than silently falling back to the API's own default.
4. **Alerts request fails independently of the main dashboard data.** The table area shows an error state scoped to itself (via the `error` prop on `AnomalyAlertsSection`) without blocking the KPI cards/charts above it from rendering.

---

## Feature 3 — B2B vs B2C comparison view

### Endpoints consumed
- `GET /api/metrics/categories/top?operation_type=income&limit=5` — also accepts `start_date`, `end_date`, `business_type`, all optional. Feature 3 calls this **twice per render** (once with `business_type=B2B`, once with `business_type=B2C`), always with `operation_type=income` and `limit=5`, plus whatever `start_date`/`end_date` the page's own date filter holds.
- `GET /api/metrics/facets` — used to source "the available categories for each group," per the feature request. Note: `FacetsResponse.categories` is a single combined list across both business lines (the endpoint has no `business_type` parameter of its own) — there is no way to fetch a B2B-only or B2C-only category list from `/facets`. The comparison view's actual category breakdown per business line comes from the two `categories/top` calls above; `/facets` is only a reference/label source (e.g. for validating category names or populating a category filter dropdown, if one is added later), not a way to split categories by business line.

### Types used
- Request: `TopCategoriesParams` (`param-types.ts`), which extends `DateRangeFilter` and adds a required `business_type`.
- Response: `TopCategoriesResponse` = `CategoryEntry[]` (`api-types.ts`), one array per business line.
- Facets response: `FacetsResponse` (`api-types.ts`).

### Valid values and constraints
- `operation_type`: fixed to `"income"` for this feature.
- `limit`: fixed to `5`. (API allows `1`–`20`; this feature always sends `5` per "top 5 income categories.")
- `business_type`: required, `"B2B"` for the left panel, `"B2C"` for the right panel — this is what makes the two panels different from each other.
- `start_date`/`end_date`: same optional/one-sided rules as Feature 1, but scoped to this page's own filter state (not necessarily shared with the home dashboard's Feature 1 filter — see `components.md`).
- The API response for `categories/top` does not include a percentage-of-total field; it must be computed client-side as documented in `api-types.ts` and `components.md`.

### Edge cases
1. **A business line has zero income categories in range.** Each panel handles this independently (see `components.md`): the empty panel shows `No income categories found for {B2B|B2C} in the selected date range`, while the other panel, if it has data, renders normally.
2. **Both panels are empty.** The comparison chart at the bottom must not render a blank/broken chart; it falls back to the same "no data" empty-state pattern used elsewhere in the app (see `income-outcome-chart.tsx`'s existing `hasData` check for the established convention).
3. **One panel's request fails while the other succeeds.** Each `BusinessLinePanel` carries its own `loading`/`error` state; a B2B fetch failure must not block the B2C panel (or the chart, if it can still compute a B2C-only value) from rendering.
4. **Fewer than 5 categories exist for a business line.** The API simply returns fewer than 5 rows (e.g. 3) rather than padding to 5; the table renders exactly as many rows as returned, and the percentage-of-total calculation still divides by the sum of whatever rows came back (not by a hypothetical 5).

---

## TypeScript validation

`api-types.ts` and `param-types.ts` use only interfaces, string/number/union
types, and array types — no `any`, no bare `object`. Run `npx tsc --noEmit`
from `frontend/` to confirm they compile cleanly against the project's
existing `tsconfig.app.json` (strict mode is already enabled there).
