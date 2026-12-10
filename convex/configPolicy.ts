/**
 * =============================================================================
 * CAMP CONFIGURATION - SINGLE SOURCE OF TRUTH (LEGACY DEFAULTS)
 * =============================================================================
 *
 * Once seasons are bootstrapped, active-season settings live in the `seasons`
 * table. These defaults are used to seed the initial 2026 season and as a
 * fallback before bootstrapping.
 */
export const CONFIG_DEFAULTS: Record<string, string> = {
  // Camp identity
  campName: "DeMentha",
  year: "2026",

  // Burning Man dates (official event)
  burningManStartDate: "2026-08-31",
  burningManEndDate: "2026-09-06",

  // Camp operational dates
  earliestArrival: "2026-08-26",
  latestDeparture: "2026-09-09",

  // Departure cutoff - leaving before this requires ops approval
  departureCutoff: "2026-09-07",

  // Reservation fee in cents (15000 = $150.00)
  // NOTE: This key is intentionally NOT runtime-overridable via config:setConfig.
  reservationFeeCents: "15000",

  // Capacity (0 = unlimited)
  maxMembers: "70",

  // Whether applications are open
  applicationsOpen: "true",

  // Whether payments are enabled
  paymentsEnabled: "false",

  // Whether confirmed alumni can sponsor newbies
  newbieInvitesEnabled: "true",

  // Email allowlist enforcement
  allowlistEnabled: "false",
};

/**
 * Config keys that must always come from CONFIG_DEFAULTS.
 * We keep reservationFeeCents immutable to prevent stale runtime overrides
 * from drifting user-facing pricing copy away from the repo source of truth.
 */
const NON_OVERRIDABLE_CONFIG_KEYS = new Set(["reservationFeeCents"]);

export function isRuntimeConfigOverrideAllowed(key: string): boolean {
  return !NON_OVERRIDABLE_CONFIG_KEYS.has(key);
}

export function mergeConfigValues(
  defaults: Record<string, string>,
  overrides: Record<string, string>
): Record<string, string> {
  const merged = {
    ...defaults,
    ...overrides,
  };

  for (const key of NON_OVERRIDABLE_CONFIG_KEYS) {
    if (key in defaults) {
      merged[key] = defaults[key];
    }
  }

  return merged;
}

/**
 * Parse maxMembers from a config string, with NaN guard.
 * Returns 0 (unlimited) only if the raw value is literally "0".
 * Throws on non-numeric / NaN values so a bad config can never
 * silently disable the capacity cap.
 */
export function parseMaxMembers(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `Invalid maxMembers config value: "${raw}". Must be a non-negative integer.`
    );
  }
  return Number(trimmed);
}
