# 0014. Load tests with k6 against the Docker image

Date: 2026-12-04. Status: Accepted.

## Context

The other test layers prove that the service is correct. They do not show how it behaves under load: where latency starts to grow and which resource runs out first. They also do not show the effect of many concurrent orders for the same rows on the atomic stock update.

Most load tools use a closed model: a fixed number of virtual users wait for each response before they send the next request. When the API slows down, such a tool sends less traffic, and the test hides the problem. Real clients do not wait for each other.

## Decision

- The load test is a k6 script, [test/load/products.load.ts](../../test/load/products.load.ts). k6 runs TypeScript directly and has thresholds that set its exit code.
- The scenarios use arrival-rate executors (an open model): k6 starts iterations at a fixed rate, whatever the response time. If the API is too slow, k6 drops iterations and the `dropped_iterations` threshold fails the run.
- The traffic mix: reads (list and get), stock deltas on 10 hot products (row lock contention), and a create, read and delete cycle. `LOAD_SCALE` multiplies all arrival rates.
- k6 runs from the `grafana/k6` image in the Compose network (profile `load`), against the same image that production runs. Nothing is installed on the host.
- `npm run test:load` restarts the API with the rate limit lifted. All k6 requests come from one client address, and the default limit answers 429 to most of them. When the run ends, the script restarts the API with the default limit.
- The test does not run in CI. Shared CI runners give unstable timing, and a threshold there fails at random.

## Consequences

- Local results show relative behavior: the bottleneck, the effect of a change, the shape of the latency curve. They are not production capacity, because the API container has 1 CPU and MySQL runs on the same machine. [Operations](../operations.md#measured-capacity) records the local baseline.
- With the observability profile up, the Grafana dashboard shows the server side of a run: CPU, event loop lag, pool use and latency per route.
- The script creates its own products in `setup()` and deletes them in `teardown()`. A run that is stopped before its teardown leaves products with tokens that start with `LOAD-`.
