/**
 * Type definitions for the query parameters sent by the three new dashboard
 * features. These describe the *request* side of the contract; see
 * `api-types.ts` for the corresponding response shapes.
 *
 * All parameters are plain query-string values, so every field here is
 * `string`, `number`, or a literal union — never `Date`, `any`, or `object`.
 * Serialization to an actual query string (e.g. via `URLSearchParams`) is an
 * implementation detail out of scope for this spec.
 */

import type { OperationType, BusinessType } from "../src/lib/financial-types";

/**
 * Optional start/end date filter shared by every feature that lets the user
 * narrow results to a specific window (Feature 1's own inputs, Feature 2's
 * alerts table, Feature 3's comparison view).
 *
 * Both fields are independently optional. Concrete behavior when only one
 * is set:
 * - Only `start_date` set -> API returns all records on/after that date (open-ended upper bound).
 * - Only `end_date` set -> API returns all records on/before that date (open-ended lower bound).
 * - Neither set -> API returns the full, unfiltered dataset.
 * - Both set -> API returns records within `[start_date, end_date]`, inclusive on both ends.
 *
 * The API does not validate ordering: if `end_date < start_date` it simply
 * returns an empty array rather than an error. The frontend should not send
 * a request in that state; see `components.md` Feature 1 for how the UI
 * must prevent/handle it.
 */
export interface DateRangeFilter {
  /**
   * Inclusive lower bound for `create_date`.
   * Format: `YYYY-MM-DD` (ISO 8601 date, no time component).
   * Omit entirely (do not send an empty string) to leave the start
   * open-ended.
   */
  start_date?: string;

  /**
   * Inclusive upper bound for `create_date`.
   * Format: `YYYY-MM-DD` (ISO 8601 date, no time component).
   * Omit entirely (do not send an empty string) to leave the end
   * open-ended.
   */
  end_date?: string;
}

/**
 * Query parameters sent to `GET /api/metrics/alerts` for the anomaly alerts
 * table (Feature 2).
 */
export interface AlertsParams extends DateRangeFilter {
  /**
   * Spike sensitivity ratio. A period is included in the response when its
   * `outcome_total` exceeds the rolling `baseline_average` by more than
   * this fraction (e.g. `0.3` = flag anything more than 30% above baseline).
   *
   * UI constraint (enforced client-side, in the numeric input itself):
   * minimum `0.01`, maximum `1.0`, default `0.3`.
   *
   * Note this is a UI-level rule, not an API-level one: the backend's
   * `threshold` query parameter only enforces `>= 0` server-side and has no
   * upper bound. The frontend must never send a value outside `[0.01, 1.0]`
   * even though the API would technically accept it; see `README.md`
   * "Edge cases" for Feature 2.
   */
  threshold: number;
}

/**
 * Query parameters sent to `GET /api/metrics/categories/top` for the B2B vs
 * B2C top-categories tables (Feature 3). One request is issued per panel
 * (one with `business_type: "B2B"`, one with `business_type: "B2C"`).
 */
export interface TopCategoriesParams extends DateRangeFilter {
  /**
   * Which side of the ledger to rank. Feature 3 always sends `"income"`
   * (comparing revenue), never `"outcome"`.
   */
  operation_type: OperationType;

  /**
   * Maximum number of ranked categories to return.
   * API-enforced bounds: integer between `1` and `20` (default `5`).
   * Feature 3 always sends `5` ("top 5 income categories").
   */
  limit: number;

  /**
   * Restricts the ranking to a single business line. Required (not
   * optional) for Feature 3: each of the two panels must query
   * independently with `"B2B"` or `"B2C"` respectively, otherwise the API
   * would return a combined ranking and the two panels could not be built.
   */
  business_type: BusinessType;
}
