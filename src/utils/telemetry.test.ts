import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STACK_STATE } from '../data/defaults.ts';
import {
  buildTelemetryReportJson,
  captureBrowserTelemetry,
  computeStackTelemetry,
} from './telemetry.ts';
import { detectPortConflicts } from './validation.ts';

test('computeStackTelemetry summarizes services, sources, vhosts, SSL, DNS, MySQL, and Node cleanly', () => {
  const conflicts = detectPortConflicts(
    DEFAULT_STACK_STATE.services,
    DEFAULT_STACK_STATE.nodeApps
  );
  const nowMs = Date.parse('2026-12-19T12:00:00Z');
  const summary = computeStackTelemetry(DEFAULT_STACK_STATE, conflicts, nowMs, 24_576);

  assert.equal(summary.services.total, 8);
  assert.equal(summary.services.running, 6);
  assert.equal(summary.services.sourceBreakdown.native, 5);
  assert.equal(summary.vhosts.total, DEFAULT_STACK_STATE.vhosts.length);
  assert.equal(summary.ssl.rootCaTrusted, true);
  assert.equal(summary.mysql.version, '9.7.4 LTS');
  assert.equal(summary.ci.workflowCount, 8);
  assert.ok(summary.services.memoryRanking.length === 8);
  assert.ok(summary.logs.length > 0);
  assert.ok(summary.logs.every((entry) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(entry.timestamp)));
  assert.equal(summary.ports.conflictCount, 0);
  assert.ok(summary.ports.allocations.every((a, i, arr) => i === 0 || arr[i - 1].port <= a.port));
});

test('computeStackTelemetry flags port conflicts, EOL runtimes, untrusted Root CA, and large storage', () => {
  const mutated = structuredClone(DEFAULT_STACK_STATE);
  // Force port collision between Nginx and Apache
  const apache = mutated.services.find((s) => s.id === 'apache');
  const node = mutated.services.find((s) => s.id === 'node');
  const mysql = mutated.services.find((s) => s.id === 'mysql');
  assert.ok(apache && node && mysql);
  apache.status = 'running';
  apache.port = 80;
  node.version = '20.20.2 (EOL)';
  mysql.version = '5.7.44 (EOL)';
  mutated.rootCa.trustedInSystemKeychain = false;
  mutated.mysqlSettings.bindAddress = '0.0.0.0';

  const conflicts = detectPortConflicts(mutated.services, mutated.nodeApps);
  const summary = computeStackTelemetry(
    mutated,
    conflicts,
    Date.parse('2026-12-19T12:00:00Z'),
    2_097_152
  );

  assert.ok(summary.alerts.some((a) => a.severity === 'critical' && a.id === 'port-80'));
  assert.ok(summary.alerts.some((a) => a.id === 'ssl-root-untrusted'));
  assert.ok(summary.alerts.some((a) => a.id === 'eol-node'));
  assert.ok(summary.alerts.some((a) => a.id === 'eol-mysql'));
  assert.ok(summary.alerts.some((a) => a.id === 'mysql-open-bind'));
  assert.ok(summary.alerts.some((a) => a.id === 'storage-large'));
  assert.equal(summary.alerts[0].severity, 'critical');
});

test('buildTelemetryReportJson redacts secret env keys and never leaks raw values', () => {
  const mutated = structuredClone(DEFAULT_STACK_STATE);
  mutated.nodeApps[0].envPairs.push({
    key: 'API_SECRET_TOKEN',
    value: 'super-secret-value-12345',
  });
  const summary = computeStackTelemetry(mutated, []);
  const browser = captureBrowserTelemetry(false);
  const json = buildTelemetryReportJson(mutated, summary, browser);

  assert.equal(json.includes('super-secret-value-12345'), false);
  const parsed = JSON.parse(json) as {
    schema: string;
    nodeEnvAudit: Array<{ envKeys: Array<{ key: string; redacted: boolean }> }>;
  };
  assert.equal(parsed.schema, 'sparkstackforge.telemetry.v1');
  const secretEntry = parsed.nodeEnvAudit[0].envKeys.find(
    (k) => k.key === 'API_SECRET_TOKEN'
  );
  assert.ok(secretEntry);
  assert.equal(secretEntry.redacted, true);
});
