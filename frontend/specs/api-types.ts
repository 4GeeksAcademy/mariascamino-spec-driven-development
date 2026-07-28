/**
 * Type definitions for API responses consumed by the three new dashboard
 * features (date range filter, anomaly alerts table, B2B vs B2C comparison).
 *
 * These shapes are derived directly from the Pydantic response models in
 * `backend/app/routes.py` (verified against `GET /docs`), not guessed from
 * the feature request text. Field names intentionally match the backend's
 * snake_case JSON output so no mapping layer is needed on the frontend,
 * consistent with the existing `FinancialMovement` type in
 * `frontend/src/lib/financial-types.ts`.
 */

import type {
  OperationType,
  Category,
  BusinessType,
} from "../src/lib/financial-types";

/**
 * Response body of `GET /api/metrics/facets`.
 * Describes the full universe of filterable values and the full date range
 * present in the current (mock) dataset. Used to:
 * - populate the "available date range" hint next to the date inputs (Feature 1)
 * - populate the category lists used to build the B2B vs B2C comparison (Feature 3)
 *
 * Backed by Pydantic model `MetricsFacets` in `backend/app/routes.py`.
 */
export interface FacetsResponse {
  /**
   * All operation types present in the dataset.
   * Always the full literal union in practice: `["income", "outcome"]`.
   */
  operation_types: OperationType[];

  /**
   * All business lines present in the dataset.
   * Always the full literal union in practice: `["B2B", "B2C"]`.
   */
  business_types: BusinessType[];

  /**
   * All movement categories present in the dataset, alphabetically sorted
   * by the API (e.g. `["administrative", "operational", "others", "sales", "suppliers"]`).
   */
  categories: Category[];

  /**
   * Earliest movement date in the dataset.
   * Format: `YYYY-MM-DD` (ISO 8601 date, no time component).
   * This is the inclusive lower bound a user may pick in any date filter.
   */
  min_date: string;

  /**
   * Latest movement date in the dataset.
   * Format: `YYYY-MM-DD` (ISO 8601 date, no time component).
   * This is the inclusive upper bound a user may pick in any date filter.
   * Guaranteed `min_date <= max_date`.
   */
  max_date: string;
}

/**
 * A single anomaly row returned by `GET /api/metrics/alerts`.
 * Represents one period whose total outcome (spending) exceeded the
 * rolling baseline by more than the requested `threshold` ratio.
 *
 * Backed by Pydantic model `MetricsAlert` in `backend/app/routes.py`.
 *
 * IMPORTANT data-contract note: the backend computes `baseline_average` as
 * the cumulative average of ALL periods before the current one (a running
 * mean), not strictly a "rolling average of the previous 3 periods" as
 * described in the feature request. The UI must label and use this field
 * as-is; see `README.md` "Edge cases" for Feature 2 for the full explanation.
 */
export interface AlertEntry {
  /**
   * Period label for this row. Format depends on the (fixed, non-user-facing)
   * `group_by` value the frontend sends when calling the endpoint:
   * - `"month"` -> `"YYYY-MM"` (this is what Feature 2 uses; the UI does not expose a group_by control)
   * - `"week"` -> `"YYYY-Www"` (e.g. `"2025-W14"`)
   * - `"day"` -> `"YYYY-MM-DD"`
   */
  period: string;

  /** Total outcome (spending) amount recorded in this period. Rounded to 2 decimals. Always >= 0. */
  outcome_total: number;

  /**
   * Baseline average outcome computed from all periods strictly before this
   * one. Rounded to 2 decimals. Not present/meaningful for the first period
   * in a series (the first period can never generate an alert; see README).
   */
  baseline_average: number;

  /**
   * Fractional increase of `outcome_total` over `baseline_average`.
   * Example: `0.42` means outcome was 42% above baseline.
   * Rounded to 4 decimals. Always strictly greater than the requested
   * `threshold` for any row present in the response (rows at or below
   * threshold are excluded, not returned with a flag).
   */
  increase_ratio: number;
}

/**
 * Full response body of `GET /api/metrics/alerts`.
 * The endpoint returns a plain JSON array, so this is a type alias rather
 * than a wrapper object — kept as a named type so components and hooks can
 * reference "the alerts response" as a single concept.
 */
export type AlertsResponse = AlertEntry[];

/**
 * A single ranked category row returned by `GET /api/metrics/categories/top`.
 * Backed by Pydantic model `TopCategoryItem` in `backend/app/routes.py`.
 *
 * Note: the raw API response does NOT include a percentage-of-total field.
 * Feature 3 requires "percentage of the group total" per row; this must be
 * computed on the frontend as
 * `(entry.total_amount / sum(all returned entries' total_amount)) * 100`
 * after the response is received — see `components.md` Feature 3 for where
 * this calculation happens.
 */
export interface CategoryEntry {
  /** Category name. One of `"suppliers" | "sales" | "operational" | "administrative" | "others"`. */
  category: Category;

  /** Echo of the `operation_type` query parameter that produced this ranking. */
  operation_type: OperationType;

  /** Total amount summed across all matching movements for this category. Rounded to 2 decimals. Always >= 0. */
  total_amount: number;
}

/**
 * Full response body of `GET /api/metrics/categories/top`.
 * The endpoint returns a plain JSON array ordered descending by
 * `total_amount`, truncated to the requested `limit`.
 */
export type TopCategoriesResponse = CategoryEntry[];
