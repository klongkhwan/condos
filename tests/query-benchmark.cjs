const { performance } = require('node:perf_hooks');
const { loadTs, mockDatabase } = require('./load-ts.cjs');

async function run() {
  const results = {};
  for (const name of ['fetchTenants', 'fetchPayments', 'fetchFinancialRecords']) {
    const times = [];
    let requests = 0;
    let writes = 0;
    for (let i = 0; i < 10; i++) {
      const db = mockDatabase({ delay: 20, rows: { condos: [{ id: 'condo-1', user_id: 'user-1' }] } });
      const mocks = { '@/lib/supabase': { supabase: db.client }, './supabase': { supabase: db.client }, '@tanstack/react-query': {} };
      mocks['../database'] = loadTs('lib/database.ts', mocks);
      const queries = loadTs('lib/hooks/use-queries.ts', mocks, `export { ${name} };`);
      const start = performance.now();
      await queries[name]('user-1');
      times.push(performance.now() - start);
      requests = db.calls.length;
      writes = db.calls.filter(c => c.operations.some(op => ['update', 'insert', 'delete'].includes(op[0]))).length;
    }
    times.sort((a, b) => a - b);
    results[name] = { medianMs: Number(((times[4] + times[5]) / 2).toFixed(1)), requests, writes };
  }
  console.log(JSON.stringify({ conditions: '10 runs, 20ms simulated latency per request, same empty result set and one condo', results }, null, 2));
}
run().catch(error => { console.error(error); process.exitCode = 1; });
