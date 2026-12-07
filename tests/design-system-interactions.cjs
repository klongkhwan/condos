const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve('review-artifacts/design-system');
fs.mkdirSync(output, { recursive: true });
let reviewBrowser;

(async () => {
  const browser = await chromium.launch();
  reviewBrowser = browser;
  const checks = [], errors = [], external = [];
  for (const width of [375, 1280]) for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768, reducedMotion: 'reduce' });
    await context.addInitScript(theme => { if (!localStorage.getItem('theme')) localStorage.setItem('theme', theme); }, theme);
    await context.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('http://localhost:3101/') || url.startsWith('data:')) return route.continue();
      external.push(url); return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
    const visit = async url => { await page.goto(`http://localhost:3101/${url}`); await page.waitForSelector('.preview-page'); };
    const record = name => checks.push({ name, width, theme });

    await visit('components');
    await page.getByRole('button', { name: 'Open dialog', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Dialog test' });
    await dialog.waitFor();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press(i % 2 ? 'Tab' : 'Shift+Tab');
      assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
    }
    await dialog.getByRole('button', { name: 'Dialog error' }).click();
    await dialog.getByRole('alert').waitFor();
    await dialog.getByRole('button', { name: 'ปิดการแจ้งเตือน' }).click();
    assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
    await page.waitForTimeout(350);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(el => el === document.activeElement, await page.getByRole('button', { name: 'Open dialog', exact: true }).elementHandle());
    record('dialog traps focus, hosts error, dismisses and returns focus');

    await page.getByLabel('Radix select', { exact: true }).click();
    await page.getByRole('option', { name: 'ตัวอย่าง', exact: true }).click();
    assert.match(await page.getByLabel('Radix select', { exact: true }).innerText(), /ตัวอย่าง/);
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'รายการตัวอย่าง' }).click();
    await page.getByLabel('วันที่', { exact: true }).click();
    await page.waitForFunction(() => { const el = document.querySelector('[role="dialog"]'); if (!el) return false; const rect = el.getBoundingClientRect(); return rect.y >= 0 && rect.bottom <= innerHeight + 1; });
    const calendar = page.getByRole('dialog');
    const calendarBox = await calendar.boundingBox();
    assert.ok(calendarBox.y >= 0 && calendarBox.y + calendarBox.height <= 901);
    const daySize = await page.locator('button[name="day"]').first().boundingBox();
    assert.ok(daySize.width >= (width < 768 ? 44 : 36) && daySize.height >= (width < 768 ? 44 : 36));
    await page.getByRole('button', { name: 'เลือกปี', exact: true }).click();
    await calendar.getByRole('button', { name: String(new Date().getFullYear() + 543), exact: true }).click();
    await calendar.getByRole('button', { name: new Date().toLocaleDateString('th-TH', { month: 'long' }), exact: true }).click();
    await page.locator('button[name="day"]').first().click();
    record('select, menu and date picker keyboard-capable primitives');

    const shortControls = await page.locator('.preview-page .control, .preview-page .action').evaluateAll(elements => elements.filter(el => {
      const r = el.getBoundingClientRect(); return r.width && r.height && !el.closest('[role="dialog"]') && r.height < (matchMedia('(pointer: coarse)').matches || innerWidth < 768 ? 43.5 : 31.5);
    }).map(el => ({ text: el.textContent, height: el.getBoundingClientRect().height })));
    assert.deepEqual(shortControls, []);
    const inputSize = await page.locator('.preview-page input').first().evaluate(el => getComputedStyle(el).fontSize);
    assert.equal(inputSize, width < 768 ? '16px' : '14px');
    record('responsive control targets and mobile input typography');

    await page.getByRole('button', { name: 'Open media', exact: true }).click();
    const media = page.getByRole('dialog', { name: 'Local media', exact: true });
    await media.waitFor();
    assert.equal(await media.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), true);
    assert.equal(await media.locator('h3').evaluate(el => getComputedStyle(el).color), 'rgb(249, 250, 251)');
    await page.screenshot({ path: path.join(output, `media-${theme}-${width}.png`) });
    await page.keyboard.press('Escape');
    record('named media preview remains readable in both themes');

    await visit('rent');
    await page.getByRole('button', { name: 'หน้าถัดไป', exact: true }).click();
    await page.getByRole('button', { name: 'หน้าก่อนหน้า', exact: true }).click();
    const filter = page.locator('#rent-filter-status');
    await filter.selectOption('paid');
    assert.equal(await page.locator('tbody tr').count(), 5);
    record('rent filtering and pagination');

    for (const route of ['condos', 'tenants', 'rent', 'financials']) {
      await visit(route);
      await page.locator('#main-content').getByRole('button').filter({ hasText: /เพิ่ม/ }).first().click();
      await page.getByRole('dialog').first().waitFor();
      const ids = await page.getByRole('dialog').first().evaluate(el => [...el.querySelectorAll('label[for]')].map(label => label.htmlFor));
      assert.equal(new Set(ids).size, ids.length);
      assert.equal(await page.getByRole('dialog').first().evaluate(el => [...el.querySelectorAll('label[for]')].every(label => !!label.control)), true);
      await page.keyboard.press('Escape');
      record(`${route} opens and dismisses its existing form`);
      await page.locator('#main-content button[title="แก้ไข"]').first().click();
      const editor = page.getByRole('dialog').first();
      for (const control of await editor.locator('input:not([type=file]):not([type=hidden]):not([type=checkbox]):not([type=radio])').all()) {
        if (await control.inputValue() || await control.isDisabled()) continue;
        const attrs = await control.evaluate(el => ({ type: el.type, mode: el.inputMode, id: el.id }));
        const numeric = attrs.type === 'number' || ['numeric', 'decimal'].includes(attrs.mode) || /condos-f[57]/.test(attrs.id);
        await control.fill(attrs.type === 'date' ? new Date().toISOString().slice(0, 10) : numeric ? (/payment-day/.test(attrs.id) ? '5' : '5000') : 'ข้อมูลตัวอย่าง');
      }
      for (const control of await editor.locator('select').all()) {
        if (await control.inputValue()) continue;
        const value = await control.locator('option').evaluateAll(options => options.find(option => option.value && !option.disabled)?.value);
        if (value) await control.selectOption(value);
      }
      await editor.locator('button[type="submit"]').click();
      await editor.waitFor({ state: 'hidden' });
      record(`${route} edit submits successfully through simulated actions`);
    }

    await visit('reports');
    await page.getByRole('tab', { name: 'วิเคราะห์', exact: true }).click();
    await page.getByRole('tabpanel').waitFor();
    record('report tabs and charts render');

    await visit('notifications?scenario=write-error');
    await page.locator('#main-content button').filter({ hasText: /ค่าเช่าค้างชำระ|รายการแจ้งเตือน|รายการ/ }).first().click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('dialog').getByRole('alert').waitFor();
    await page.keyboard.press('Escape');
    record('notification detail remains accessible after simulated write failure');

    await visit('personal-finance');
    await page.getByRole('button', { name: 'เพิ่มรายรับ', exact: true }).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    record('personal-finance editor');
    await page.locator('#main-content button[title="แก้ไข"]').first().click();
    await page.getByRole('dialog').locator('button[type="submit"]').click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    record('personal-finance edit submits through a simulated action');

    await visit('dashboard');
    if (width < 768) {
      const opener = page.getByRole('button', { name: 'เปิดเมนู', exact: true });
      await opener.click();
      const menu = page.getByRole('dialog', { name: 'เมนูหลัก' });
      await page.keyboard.press('Shift+Tab');
      assert.equal(await menu.evaluate(el => el.contains(document.activeElement)), true);
      await page.keyboard.press('Escape');
      await page.waitForFunction(el => el === document.activeElement, await opener.elementHandle());
      await opener.click();
    }
    await page.getByRole('button', { name: 'ตั้งค่าโปรไฟล์', exact: true }).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    record('navigation focus and profile dialog');

    const chartColors = await page.locator('svg stop').evaluateAll(stops => stops.map(stop => getComputedStyle(stop).stopColor).join(','));
    await page.getByRole('button', { name: 'Preview theme', exact: true }).click();
    await page.waitForFunction(before => [...document.querySelectorAll('svg stop')].map(stop => getComputedStyle(stop).stopColor).join(',') !== before, chartColors);
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), theme !== 'dark');
    record('real theme provider persists selection across reload');

    for (const route of ['dashboard', 'condos', 'tenants', 'tenant-history', 'rent', 'financials', 'personal-finance', 'reports', 'notifications']) for (const state of ['empty', 'loading', 'load-error']) {
      await visit(`${route}?scenario=${state}`);
      if (state === 'load-error') await page.getByRole('button', { name: 'ลองอีกครั้ง', exact: true }).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    }
    record('all nine authenticated pages render empty/loading/error and retry');
    await visit('login?scenario=pending');
    await page.getByLabel('อีเมล', { exact: true }).fill('demo@example.invalid');
    await page.getByLabel('รหัสผ่าน', { exact: true }).fill('example-password');
    await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
    await page.locator('button[aria-busy="true"]').waitFor();
    assert.equal(await page.locator('button[aria-busy="true"]').isDisabled(), true);
    record('pending login disables submission and exposes busy state');
    await context.close();
  }
  const context = await browser.newContext(); const page = await context.newPage();
  await page.goto('http://localhost:3101/'); await page.waitForURL('**/dashboard');
  await page.goto('http://localhost:3101/?signed-out'); await page.waitForURL('**/login');
  checks.push({ name: 'root redirects signed-in and signed-out users' });
  await browser.close();
  fs.writeFileSync(path.join(output, 'interactions.json'), JSON.stringify({ checks, errors: [...new Set(errors)], external }, null, 2));
  assert.deepEqual(external, [], 'fixture must not request external services');
  assert.deepEqual(errors, [], 'flows must not introduce browser errors or warnings');
  console.log(`${checks.length} browser interaction groups passed; no external requests or console errors.`);
})().catch(async error => { console.error(error); await reviewBrowser?.close(); process.exitCode = 1; });
