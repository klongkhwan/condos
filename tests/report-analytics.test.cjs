const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./load-ts.cjs');

const analytics = () => loadTs('lib/report-analytics.ts');

test('room performance sums records per room and computes yield from purchase price', () => {
  const { buildRoomPerformance } = analytics();
  const condos = [
    { id: 'a', name: 'A', room_number: '1', purchase_price: 1200000 },
    { id: 'b', name: 'B', room_number: '2' },
  ];
  const tenants = [
    { id: 't1', condo_id: 'a', full_name: 'X', monthly_rent: 10000, is_active: true },
    { id: 't0', condo_id: 'b', full_name: 'Old', monthly_rent: 9000, is_active: false },
  ];
  const income = [{ condo_id: 'a', amount: 10000 }, { condo_id: 'a', amount: 10000 }, { condo_id: 'b', amount: 500 }];
  const expense = [{ condo_id: 'a', amount: 2000 }];
  const [a, b] = buildRoomPerformance(condos, tenants, income, expense);
  assert.equal(a.net, 18000);
  assert.equal(a.grossYield, 10);
  assert.equal(a.netReturn, 1.5);
  assert.equal(b.tenantName, undefined);
  assert.equal(b.monthlyRent, 0);
  assert.equal(b.grossYield, undefined);
});

test('payment behavior counts on-time, late days and outstanding per tenant', () => {
  const { buildTenantPaymentBehavior } = analytics();
  const tenant = { full_name: 'X', is_active: true, condo: { name: 'A', room_number: '1' } };
  const rows = buildTenantPaymentBehavior([
    { tenant_id: 't', amount: 100, due_date: '2026-01-05', paid_date: '2026-01-04', status: 'paid', tenant },
    { tenant_id: 't', amount: 100, due_date: '2026-02-05', paid_date: '2026-02-08', status: 'paid', tenant },
    { tenant_id: 't', amount: 100, due_date: '2026-03-05', paid_date: '2026-03-10', status: 'paid', tenant },
    { tenant_id: 't', amount: 100, due_date: '2026-04-05', status: 'overdue', tenant },
  ]);
  assert.equal(rows.length, 1);
  const [r] = rows;
  assert.equal(r.paid, 3);
  assert.equal(r.onTime, 1);
  assert.equal(Math.round(r.onTimeRate), 33);
  assert.equal(r.avgLateDays, 4);
  assert.equal(r.maxLateDays, 5);
  assert.equal(r.outstanding, 100);
  assert.equal(r.roomLabel, 'A · 1');
});

test('csv escapes quotes, commas, newlines and neutralises spreadsheet formulas', () => {
  const { toCsv } = analytics();
  const csv = toCsv(['a', 'b'], [['x,y', 'say "hi"'], ['=SUM(A1)', -5], [null, 1.239]]);
  assert.equal(csv, 'a,b\r\n"x,y","say ""hi"""\r\n\'=SUM(A1),-5\r\n,1.24');
});
