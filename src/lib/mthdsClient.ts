import { MthdsApiClient } from "mthds";

let cached: MthdsApiClient | null = null;

/**
 * Returns a process-wide MthdsApiClient.
 *
 * The `mthds` SDK natively reads MTHDS_BASE_URL / MTHDS_API_KEY from the
 * environment, so the no-arg constructor is all this starter needs — no env
 * bridging. `.env.example`, the README, and every error hint reference the
 * same two MTHDS_* vars.
 *
 * Note: with an API key set and MTHDS_BASE_URL unset, the constructor throws
 * `client.not_configured` rather than send the key to a default; without a
 * key, an unset MTHDS_BASE_URL reaches a local runner on http://localhost:8081.
 * The shipped `.env.example` sets both variables.
 */
export function getMthdsClient(): MthdsApiClient {
  if (!cached) {
    cached = new MthdsApiClient();
  }
  return cached;
}
