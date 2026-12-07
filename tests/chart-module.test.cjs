const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./load-ts.cjs');
const { hookRunner } = require('./hooks.cjs');

test('chart modules stay unloaded without data and become available once needed', async () => {
  const runner = hookRunner();
  const { useChartModule } = loadTs('lib/hooks/use-chart-module.ts', { react: runner.react });
  const module = { Chart() {} };
  let enabled = false, loads = 0;
  const load = async () => { loads++; return module; };
  const render = () => runner.render(() => useChartModule(load, enabled));
  assert.equal(render(), null);
  runner.effects.shift()();
  assert.equal(loads, 0);
  enabled = true;
  render(); runner.effects.shift()();
  await Promise.resolve();
  assert.equal(render(), module);
  assert.equal(loads, 1);
});

test('chart loading ignores completions after unmount and surfaces download failures', async () => {
  const runner = hookRunner();
  const { useChartModule } = loadTs('lib/hooks/use-chart-module.ts', { react: runner.react });
  let resolve;
  const load = () => new Promise(done => { resolve = done; });
  runner.render(() => useChartModule(load, true));
  const cleanup = runner.effects.shift()();
  cleanup(); resolve({ Chart() {} });
  await Promise.resolve();
  assert.equal(runner.render(() => useChartModule(load, true)), null);

  const failure = hookRunner();
  const hook = loadTs('lib/hooks/use-chart-module.ts', { react: failure.react }).useChartModule;
  const error = new Error('Chart download failed');
  const reject = () => Promise.reject(error);
  failure.render(() => hook(reject, true)); failure.effects.shift()();
  await Promise.resolve();
  assert.throws(() => failure.render(() => hook(reject, true)), /Chart download failed/);
});
