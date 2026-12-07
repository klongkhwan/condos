const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { loadTs } = require('./load-ts.cjs');
const { hookRunner } = require('./hooks.cjs');

test('chart animations follow reduced-motion preference changes and release the listener', () => {
  const hooks = hookRunner();
  let listener, removed;
  const preference = { matches: true, addEventListener: (_, fn) => { listener = fn; }, removeEventListener: (_, fn) => { removed = fn; } };
  global.window = { matchMedia: () => preference };
  try {
    const { useChartAnimation } = loadTs('lib/chart-theme.tsx', { react: hooks.react });
    const render = () => hooks.render(useChartAnimation);
    assert.equal(render(), false);
    const cleanup = hooks.effects[0]();
    assert.equal(render(), false);
    preference.matches = false; listener();
    assert.equal(render(), true);
    preference.matches = true; listener();
    assert.equal(render(), false);
    cleanup(); assert.equal(removed, listener);
  } finally { delete global.window; }
});

test('explicit field ids remain associated with labels and error messages', () => {
  const { TextField } = loadTs('components/ui/field.tsx');
  const html = renderToStaticMarkup(React.createElement(TextField, { id: 'tenant-name', label: 'ชื่อ', error: 'กรุณาระบุชื่อ' }));
  assert.match(html, /for="tenant-name"/);
  assert.match(html, /id="tenant-name"/);
  assert.match(html, /aria-invalid="true"/);
  const description = html.match(/aria-describedby="([^"]+)"/)[1];
  assert.ok(html.includes(`id="${description}"`));
});

test('required shared fields retain native required semantics', () => {
  const { TextField, SelectField, TextAreaField } = loadTs('components/ui/field.tsx');
  for (const Field of [TextField, SelectField, TextAreaField]) {
    const html = renderToStaticMarkup(React.createElement(Field, { label: 'Required', required: true }));
    assert.match(html, /<(?:input|select|textarea)[^>]* required=""/);
  }
});

test('date pickers generate unique ids and associate errors with the trigger', () => {
  const { DatePicker } = loadTs('components/ui/date-picker.tsx');
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(DatePicker, { label: 'เริ่ม', error: 'กรุณาระบุวันที่' }),
    React.createElement(DatePicker, { label: 'สิ้นสุด' })));
  const labels = [...html.matchAll(/for="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(labels).size, 2);
  assert.match(html, /aria-invalid="true"/);
  const description = html.match(/aria-describedby="([^"]+)"/)[1];
  assert.ok(html.includes(`id="${description}"`));
});

function luminance(hsl) {
  const [h, sp, lp] = hsl.split(/\s+/).map(parseFloat);
  const s = sp / 100, l = lp / 100, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  }).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
}
const css = fs.readFileSync('app/globals.css', 'utf8');
const readTokens = block => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([\d.]+\s+[\d.]+%\s+[\d.]+%);/g)].map(m => [m[1], m[2]]));
for (const theme of [':root']) {
  const block = css.slice(css.indexOf(`${theme} {`)).split('}')[0];
  const tokens = { ...readTokens(css.slice(css.indexOf(':root {')).split('}')[0]), ...readTokens(block) };
  const pairs = [['foreground', 'background'], ['muted-foreground', 'card'], ['media-foreground', 'media'], ...['primary', 'success', 'warning', 'destructive', 'info'].flatMap(tone => [[`${tone}-foreground`, tone], [tone, `${tone}-muted`]])];
  for (const [fg, bg] of pairs) test(`${theme} ${fg} on ${bg} meets normal-text contrast`, () => {
    assert.ok(tokens[fg] && tokens[bg], 'both semantic colors must be defined');
    const values = [luminance(tokens[fg]), luminance(tokens[bg])].sort((a, b) => b - a);
    const ratio = (values[0] + .05) / (values[1] + .05);
    assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1 is below 4.5:1`);
  });
}
