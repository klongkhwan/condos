const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarize, makeFixture, aggregate } = require('./performance.cjs');

test('performance summaries report median and spread without treating missing samples as zero', () => {
  assert.deepEqual(summarize([9, 1, 5, 3]), { median: 4, min: 1, max: 9, samples: 4 });
  assert.equal(summarize([NaN, undefined]), null);
});

test('performance fixtures preserve joins and requested row counts at each scale', () => {
  for (const count of [0, 100, 1000]) {
    const fixture = makeFixture(count);
    for (const table of ['rent_payments', 'income_records', 'expense_records']) assert.equal(fixture[table].length, count);
    for (const payment of fixture.rent_payments) {
      assert.equal(payment.tenant.id, payment.tenant_id);
      assert.equal(payment.tenant.condo.id, payment.tenant.condo_id);
    }
    assert.equal(fixture.rent_payments.filter(p => p.status === 'paid').length, Math.floor((count + 1) / 3));
  }
});

test('browser summaries keep missing paint metrics unavailable and exclude preflight from database reads', () => {
  const row = { device: 'desktop', dataset: 'real', route: 'rent', mode: 'warm', usableMs: 10, scriptingMs: 2, layoutMs: 1, heapBytes: 100,
    timings: { lcp: null, paint: [], cls: 0, longTasks: [], events: [] }, actions: [],
    network: [{ method: 'OPTIONS', path: '/rest/v1/tenants', bytes: 10 }, { method: 'GET', path: '/rest/v1/tenants', bytes: 20 }] };
  const summary = aggregate([row])['desktop/real/rent/warm'];
  assert.equal(summary.lcpMs, null);
  assert.equal(summary.fcpMs, null);
  assert.equal(summary.maxEventDurationMs, null);
  assert.equal(summary.databaseReads.median, 1);
  assert.equal(summary.bytes.median, 30);
});
