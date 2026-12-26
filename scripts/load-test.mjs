import autocannon from 'autocannon';

const API_BASE = process.env.API_URL ?? 'http://localhost:3001/api/v1';
const DURATION_SECONDS = Number(process.env.LOAD_TEST_DURATION ?? 10);
const CONNECTIONS = Number(process.env.LOAD_TEST_CONNECTIONS ?? 25);
const P95_TARGET_MS = 200;

async function getDevAccessToken() {
  const res = await fetch(`${API_BASE}/auth/sso/dev-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'STUDENT' }),
  });
  if (!res.ok) {
    throw new Error(`Failed to obtain dev JWT token (${res.status}). Ensure NODE_ENV=development.`);
  }
  const json = await res.json();
  return json.accessToken;
}

function runBenchmark(name, url, token) {
  return new Promise((resolve, reject) => {
    const instance = autocannon(
      {
        url,
        connections: CONNECTIONS,
        duration: DURATION_SECONDS,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      (err, result) => {
        if (err) {
          reject(err);
          return;
        }
        const p50 = result.latency.p50;
        const p95 = result.latency.p97_5 ?? result.latency.p99;
        const p99 = result.latency.p99;
        console.log(`\n=== ${name} (${url}) ===`);
        console.log(`Requests/sec (avg): ${result.requests.average}`);
        console.log(`Errors / Timeouts:  ${result.errors} / ${result.timeouts}`);
        console.log(`Non-2xx responses:  ${result.non2xx}`);
        console.log(`Latency p50 / p95~ / p99: ${p50}ms / ${p95}ms / ${p99}ms`);
        resolve({ name, p95, errors: result.errors, non2xx: result.non2xx });
      },
    );
    autocannon.track(instance, { renderProgressBar: false });
  });
}

async function main() {
  const token = await getDevAccessToken();
  const results = [];
  results.push(await runBenchmark('GET /posts (Faceted Feed)', `${API_BASE}/posts`, token));
  results.push(await runBenchmark('GET /drives (Eligibility)', `${API_BASE}/drives`, token));

  const failed = results.filter((r) => r.p95 >= P95_TARGET_MS || r.errors > 0 || r.non2xx > 0);
  if (failed.length > 0) {
    console.error(`\n[FAIL] Load test breached NFR-PERF-01 (< ${P95_TARGET_MS}ms p95) or had errors.`);
    process.exit(1);
  }
  console.log(`\n[PASS] All endpoints met NFR-PERF-01 (< ${P95_TARGET_MS}ms p95) with zero errors.`);
}

main().catch((err) => {
  console.error('[load-test] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
