const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
let browser;
(async () => {
  browser = await chromium.launch();
  const rows = [];
  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    await context.addInitScript(theme => localStorage.setItem('theme', theme), theme);
    const page = await context.newPage();
    await page.goto('http://localhost:3101/components');
    const measure = async (locator, name, state, minimum = 4.5) => {
      const ratio = await locator.evaluate(el => {
        const rgba = text => { const a = text.match(/[\d.]+/g).map(Number); return [...a.slice(0, 3), a[3] ?? 1]; };
        const blend = (front, back) => front.slice(0, 3).map((v, i) => v * front[3] + back[i] * (1 - front[3]));
        const chain = []; for (let node = el; node; node = node.parentElement) chain.unshift(node);
        const background = chain.reduce((color, node) => blend(rgba(getComputedStyle(node).backgroundColor), color), [255, 255, 255]);
        const foreground = blend(rgba(getComputedStyle(el).color), background);
        const lum = color => color.reduce((sum, v, i) => { v /= 255; return sum + (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i]; }, 0);
        const values = [lum(background), lum(foreground)].sort((a, b) => b - a);
        return (values[0] + .05) / (values[1] + .05);
      });
      rows.push({ theme, name, state, ratio: +ratio.toFixed(2), minimum });
    };
    for (const name of ['default', 'destructive', 'info', 'warning', 'outline', 'secondary', 'ghost', 'link']) {
      const control = page.getByRole('button', { name, exact: true });
      await measure(control, name, 'normal'); await control.hover(); await page.waitForTimeout(50); await measure(control, name, 'hover');
      await control.focus(); assert.equal(await control.evaluate(el => getComputedStyle(el).boxShadow !== 'none'), true);
    }
    await page.getByRole('button', { name: 'Open media', exact: true }).click();
    const media = page.getByRole('dialog', { name: 'Local media', exact: true });
    for (const name of ['ปิด (Esc)', 'ซูมเข้า (+)', 'ซูมออก (-)', 'หมุนรูปภาพ (R)', 'พอดีกับหน้าจอ (0)']) {
      const control = media.getByRole('button', { name, exact: true }).first();
      await measure(control, name, 'normal'); await control.hover(); await page.waitForTimeout(50); await measure(control, name, 'hover');
    }
    await page.keyboard.press('Escape');
    await page.goto('http://localhost:3101/components?broken-media');
    await page.getByRole('button', { name: 'Open media', exact: true }).click();
    const retry = page.getByRole('dialog', { name: 'Local media', exact: true }).getByRole('button', { name: /ลองใหม่|ลองอีกครั้ง/ });
    await retry.waitFor();
    await measure(retry, 'media retry', 'normal'); await retry.hover(); await page.waitForTimeout(50); await measure(retry, 'media retry', 'hover');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'ดูรูปภาพ', exact: true }).click();
    const documentRetry = page.getByRole('dialog', { name: 'Local document.png', exact: true }).getByRole('button', { name: /ลองใหม่|ลองอีกครั้ง/ });
    await documentRetry.waitFor();
    await measure(documentRetry, 'document retry', 'normal'); await documentRetry.hover(); await page.waitForTimeout(50); await measure(documentRetry, 'document retry', 'hover');
    await page.keyboard.press('Escape');
    await context.close();
  }
  await browser.close();
  fs.writeFileSync('review-artifacts/design-system/contrast.json', JSON.stringify(rows, null, 2));
  const failures = rows.filter(row => row.ratio < row.minimum);
  console.log(JSON.stringify({ checks: rows.length, failures }, null, 2));
  assert.equal(failures.length, 0);
})().catch(async error => { console.error(error); await browser?.close(); process.exitCode = 1; });
