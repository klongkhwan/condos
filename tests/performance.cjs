// Production-browser profiling; all saved sessions and traces stay in .performance/.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const crypto = require('node:crypto');

function summarize(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return { median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2, min: sorted[0], max: sorted.at(-1), samples: sorted.length };
}

function makeFixture(count) {
  // shortcut: fixtures use 2026 reporting dates; regenerate both phases when testing another reporting year.
  const stamp = '2026-10-01T00:00:00Z';
  const condos = Array.from({ length: 5 }, (_, i) => ({ id: `condo-${i}`, name: `Performance Condo ${i}`, room_number: String(i + 1), is_active: true, created_at: stamp }));
  const tenants = condos.map((condo, i) => ({ id: `tenant-${i}`, condo_id: condo.id, full_name: `Synthetic Tenant ${i}`, monthly_rent: 5000, rental_start: '2026-01-01', rental_end: '2027-12-31', is_active: true, status: 'active', created_at: stamp, condo }));
  const rent_payments = Array.from({ length: count }, (_, i) => ({ id: `payment-${i}`, tenant_id: tenants[i % 5].id, tenant: tenants[i % 5], amount: 5000 + i, due_date: i % 3 === 0 ? '2099-01-01' : '2026-09-01', status: i % 3 === 1 ? 'paid' : 'unpaid', paid_date: i % 3 === 1 ? '2026-09-01' : null, notes: `Synthetic payment ${i}`, created_at: stamp }));
  const records = kind => Array.from({ length: count }, (_, i) => ({ id: `${kind}-${i}`, condo_id: condos[i % 5].id, condo: condos[i % 5], tenant_id: tenants[i % 5].id, tenant: tenants[i % 5], type: kind === 'income' ? 'ค่าเช่า' : 'ซ่อมบำรุง', category: kind === 'income' ? 'ค่าเช่า' : 'ซ่อมบำรุง', amount: kind === 'income' ? 5000 + i : 500 + i, date: `2026-${String(5 + i % 6).padStart(2, '0')}-01`, created_at: stamp }));
  return { condos, tenants, rent_payments, income_records: records('income'), expense_records: records('expense'), documents: [], notification_summaries: [] };
}

const routes = { login: 'ระบบจัดการคอนโด', dashboard: 'แดชบอร์ด', rent: 'จัดการค่าเช่า', financials: 'การเงิน', reports: 'รายงานและสถิติ' };
const viewports = { desktop: { width: 1280, height: 900 }, mobile: { width: 375, height: 812 } };
const outputRoot = path.resolve('.performance');
const authFile = path.join(outputRoot, 'auth.json');
const readinessVersion = 'animation-frame-v2';

function aggregate(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = [row.device, row.dataset, row.route, row.mode].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return Object.fromEntries([...groups].map(([key, samples]) => {
    const metric = pick => summarize(samples.map(pick));
    const actions = [...new Set(samples.flatMap(row => row.actions.map(action => action.name)))];
    return [key, {
      usableMs: metric(row => row.usableMs), scriptingMs: metric(row => row.scriptingMs), layoutMs: metric(row => row.layoutMs), heapBytes: metric(row => row.heapBytes),
      lcpMs: metric(row => row.timings.lcp), fcpMs: metric(row => row.timings.paint.find(e => e.name === 'first-contentful-paint')?.ms), cls: metric(row => row.timings.cls),
      longTaskMs: metric(row => row.timings.longTasks.reduce((sum, task) => sum + task.durationMs, 0)),
      requestCount: metric(row => row.network.length), bytes: metric(row => row.network.reduce((sum, r) => sum + r.bytes, 0)),
      jsBytes: metric(row => row.network.filter(r => r.type === 'Script').reduce((sum, r) => sum + r.bytes, 0)),
      databaseReads: metric(row => row.network.filter(r => r.method === 'GET' && r.path.startsWith('/rest/v1/')).length),
      // Action wall time includes automation; Event Timing is a separate lab measure, never field INP.
      maxEventDurationMs: metric(row => row.timings.events.length ? Math.max(...row.timings.events.map(e => e.durationMs)) : NaN),
      actions: Object.fromEntries(actions.map(name => [name, metric(row => row.actions.find(action => action.name === name)?.actionToPaintMs)])),
    }];
  }));
}

function report(phases) {
  const [beforeName, afterName] = phases.split(',');
  assert.ok(beforeName && afterName && /^[a-z0-9-]+$/.test(beforeName) && /^[a-z0-9-]+$/.test(afterName));
  const read = phase => JSON.parse(fs.readFileSync(path.join(outputRoot, phase, 'browser.json')));
  const before = read(beforeName), after = read(afterName);
  for (const key of ['browser', 'node', 'cpuThrottling', 'networkThrottling', 'syntheticLatencyMs', 'fixtureDate', 'runs', 'readiness']) assert.deepEqual(after.environment[key], before.environment[key], `Mismatched measurement setting: ${key}`);
  const baseline = aggregate(before.results), candidate = aggregate(after.results);
  assert.deepEqual(Object.keys(baseline).sort(), Object.keys(candidate).sort(), 'Measurement matrices must match');
  const comparisons = {};
  for (const key of Object.keys(baseline)) {
    assert.equal(baseline[key].usableMs.samples, before.environment.runs, `Incomplete baseline ${key}`);
    assert.equal(candidate[key].usableMs.samples, after.environment.runs, `Incomplete candidate ${key}`);
    comparisons[key] = { before: baseline[key], after: candidate[key] };
  }
  const result = { beforeEnvironment: before.environment, afterEnvironment: after.environment, comparisons };
  const filename = path.join(outputRoot, `${beforeName}-${afterName}.json`);
  fs.writeFileSync(filename, JSON.stringify(result, null, 2));
  for (const [scenario, values] of Object.entries(comparisons).filter(([key]) => key.endsWith('/cold'))) console.log(JSON.stringify({ scenario, usableMs: [values.before.usableMs.median, values.after.usableMs.median], scriptingMs: [values.before.scriptingMs.median, values.after.scriptingMs.median], jsBytes: [values.before.jsBytes.median, values.after.jsBytes.median], requests: [values.before.requestCount.median, values.after.requestCount.median] }));
  console.log(`Full medians and ranges: ${filename}`);
}

async function cpuBenchmark(output, runs) {
  const { loadTs } = require('./load-ts.cjs');
  const results = [];
  for (const count of [0, 100, 1000]) {
    const rows = makeFixture(count).rent_payments;
    const operations = [];
    const client = { from() {
      let page = rows;
      const query = new Proxy({}, { get(_, method) {
        if (method === 'then') return resolve => Promise.resolve({ data: page, error: null }).then(resolve);
        return (...args) => { operations.push([method, ...args]); if (method === 'range') page = rows.slice(args[0], args[1] + 1); return query; };
      } });
      return query;
    } };
    const mocks = { '@/lib/supabase': { supabase: client }, '@tanstack/react-query': {}, '../database': {} };
    const { fetchPayments } = loadTs('lib/hooks/use-queries.ts', mocks, 'export { fetchPayments };');
    const samples = [];
    for (let i = -3; i < runs; i++) {
      const start = performance.now();
      const actual = await fetchPayments('synthetic-owner');
      const ms = performance.now() - start;
      assert.equal(actual.length, count);
      assert.equal(actual.filter(p => p.status === 'paid').length, rows.filter(p => p.status === 'paid').length);
      if (i >= 0) samples.push(ms);
    }
    assert.ok(operations.every(([op]) => !['insert', 'update', 'delete'].includes(op)));
    results.push({ count, elapsedMs: summarize(samples), samples });
  }
  const result = { conditions: 'Real fetchPayments source, synthetic response resolved as a microtask, no network or timers; 3 warmups', node: process.version, sourceHash: crypto.createHash('sha256').update(fs.readFileSync('lib/hooks/use-queries.ts')).digest('hex'), results };
  fs.writeFileSync(path.join(output, 'cpu.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}

function observe() {
  window.__perf = { lcp: null, cls: 0, longTasks: [], events: [] };
  for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask', 'event']) {
    try {
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          if (type === 'largest-contentful-paint') window.__perf.lcp = e.startTime;
          if (type === 'layout-shift' && !e.hadRecentInput) window.__perf.cls += e.value;
          if (type === 'longtask') window.__perf.longTasks.push({ startMs: e.startTime, durationMs: e.duration });
          if (type === 'event' && e.interactionId) window.__perf.events.push({ name: e.name, durationMs: e.duration, interactionId: e.interactionId });
        }
      }).observe({ type, buffered: true, ...(type === 'event' ? { durationThreshold: 16 } : {}) });
    } catch {}
  }
}

async function ready(page, route) {
  // Poll on animation frames: locator retry backoff can add hundreds of ms.
  await page.waitForFunction(heading =>
    [...document.querySelectorAll('h1, h2, [role="heading"]')].some(node =>
      node.textContent.replace(/\s+/g, ' ').trim() === heading && node.checkVisibility({ visibilityProperty: true })) &&
    !document.querySelector('.animate-pulse'), routes[route]);
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
  const alerts = await page.getByRole('alert').evaluateAll(nodes => nodes.filter(n => n.id !== '__next-route-announcer__').map(n => n.textContent.trim()).filter(Boolean));
  assert.deepEqual(alerts, [], `Unexpected error on ${route}`);
}

async function navigate(page, route, mobile) {
  if (mobile) await page.getByRole('button', { name: 'เปิดเมนู', exact: true }).click();
  await page.locator(`nav a[href="/${route}"]:visible`).first().click();
  await ready(page, route);
}

async function interaction(page, name, action) {
  const before = await page.evaluate(() => performance.now());
  await action();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return { name, actionToPaintMs: (await page.evaluate(() => performance.now())) - before };
}

async function interactions(page, route, hasData) {
  const results = [];
  if (route === 'login') {
    results.push(await interaction(page, 'password-toggle', () => page.getByRole('button', { name: /แสดงรหัสผ่าน/ }).click()));
  } else if (route === 'dashboard') {
    results.push(await interaction(page, 'paid-tab', () => page.getByRole('button', { name: /^ชำระแล้ว/ }).click()));
    results.push(await interaction(page, 'outstanding-tab', () => page.getByRole('button', { name: /^ค้างชำระ/ }).click()));
  } else if (route === 'rent' || route === 'financials') {
    const select = page.locator(route === 'rent' ? '#rent-filter-status' : '#financials-filter-month');
    if (await select.count()) {
      results.push(await interaction(page, 'filter', () => select.selectOption(route === 'rent' ? 'paid' : '10')));
      await select.selectOption(route === 'rent' ? 'all' : '');
    }
    const next = page.getByRole('button', { name: 'หน้าถัดไป', exact: true }).first();
    if (hasData && await next.count() && await next.isEnabled()) results.push(await interaction(page, 'pagination', () => next.click()));
    results.push(await interaction(page, 'form-open', async () => { await page.getByRole('button', { name: /^(เพิ่มรายการค่าเช่า|เพิ่มรายการ|เพิ่ม)$/ }).first().click(); await page.getByRole('dialog').waitFor(); }));
    results.push(await interaction(page, 'form-close', async () => { await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' }); }));
  } else if (route === 'reports') {
    results.push(await interaction(page, 'month-filter', () => page.locator('#reports-f2').selectOption('10')));
    await page.locator('#reports-f2').selectOption('all');
    const tabs = page.getByRole('tab');
    if (await tabs.count() > 1) results.push(await interaction(page, 'report-tab', () => tabs.nth(1).click()));
  }
  return results;
}

async function stopTrace(cdp, filename) {
  const finished = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream } = await finished;
  const file = fs.openSync(filename, 'w');
  try {
    let eof = false;
    while (!eof) { const part = await cdp.send('IO.read', { handle: stream }); fs.writeSync(file, part.base64Encoded ? Buffer.from(part.data, 'base64') : part.data); eof = part.eof; }
  } finally { fs.closeSync(file); await cdp.send('IO.close', { handle: stream }); }
}

async function run() {
  const args = Object.fromEntries(process.argv.slice(2).map(arg => { const [key, ...value] = arg.replace(/^--/, '').split('='); return [key, value.length ? value.join('=') : true]; }));
  const phase = args.phase || 'before';
  assert.match(phase, /^[a-z0-9-]+$/);
  const output = path.join(outputRoot, phase);
  fs.mkdirSync(output, { recursive: true });
  const runs = Number(args.runs || 10);
  assert.ok(Number.isInteger(runs) && runs > 0);
  if (args.report) return report(args.report);
  if (args.cpu) return cpuBenchmark(output, runs);
  const { chromium } = require('playwright');
  const base = args.base || 'http://127.0.0.1:3100';
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'Only local profiling is supported');
  const browser = await chromium.launch({ headless: !args.login });
  try {
    if (args.login) {
      const context = await browser.newContext({ viewport: viewports.desktop });
      const page = await context.newPage();
      await page.goto(`${base}/login`);
      console.log('Sign in to the test account in Chromium; waiting up to 10 minutes.');
      await page.waitForURL('**/dashboard', { timeout: 600000 });
      await ready(page, 'dashboard');
      await context.storageState({ path: authFile });
      console.log('Saved test session in ignored .performance/auth.json');
      return;
    }
    if (args['verify-readiness']) {
      const page = await browser.newPage();
      const lags = [];
      for (let i = 0; i < 3; i++) {
        await page.setContent('<h1></h1>');
        await page.evaluate(() => setTimeout(() => {
          document.querySelector('h1').textContent = 'จัดการค่าเช่า';
          window.__headingAppeared = performance.now();
        }, 350));
        await ready(page, 'rent');
        lags.push(await page.evaluate(() => performance.now() - window.__headingAppeared));
      }
      assert.ok(Math.max(...lags) < 200, `Readiness polling added excessive delay: ${lags}`);
      console.log(`PASS: readiness observed within ${Math.max(...lags).toFixed(1)}ms of delayed content, including two paint frames.`);
      return;
    }
    assert.ok(fs.existsSync(authFile), 'Run with --login first');
    if (args['verify-chart-layout']) {
      const chunks = '.next/static/chunks';
      const chartFiles = new Set(fs.readdirSync(chunks).filter(name => name.endsWith('.js') && fs.readFileSync(path.join(chunks, name), 'utf8').includes('recharts-wrapper')));
      assert.ok(chartFiles.size, 'Expected chart library in production output');
      const context = await browser.newContext({ viewport: viewports.mobile, storageState: authFile, reducedMotion: 'reduce' });
      const fixture = makeFixture(100);
      let release, markBlocked;
      const gate = new Promise(resolve => { release = resolve; });
      const blocked = new Promise(resolve => { markBlocked = resolve; });
      await context.route('**/*', async intercepted => {
        const url = new URL(intercepted.request().url()), table = url.pathname.split('/').pop();
        if (chartFiles.has(table)) { markBlocked(); await gate; return intercepted.continue(); }
        if (url.pathname.startsWith('/rest/v1/') && Object.hasOwn(fixture, table)) return intercepted.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture[table]) });
        return intercepted.continue();
      });
      const page = await context.newPage();
      await page.goto(`${base}/reports`);
      let timer;
      try {
        await Promise.race([blocked, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Chart download did not start')), 15000); })]);
      } finally { clearTimeout(timer); }
      await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
      const heading = page.getByRole('heading', { name: 'รายจ่ายตามหมวดหมู่', exact: true });
      const before = await heading.boundingBox();
      release();
      await ready(page, 'reports');
      const after = await heading.boundingBox();
      assert.ok(Math.abs(after.y - before.y) < 1, `Lazy chart resolution moved the next mobile panel by ${after.y - before.y}px`);
      console.log('PASS: a delayed chart chunk preserves the full mobile chart/legend footprint.');
      await context.close();
      return;
    }
    if (args['verify-charts']) {
      const chunks = '.next/static/chunks';
      const chartFiles = new Set(fs.readdirSync(chunks).filter(name => name.endsWith('.js') && fs.readFileSync(path.join(chunks, name), 'utf8').includes('recharts-wrapper')));
      assert.ok(chartFiles.size, 'Expected chart library in the production output');
      for (const count of [0, 100]) for (const route of ['dashboard', 'reports']) {
        const fixture = makeFixture(count);
        const context = await browser.newContext({ viewport: viewports.desktop, storageState: authFile, reducedMotion: 'reduce' });
        await context.route('**/rest/v1/*', async intercepted => {
          const table = new URL(intercepted.request().url()).pathname.split('/').pop();
          if (!Object.hasOwn(fixture, table)) return intercepted.continue();
          await intercepted.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture[table]) });
        });
        const page = await context.newPage();
        const loaded = new Set();
        page.on('request', request => { const name = new URL(request.url()).pathname.split('/').pop(); if (chartFiles.has(name)) loaded.add(name); });
        await page.goto(`${base}/${route}`);
        await ready(page, route);
        await page.waitForLoadState('networkidle');
        if (!count) assert.equal(loaded.size, 0, `${route} must not load chart code for an empty response`);
        else {
          assert.equal(loaded.size, 1, `${route} must load one shared chart dependency graph`);
          assert.equal(await page.locator('.recharts-wrapper').count(), route === 'dashboard' ? 2 : 4, `${route} charts must all render`);
        }
        await context.close();
      }
      console.log('PASS: empty dashboard/reports skip chart code; populated responses load and render charts.');
      return;
    }
    if (args['settled-network']) {
      const results = [];
      for (const device of String(args.viewports || 'desktop,mobile').split(',')) {
        for (const route of ['dashboard', 'rent', 'financials', 'reports']) {
          for (let repeat = 0; repeat < runs; repeat++) {
            const context = await browser.newContext({ viewport: viewports[device], storageState: authFile, timezoneId: 'Asia/Bangkok', reducedMotion: 'reduce' });
            const page = await context.newPage();
            const cdp = await context.newCDPSession(page);
            await cdp.send('Network.enable');
            const requests = new Map(), network = [];
            cdp.on('Network.requestWillBeSent', e => { if (/^https?:/.test(e.request.url)) requests.set(e.requestId, { path: new URL(e.request.url).pathname, method: e.request.method, type: e.type }); });
            cdp.on('Network.loadingFinished', e => { if (requests.has(e.requestId)) network.push({ ...requests.get(e.requestId), bytes: e.encodedDataLength }); });
            await page.goto(`${base}/${route}`);
            await ready(page, route);
            await page.waitForLoadState('networkidle');
            results.push({ device, route, repeat, network });
            fs.writeFileSync(path.join(output, 'settled-network.json'), JSON.stringify({ browser: browser.version(), runs, conditions: 'Fresh context, real test account, no request interception, unthrottled; initial navigation through networkidle (500ms quiet), no interactions', results }, null, 2));
            await context.close();
          }
          console.log(`${phase}: settled network ${device}/${route} completed (${runs} runs)`);
        }
      }
      return;
    }
    if (args.navigation) {
      const results = [];
      for (const device of String(args.viewports || 'desktop,mobile').split(',')) {
        for (const [from, to] of [['dashboard', 'rent'], ['rent', 'financials'], ['rent', 'reports']]) {
          for (let repeat = 0; repeat < runs; repeat++) {
            const context = await browser.newContext({ viewport: viewports[device], storageState: authFile, timezoneId: 'Asia/Bangkok', reducedMotion: 'reduce' });
            const page = await context.newPage();
            await page.goto(`${base}/${from}`);
            await ready(page, from);
            await page.waitForLoadState('networkidle');
            const start = performance.now();
            await navigate(page, to, device === 'mobile');
            results.push({ device, from, to, repeat, elapsedMs: performance.now() - start });
            fs.writeFileSync(path.join(output, 'navigation.json'), JSON.stringify({ browser: browser.version(), runs, conditions: 'First sidebar transition after source page and automatic prefetch settle; real test account; unthrottled', results }, null, 2));
            await context.close();
          }
          console.log(`${phase}: first navigation ${device}/${from}->${to} completed (${runs} runs)`);
        }
      }
      return;
    }
    if (args['verify-layout']) {
      const context = await browser.newContext({ viewport: viewports.desktop, storageState: authFile });
      const fixture = makeFixture(100);
      let releaseCondos;
      const condosReady = new Promise(resolve => { releaseCondos = resolve; });
      await context.route('**/rest/v1/*', async intercepted => {
        const table = new URL(intercepted.request().url()).pathname.split('/').pop();
        if (!Object.hasOwn(fixture, table)) return intercepted.continue();
        if (table === 'condos') await condosReady;
        await intercepted.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture[table]) });
      });
      const page = await context.newPage();
      await page.goto(`${base}/rent`);
      await page.waitForFunction(() => document.querySelectorAll('tbody tr').length > 0);
      await page.evaluate(() => document.fonts.ready);
      const before = await page.locator('#rent-filter-condo').boundingBox();
      const statusBefore = await page.locator('#rent-filter-status').boundingBox();
      releaseCondos();
      await page.locator('#rent-filter-condo option').nth(1).waitFor({ state: 'attached' });
      const after = await page.locator('#rent-filter-condo').boundingBox();
      const statusAfter = await page.locator('#rent-filter-status').boundingBox();
      assert.equal(after.width, before.width, 'Loading condo options must not resize the filter');
      assert.equal(statusAfter.y, statusBefore.y, 'Loading condo options must not move other filters');
      console.log('PASS: condo response does not resize the rent filter or move its neighbors.');
      await context.close();
      return;
    }
    const results = [];
    const environment = { browser: browser.version(), node: process.version, platform: process.platform, cpuThrottling: 1, networkThrottling: 'none; local production server', syntheticLatencyMs: 20, fixtureDate: '2026-10-01', runs, readiness: readinessVersion, buildId: fs.readFileSync('.next/BUILD_ID', 'utf8').trim() };
    const write = () => fs.writeFileSync(path.join(output, 'browser.json'), JSON.stringify({ environment, results }, null, 2));
    for (const device of String(args.viewports || 'desktop,mobile').split(',')) {
      assert.ok(viewports[device]);
      for (const dataset of String(args.datasets || 'real,100,1000').split(',')) {
        assert.ok(dataset === 'real' || ['100', '1000'].includes(dataset));
        const fixture = dataset === 'real' ? null : makeFixture(Number(dataset));
        for (const route of Object.keys(routes).filter(route => (!args.only || String(args.only).split(',').includes(route)) && (route !== 'login' || dataset === 'real'))) {
          for (let repeat = 0; repeat < runs; repeat++) {
            const context = await browser.newContext({ viewport: viewports[device], timezoneId: 'Asia/Bangkok', locale: 'th-TH', storageState: route === 'login' ? undefined : authFile, reducedMotion: 'reduce' });
            await context.addInitScript(observe);
            const blocked = [];
            await context.route('**/*', async intercepted => {
              const request = intercepted.request(), url = new URL(request.url());
              if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
                if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') return intercepted.continue();
                blocked.push({ method: request.method(), path: url.pathname }); return intercepted.abort();
              }
              if (fixture && url.pathname.startsWith('/rest/v1/') && url.pathname !== '/rest/v1/users') {
                const table = url.pathname.split('/').pop();
                assert.ok(Object.hasOwn(fixture, table), `Unhandled fixture table ${table}`);
                await new Promise(resolve => setTimeout(resolve, 20));
                return intercepted.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture[table]) });
              }
              await intercepted.continue();
            });
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            const cdp = await context.newCDPSession(page);
            await cdp.send('Performance.enable');
            await cdp.send('Network.enable');
            // Route interception disables the HTTP cache; explicitly restore it for comparable warm revisits.
            await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
            const network = [], requests = new Map();
            cdp.on('Network.requestWillBeSent', e => { if (/^https?:/.test(e.request.url)) requests.set(e.requestId, { path: new URL(e.request.url).pathname, method: e.request.method, type: e.type, start: e.timestamp }); });
            cdp.on('Network.responseReceived', e => { const row = requests.get(e.requestId); if (row) { row.status = e.response.status; row.responseMs = (e.timestamp - row.start) * 1000; row.cache = !!(e.response.fromDiskCache || e.response.fromServiceWorker); } });
            cdp.on('Network.loadingFinished', e => { const row = requests.get(e.requestId); if (row) network.push({ ...row, durationMs: (e.timestamp - row.start) * 1000, bytes: e.encodedDataLength }); });
            const trace = repeat === 0;
            if (trace) await cdp.send('Tracing.start', { categories: 'devtools.timeline,v8.execute,blink.user_timing,loading', transferMode: 'ReturnAsStream' });
            for (const mode of ['cold', 'warm']) {
              if (mode === 'warm') {
                if (route === 'login') await page.getByRole('link', { name: 'สมัครสมาชิก', exact: true }).click();
                else await navigate(page, route === 'dashboard' ? 'rent' : 'dashboard', device === 'mobile');
                await page.evaluate(() => { window.__perf = { lcp: null, cls: 0, longTasks: [], events: [] }; });
              }
              const start = performance.now(), networkStart = network.length;
              const metricStart = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
              if (mode === 'cold') { await page.goto(`${base}/${route}`); await ready(page, route); }
              else if (route === 'login') { await page.getByRole('link', { name: 'เข้าสู่ระบบ', exact: true }).click(); await ready(page, route); }
              else await navigate(page, route, device === 'mobile');
              const usableMs = performance.now() - start;
              const metricEnd = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
              const timings = await page.evaluate(() => ({ ...window.__perf, navigation: performance.getEntriesByType('navigation').map(e => ({ ttfbMs: e.responseStart, domContentLoadedMs: e.domContentLoadedEventEnd })), paint: performance.getEntriesByType('paint').map(e => ({ name: e.name, ms: e.startTime })), chartCount: document.querySelectorAll('.recharts-wrapper').length }));
              if (mode === 'warm') { timings.lcp = null; timings.navigation = []; timings.paint = []; }
              const loadNetwork = network.slice(networkStart), interactionStart = network.length;
              const actions = await interactions(page, route, !!fixture);
              timings.events = await page.evaluate(() => window.__perf.events);
              assert.deepEqual(errors, [], 'Browser exception');
              assert.deepEqual(blocked, [], 'Unexpected mutation attempt');
              const row = { device, dataset, route, repeat, mode, usableMs, scriptingMs: (metricEnd.ScriptDuration - (mode === 'cold' ? 0 : metricStart.ScriptDuration)) * 1000, layoutMs: (metricEnd.LayoutDuration - (mode === 'cold' ? 0 : metricStart.LayoutDuration)) * 1000, heapBytes: metricEnd.JSHeapUsedSize, timings, actions, network: loadNetwork, interactionNetwork: network.slice(interactionStart) };
              results.push(row); write();
              if (mode === 'cold') console.log(`${phase}: ${device}/${dataset}/${route} ${repeat + 1}/${runs} usable=${usableMs.toFixed(0)}ms script=${row.scriptingMs.toFixed(0)}ms`);
            }
            if (trace) await stopTrace(cdp, path.join(output, `${device}-${dataset}-${route}.trace.json`));
            if (route !== 'login') await context.storageState({ path: authFile });
            await context.close();
          }
        }
      }
    }
    console.log(`Saved ${results.length} scenarios to ${output}`);
  } finally { await browser.close(); }
}

module.exports = { summarize, makeFixture, aggregate };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
