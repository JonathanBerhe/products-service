/**
 * Container health probe. The distroless image has no shell, curl or wget, so the Docker
 * HEALTHCHECK runs this file with Node. It exits 0 when /health/live answers 200.
 */
const port = process.env.PORT ?? '3000';
const TIMEOUT_MS = 2_000;

try {
  const response = await fetch(`http://127.0.0.1:${port}/health/live`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  process.exit(response.ok ? 0 : 1);
} catch {
  process.exit(1);
}
