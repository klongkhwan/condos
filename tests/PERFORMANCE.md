# Local production performance measurements

Use the same build process, Chromium version, machine, fixture source, account,
viewport, CPU/network settings and repetition count in both phases. Run profiling
without a concurrent build, test suite or second profiler.

## Runtime and sign-in

Playwright is deliberately supplied by Codex's bundled runtime, rather than added
as an application dependency. Call `load_workspace_dependencies` and set
`NODE_PATH` to its **Node.js packages** directory. For this measurement that was:

```powershell
$env:NODE_PATH = 'C:\Users\priew\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
npm run build
npm run start -- --hostname 127.0.0.1 --port 3100
```

Leave the production server running. In a second terminal with the same
`NODE_PATH`, run `npm run performance -- --login` and sign in to the test account
in the opened Chromium window. The password is never passed through the script.
The saved session is `.performance/auth.json`; this entire directory is ignored
by Git. A clean `npm ci` alone does **not** install the browser profiler.

## Capture and compare

```powershell
npm run performance -- --phase=before
npm run performance -- --phase=before --cpu --runs=15
npm run performance -- --phase=before --navigation
npm run performance -- --phase=before --settled-network
```

After applying changes, stop the server, rebuild, restart it, and repeat those
four commands with `--phase=after`. Then run:

```powershell
npm run performance -- --report=before,after
npm run performance -- --verify-readiness
npm run performance -- --verify-layout
npm run performance -- --verify-charts
npm run performance -- --verify-chart-layout
Remove-Item -LiteralPath .performance/auth.json
```

The browser matrix defaults to ten repetitions, desktop 1280×900 and mobile
375×812, and real/100/1000 datasets. For a smoke run use
`--phase=smoke --runs=1 --datasets=1000 --viewports=mobile`.
`--only=rent,reports` restricts the main matrix to selected routes.

## What each measurement means

- `browser.json`: cold document loads and warm sidebar revisits. “Usable” means
  the page heading is visible, displayed skeletons have disappeared, fonts are
  ready and two animation frames have elapsed. Some slower filter-option reads
  may finish later. Readiness is checked on each browser animation frame to avoid
  locator retry backoff. Warm revisit timing excludes the outgoing navigation.
- Initial scripting, layout, heap, paint, observed unexpected layout shifts and
  long tasks are sampled at readiness. `network` includes requests **completed
  by readiness**; `interactionNetwork` includes later requests during actions.
  Neither is a total cold-load transfer measurement.
- `settled-network.json`: independent fresh-context startup runs through 500 ms
  of network quiet, with no interactions or interception. Use these results for
  total observed startup request and transferred-byte comparisons.
- `navigation.json`: first sidebar transitions after the source page and its
  automatic prefetch settle, including opening the mobile menu. Immediate clicks
  exercise the tradeoff from reducing eager prefetch.
- `cpu.json`: the real payment-fetch transformation with a synthetic response
  resolved as a microtask, three warmups and no database/network/timer latency.
- Action wall times include automation overhead. Event Timing durations are lab
  observations with a 16 ms reporting threshold, **not field INP**. Interaction
  scripting/heap costs are not separately attributed. Paint/LCP apply to cold
  document loads, not SPA revisits.
- Synthetic datasets contain five condos/tenants and 100 or 1,000 rows **per**
  payment, income and expense table. They intercept browser REST reads with
  20 ms artificial latency while authentication/profile reads remain real.
  They measure the production client, not Supabase query performance or RLS.
- The main matrix aborts unexpected mutation requests, except normal session
  refresh. The focused checks only navigate, focus controls and delay reads.
  No save, delete, upload, notification-send or export action is exercised.

The main matrix records a Chrome performance trace for the first repetition of
each device/dataset/route in `.performance/<phase>/*.trace.json`. These files
can include private request URLs, so they remain local. Open them in Chrome's
Performance panel. `before-after.json` contains every median, minimum, maximum
and sample count; missing metrics stay unavailable rather than becoming zero.
