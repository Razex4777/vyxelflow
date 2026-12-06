import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

// ── Target configuration ──────────────────────────────────────────────────────
// The Supabase URL MUST be provided explicitly — no hardcoded production fallback,
// so a misconfigured environment fails fast instead of silently probing prod.
const rawProjectUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
if (!rawProjectUrl) {
  throw new Error(
    'SUPABASE_URL (or VITE_SUPABASE_URL) is required to run test:soul — refusing to run against an implicit target.',
  );
}
const projectUrl = rawProjectUrl.replace(/\/+$/, ''); // normalize trailing slashes
const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const rawWorkerUrl = process.env.SOUL_WORKER_URL;
const workerUrl = rawWorkerUrl ? rawWorkerUrl.replace(/\/+$/, '') : undefined;
const functionUrl = `${projectUrl}/functions/v1/anticipatory-soul`;

// ── Strict vs local mode ──────────────────────────────────────────────────────
// In strict mode (CI / production verification) the anon- and worker-gated tests
// MUST run: a missing required check is a failure, not a silent skip. Only an
// explicit local mode is permitted to skip them.
const LOCAL = process.env.SOUL_TEST_LOCAL === '1';
const STRICT = process.env.SOUL_TEST_STRICT === '1' || (!LOCAL && !!process.env.CI);

// Each anon-write probe must be SCHEMA-VALID for its table. A payload naming a
// column the table does not have is rejected by PostgREST (400 PGRST204) before
// RLS is ever consulted — which looks like a rejection but proves nothing about
// authorization. These rows satisfy every NOT NULL column without a default, so
// the only thing that can stop them is the policy under test.
const OUTCOME_TABLES = [
  {
    name: 'soul_strategy_outcomes',
    probeRow: { page_id: 'integration-test', user_sender_id: 'integration-test', strategy_key: 'guidance' },
  },
  {
    name: 'proactive_contact_ledger',
    probeRow: { page_id: 'integration-test', user_sender_id: 'integration-test', protocol_type: 'anticipatory_soul' },
  },
  {
    name: 'soul_run_heartbeats',
    probeRow: { source: 'integration-test', status: 'completed' },
  },
];

async function responseBody(response) {
  const text = await response.text();
  try { return JSON.parse(text); } catch { return text; }
}

/** Guard a check that needs `env`. In strict mode a missing value fails the test. */
function requireOrSkip(value, name) {
  if (value) return { skip: false };
  if (STRICT) {
    assert.fail(`${name} is required in strict mode (SOUL_TEST_STRICT / CI) but was not configured`);
  }
  return { skip: `${name} not configured (set SOUL_TEST_LOCAL=1 to allow skipping)` };
}

/** Confirm a table/RPC is deployed using the privileged service-role client. */
async function privilegedExists(path) {
  const response = await fetch(`${projectUrl}/rest/v1/${path}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  return response.status;
}

test('V3 migration contains the safety-critical database primitives', async () => {
  const sql = await readFile('supabase/migrations/20260711143000_anticipatory_soul_v3.sql', 'utf8');
  for (const expected of [
    'claim_anticipatory_soul_candidates', 'for update skip locked',
    'proactive_contact_ledger', 'soul_strategy_outcomes', 'soul_run_heartbeats',
  ]) assert.match(sql.toLowerCase(), new RegExp(expected.replaceAll(' ', '\\s+')));
});

test('Supabase Soul function exposes V3 health without running the protocol', async () => {
  const response = await fetch(functionUrl);
  const body = await responseBody(response);
  assert.equal(response.status, 200);
  assert.equal(body.status, 'healthy');
  assert.equal(body.service, 'anticipatory-soul-v3');
});

test('Supabase Soul function rejects a forged scheduler secret', async () => {
  const response = await fetch(functionUrl, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-cron-secret': 'integration-test-invalid-secret' }, body: '{}',
  });
  assert.equal(response.status, 401);
});

test('RLS blocks anonymous access to outcome tables while owners retain access', async (t) => {
  const gate = requireOrSkip(anonKey, 'VITE_SUPABASE_ANON_KEY');
  if (gate.skip) return t.skip(gate.skip);
  const svcGate = requireOrSkip(serviceKey, 'SUPABASE_SERVICE_ROLE_KEY');
  if (svcGate.skip) return t.skip(svcGate.skip);

  for (const { name: table, probeRow } of OUTCOME_TABLES) {
    // Privileged existence + accessibility: the table must exist for an authorized client.
    const svcStatus = await privilegedExists(`${table}?select=id&limit=1`);
    assert.equal(svcStatus, 200, `${table} must be readable by the service role (got ${svcStatus})`);

    // Anonymous READ: RLS must return zero rows (200 with an empty set), never data.
    const readResponse = await fetch(`${projectUrl}/rest/v1/${table}?select=id&limit=5`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    });
    if (readResponse.status === 200) {
      const rows = await readResponse.json();
      assert.ok(Array.isArray(rows) && rows.length === 0, `${table}: anon read must be empty under RLS, got ${JSON.stringify(rows).slice(0, 200)}`);
    } else {
      assert.ok([401, 403].includes(readResponse.status), `${table}: anon read should be empty or denied, got ${readResponse.status}`);
    }

    // Anonymous WRITE: RLS must reject the insert outright.
    const writeResponse = await fetch(`${projectUrl}/rest/v1/${table}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'content-type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(probeRow),
    });
    const writeBody = await responseBody(writeResponse);

    // A schema/validation rejection is NOT a security result: it means the probe
    // never reached the policy. Surface it as a broken test rather than banking
    // it as proof that RLS denied the write.
    const code = typeof writeBody === 'object' && writeBody ? writeBody.code : undefined;
    assert.ok(
      !['PGRST204', 'PGRST102'].includes(code) && writeResponse.status !== 400,
      `${table}: anon write probe was rejected for schema reasons, so RLS was never exercised — fix probeRow. Got ${writeResponse.status}: ${JSON.stringify(writeBody).slice(0, 200)}`,
    );
    assert.ok(
      [401, 403].includes(writeResponse.status),
      `${table}: anon write must be rejected, got ${writeResponse.status}: ${JSON.stringify(writeBody).slice(0, 200)}`,
    );
  }
});

test('atomic claim RPC is deployed and denied to anonymous clients', async (t) => {
  const gate = requireOrSkip(anonKey, 'VITE_SUPABASE_ANON_KEY');
  if (gate.skip) return t.skip(gate.skip);
  const svcGate = requireOrSkip(serviceKey, 'SUPABASE_SERVICE_ROLE_KEY');
  if (svcGate.skip) return t.skip(svcGate.skip);

  // First prove the RPC EXISTS (privileged POST). A 404 here would mean the
  // migration never deployed — a real failure, not an authorization result — so
  // we must not let the anon test treat 404 as "denied".
  const args = { p_page_id: 'integration-test', p_wait_hours: 1, p_max_followups: 1, p_limit: 1, p_lease_minutes: 1 };
  const privileged = await fetch(`${projectUrl}/rest/v1/rpc/claim_anticipatory_soul_candidates`, {
    method: 'POST',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  assert.notEqual(privileged.status, 404, 'claim_anticipatory_soul_candidates is not deployed (service-role call returned 404)');
  assert.ok(privileged.status < 500, `privileged RPC call errored unexpectedly: ${privileged.status}: ${await privileged.text()}`);

  // Now assert the anon call is rejected by function-level grants (401/403 only —
  // NOT 404, which would silently mask an undeployed RPC).
  const anon = await fetch(`${projectUrl}/rest/v1/rpc/claim_anticipatory_soul_candidates`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  assert.ok([401, 403].includes(anon.status), `anon RPC call must be denied (401/403), got ${anon.status}: ${await anon.text()}`);
});

test('Cloudflare scheduler health and auth are locked down', async (t) => {
  const gate = requireOrSkip(workerUrl, 'SOUL_WORKER_URL');
  if (gate.skip) return t.skip(gate.skip);
  const health = await fetch(`${workerUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).service, 'vyxel-edge-anticipatory-soul');
  const forged = await fetch(workerUrl, { method: 'POST', headers: { Authorization: 'Bearer integration-test-invalid-secret' } });
  assert.equal(forged.status, 401);
});
