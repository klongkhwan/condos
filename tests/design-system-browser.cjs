// Run against the isolated fixture. Resolve Playwright from the bundled runtime via NODE_PATH.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const routes = ['login', 'register', 'dashboard', 'condos', 'tenants', 'tenant-history', 'rent', 'financials', 'personal-finance', 'reports', 'notifications'];
const phase = process.argv[2] || 'after';
const output = path.resolve('review-artifacts/design-system', phase);
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const theme of ['dark', 'light']) for (const { width, scale } of [320, 375, 768, 1280].map(width => ({ width, scale: 1 })).concat({ width: 640, scale: 2 })) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
    await context.addInitScript(theme => localStorage.setItem('theme', theme), theme);
    const page = await context.newPage();
    for (const route of routes) {
      const errors = [];
      const onError = error => errors.push(error.message);
      const onConsole = msg => { if (['error', 'warning'].includes(msg.type())) errors.push(msg.text()); };
      page.on('pageerror', onError); page.on('console', onConsole);
      await page.goto(`http://localhost:3101/${route}`);
      await page.waitForSelector('.preview-page h1, .preview-page h2', { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      const layout = await page.evaluate(() => {
        const rgba = text => { const a = text.match(/[\d.]+/g).map(Number); return [...a.slice(0, 3), a[3] ?? 1]; };
        const blend = (f, b) => f.slice(0, 3).map((v, i) => v * f[3] + b[i] * (1 - f[3]));
        const lum = color => color.reduce((sum, value, i) => { value /= 255; return sum + (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i]; }, 0);
        const walker = document.createTreeWalker(document.querySelector('.preview-page'), NodeFilter.SHOW_TEXT);
        const contrastFailures = [];
        let node;
        while (node = walker.nextNode()) {
          const el = node.parentElement, text = node.textContent.trim();
          if (!text || text === '*' || el.closest('svg,:disabled,[disabled]') || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
          const chain = []; for (let a = el; a; a = a.parentElement) chain.unshift(a);
          const bg = chain.reduce((color, a) => blend(rgba(getComputedStyle(a).backgroundColor), color), [255, 255, 255]);
          const style = getComputedStyle(el), fg = blend(rgba(style.color), bg);
          const values = [lum(fg), lum(bg)].sort((a, b) => b - a);
          const ratio = (values[0] + .05) / (values[1] + .05);
          const minimum = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && +style.fontWeight >= 700) ? 3 : 4.5;
          if (ratio < minimum - .01) contrastFailures.push({ text: text.slice(0, 80), ratio: +ratio.toFixed(2), minimum });
        }
        return {
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        mainOverflow: [...document.querySelectorAll('#main-content')].some(el => el.scrollWidth > el.clientWidth + 1),
        text: document.querySelector('.preview-page')?.textContent?.slice(0, 160),
        contrastFailures,
      }; });
      await page.screenshot({ path: path.join(output, `${route}-${theme}-${width}${scale === 2 ? '-zoom200' : ''}.png`) });
      results.push({ route, theme, width, scale, ...layout, errors });
      page.off('pageerror', onError); page.off('console', onConsole);
    }
    await context.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(output, 'matrix.json'), JSON.stringify(results, null, 2));
  const failures = results.filter(row => row.errors.length || row.overflow || row.mainOverflow || !row.text || row.contrastFailures.length);
  console.log(JSON.stringify({ phase, cases: results.length, failures: failures.map(({ route, theme, width, overflow, mainOverflow, errors, contrastFailures }) => ({ route, theme, width, overflow, mainOverflow, contrastFailures, errors: [...new Set(errors)].slice(0, 3) })) }, null, 2));
  if (phase === 'after') assert.equal(failures.length, 0, 'page matrix must have no errors or unintended overflow');
})().catch(error => { console.error(error); process.exitCode = 1; });
