/** Probe and scrape paths. They are frequent and of no interest, so logs and traces skip them. */
export const QUIET_PATHS: ReadonlySet<string> = new Set([
  '/health/live',
  '/health/ready',
  '/metrics',
]);
