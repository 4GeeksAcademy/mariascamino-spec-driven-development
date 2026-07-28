# Component Specifications

This document names every component required for the three features, their
props, and the conditional-rendering rules a developer (or AI agent) must
implement without further clarification. Types referenced here are defined
in `api-types.ts` and `param-types.ts` in this same folder.

No components are implemented as part of this deliverable — this is the
spec only.

---

## Feature 1 — Date range filter

### Components

**`DateRangeFilterBar`**
Container rendered at the top of the home dashboard, above the KPI row.

Props:
| Prop | Type | Description |
|---|---|---|
| `value` | `DateRangeFilter` | Current start/end date selection (from `param-types.ts`). |
| `onChange` | `(value: DateRangeFilter) => void` | Called whenever either input changes, with the full updated filter object. |
| `availableRange` | `{ min_date: string; max_date: string } \| null` | Derived from `FacetsResponse`. `null` while facets are still loading. |
| `loading` | `boolean` | True while the facets request is in flight; disables both inputs. |

Layout: a single horizontal row (wraps to stacked on small screens) containing, in order: a labeled "Start date" input, a labeled "End date" input, and the available-range hint (see below). Both inputs are native `<input type="date">` elements (or an equivalent date-picker), never free-text fields, so the browser enforces a parseable date and the component only has to convert it to `YYYY-MM-DD` before calling `onChange`.

**`DateRangeHint`**
Small text/badge element, part of `DateRangeFilterBar`, not necessarily a separate exported component but specified separately here because its rendering rule is a distinct requirement.

Props:
| Prop | Type | Description |
|---|---|---|
| `min_date` | `string \| null` | From `FacetsResponse.min_date`. `null`/absent while loading or on facets fetch failure. |
| `max_date` | `string \| null` | From `FacetsResponse.max_date`. |

Rendering rule:
- While `min_date`/`max_date` are `null` (facets not yet loaded): render a skeleton/placeholder, never an empty string or `undefined` text.
- Once loaded: render literally `Available data: {min_date} to {max_date}` (e.g. `Available data: 2025-08-01 to 2026-07-27`) directly beside or below the two inputs, always visible regardless of whether the user has picked dates yet.
- If the facets request fails: render `Available range unknown` instead of the dates; do not hide the hint element entirely (its slot must remain visible so layout doesn't shift).

### Behavior when only one date input is filled in

This is a hard requirement, not an edge case to infer:

- If only **start date** is filled: `DateRangeFilterBar` calls `onChange` with `{ start_date: "<value>", end_date: undefined }`. The parent sends `start_date` only to the API; the API returns all records on/after that date through the latest available date. The UI must not auto-fill `end_date` with `max_date` — it is sent as genuinely absent.
- If only **end date** is filled: symmetric — `{ start_date: undefined, end_date: "<value>" }` is sent; API returns all records up to and including that date.
- If the user clears a previously-filled input, the corresponding key reverts to `undefined` on the next `onChange` call (never an empty string `""`).
- No client-side error is shown for a single filled date — this is valid, expected usage per the feature request ("Both inputs are optional").
- The only client-side validation required is: if both dates are filled and `end_date < start_date`, disable data fetching and show an inline message `End date must be on or after start date` next to the inputs, because the API silently returns an empty array in that case rather than an error, which would otherwise look like "no data" instead of "invalid input."

---

## Feature 2 — Anomaly alerts table

### Components

**`AnomalyAlertsSection`**
Container rendered below the existing charts on the home dashboard. Owns the threshold input and renders the table (or its empty state).

Props:
| Prop | Type | Description |
|---|---|---|
| `dateRange` | `DateRangeFilter` | The active filter from Feature 1, passed down unchanged so Feature 2 respects it. |
| `threshold` | `number` | Current threshold value, range `[0.01, 1.0]`, default `0.3`. |
| `onThresholdChange` | `(value: number) => void` | Called when the user edits the threshold input, after clamping (see below). |
| `alerts` | `AlertEntry[] \| null` | Data from `GET /api/metrics/alerts`. `null` while loading. |
| `loading` | `boolean` | True while the alerts request is in flight. |
| `error` | `string \| null` | Set if the request failed; when non-null, table area shows an error message instead of table/empty-state. |

**`ThresholdInput`**
Numeric input, part of `AnomalyAlertsSection`.

Props:
| Prop | Type | Description |
|---|---|---|
| `value` | `number` | Current threshold. |
| `min` | `number` | Fixed at `0.01`. |
| `max` | `number` | Fixed at `1.0`. |
| `step` | `number` | `0.01`. |
| `onChange` | `(value: number) => void` | Emits the clamped value (see below), never a raw out-of-range number. |

**`AlertsTable`**
Renders the four-column table or the empty state.

Props:
| Prop | Type | Description |
|---|---|---|
| `alerts` | `AlertEntry[]` | Always a defined array (never `null`/`undefined`) by the time this component renders — `AnomalyAlertsSection` handles the loading/null case before rendering `AlertsTable`. |

### The four columns and their data types

| Column header | Source field | Type | Formatting |
|---|---|---|---|
| Period | `alert.period` | `string` | Rendered as-is (e.g. `"2026-05"`). |
| Recorded outcome | `alert.outcome_total` | `number` | Formatted as currency, no decimals (matching the existing `formatCurrency` convention in `frontend/src/lib/financial-utils.ts`). |
| Rolling average (previous periods) | `alert.baseline_average` | `number` | Formatted as currency, no decimals, same formatter as above. |
| % increase | `alert.increase_ratio` | `number` | Multiplied by 100 and formatted as a percentage with one decimal (e.g. `0.42` -> `"42.0%"`), matching the existing `formatPercent` convention. |

### Empty state

When `alerts.length === 0` (a valid, successful response with no rows above the current threshold), `AlertsTable` must render an explicit message in place of the table body/rows — not return `null`, not omit the section, not simply hide the table:

> `No spending anomalies detected for the current threshold ({threshold value, e.g. "30%"}) and date range.`

The table's column headers may remain visible above this message (developer's choice), but the message itself is mandatory and must reference that the result depends on the current threshold, so the user understands changing the threshold could produce results.

### Threshold input receiving an out-of-range value

- If the user types or the input otherwise produces a value `< 0.01`: `ThresholdInput` clamps it to `0.01` before calling `onChange`. It never calls `onChange` with the raw sub-minimum value, and never sends a sub-minimum `threshold` to the API.
- If the user types or the input otherwise produces a value `> 1.0`: clamp to `1.0`, same rule.
- If the input is cleared or produces a non-numeric value (`NaN`): treat as invalid, do not call `onChange`, and revert the input's displayed value to the last valid `value` prop (do not fall back silently to the API default of `0.3` — that would silently change the user's setting without feedback). A short inline validation message (`Enter a value between 0.01 and 1.0`) is shown until the user provides a valid number.
- Clamping/reverting happens client-side; a request with an out-of-range threshold must never be sent to `GET /api/metrics/alerts`, even though the endpoint itself would technically accept e.g. `threshold=5` (see `param-types.ts` note).

---

## Feature 3 — B2B vs B2C comparison view

### Components

**`ComparisonPage`**
The new page/route for this feature (route registration itself is out of scope for this spec — this project has no router today per `context.md`; adding one is an implementation detail, not a spec detail).

Props:
| Prop | Type | Description |
|---|---|---|
| `dateRange` | `DateRangeFilter` | The date filter local to this page (Feature 3 has its own date range control — the feature request does not say it shares Feature 1's state, and this is a separate page). |
| `onDateRangeChange` | `(value: DateRangeFilter) => void` | Same shape/behavior as Feature 1's date inputs (single-field-filled behavior identical to Feature 1). |

Layout: a date range filter bar at the top (same component as Feature 1, `DateRangeFilterBar`, reused — same props), then a two-column row (`BusinessLinePanel` for B2B, `BusinessLinePanel` for B2C, side by side; stacked on small screens), then `ComparisonChart` spanning the full width below both panels.

**`BusinessLinePanel`**
One of the two side-by-side sections.

Props:
| Prop | Type | Description |
|---|---|---|
| `businessType` | `BusinessType` | `"B2B"` or `"B2C"` — determines the panel title and which `TopCategoriesParams.business_type` value was used for its data. |
| `categories` | `CategoryEntry[] \| null` | Result of `GET /api/metrics/categories/top` for this business line. `null` while loading. |
| `loading` | `boolean` | True while this panel's request is in flight. |
| `error` | `string \| null` | Set if this panel's request failed independently of the other panel. |

**`TopCategoriesTable`**
Renders the top-5 table inside a `BusinessLinePanel`.

Props:
| Prop | Type | Description |
|---|---|---|
| `categories` | `CategoryEntry[]` | Always defined (loading/null handled by the parent panel before rendering this). |
| `groupTotal` | `number` | Sum of `total_amount` across the provided `categories`, computed by the parent before render (see `api-types.ts` note: the API does not return a percentage field). |

Columns: category name (`category`, string, title-cased for display), total income (`total_amount`, currency-formatted), percentage of group total (`(total_amount / groupTotal) * 100`, formatted as percentage with one decimal).

**`ComparisonChart`**
Single chart below both panels.

Props:
| Prop | Type | Description |
|---|---|---|
| `b2bTotal` | `number` | Sum of B2B's top-5 `total_amount` values (or, if a separate total-income figure independent of the top-5 cutoff is desired, this must instead be sourced from summing all of `GET /api/metrics/categories/top?operation_type=income&limit=20&business_type=B2B` — the developer must pick one source and this prop's doc comment in the actual implementation should state which; for this spec, `b2bTotal` is defined as the sum of the same top-5 entries shown in the B2B panel, since no separate "total revenue" endpoint call is otherwise specified for this feature). |
| `b2cTotal` | `number` | Same definition as `b2bTotal`, computed from the B2C panel's entries. |
| `loading` | `boolean` | True while either panel's underlying request is still in flight. |

### What each panel renders when its top-5 list is empty

When `categories.length === 0` (a valid response with no income categories in the selected date range for that business line), `BusinessLinePanel` must render an explicit empty-state message in place of `TopCategoriesTable`:

> `No income categories found for {B2B|B2C} in the selected date range.`

This must render independently per panel — e.g. B2B can show its normal table while B2C shows this empty-state message at the same time, if only B2C has zero income records in range. The panel title/header remains visible in both cases.

### What the comparison chart displays

`ComparisonChart` is a two-bar (or two-slice) chart with exactly two data points:
1. **B2B** — `b2bTotal`, the total income for the B2B business line in the selected date range.
2. **B2C** — `b2cTotal`, the total income for the B2C business line in the selected date range.

Each data point represents one business line's aggregate income total for the currently active date range (all of that business line's returned top-category amounts summed together, per the `b2bTotal`/`b2cTotal` prop definitions above) — it is a two-value comparison, not a time series and not broken down by category. If both totals are `0` (both panels empty), `ComparisonChart` renders the same "no data" empty-state pattern used elsewhere in this codebase (see `income-outcome-chart.tsx`'s `hasData` check) rather than an empty/blank chart canvas.
