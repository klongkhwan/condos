// Local UI fixture: real components, fake auth/query boundaries, no external writes.
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const postcss = require('postcss');
const tailwind = require('tailwindcss');
const { webpack } = require('next/dist/compiled/webpack/webpack');
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.next', 'ui-review');
const mocks = path.join(__dirname, 'ui-preview', 'mocks.tsx');
fs.mkdirSync(output, { recursive: true });
const builtCss = fs.readdirSync(path.join(root, '.next/static/chunks')).filter(name => name.endsWith('.css')).map(name => fs.readFileSync(path.join(root, '.next/static/chunks', name), 'utf8')).join('\n');
const fontFaces = builtCss.match(/@font-face\{[^}]*\}/g) || [];
const fontThai = builtCss.match(/--font-thai:([^;}]+)/)?.[1] || 'system-ui';
const fontLatin = builtCss.match(/--font-latin:([^;}]+)/)?.[1] || 'system-ui';
fs.writeFileSync(path.join(output, 'fonts.css'), fontFaces.join('\n') + `\n:root{--font-thai:${fontThai};--font-latin:${fontLatin}}`);
postcss([tailwind(require('tailwindcss/loadConfig')(path.join(root, 'tailwind.config.ts')))]).process(fs.readFileSync(path.join(root, 'app/globals.css'), 'utf8'), { from: path.join(root, 'app/globals.css') }).then(result => {
fs.writeFileSync(path.join(output, 'style.css'), result.css);
webpack({
  mode: 'development', devtool: false, entry: path.join(__dirname, 'ui-preview', 'entry.tsx'),
  output: { path: output, filename: 'bundle.js' },
  resolve: { extensions: ['.tsx', '.ts', '.js'], alias: {
    '@/lib/auth-context$': mocks, '@/lib/hooks/use-queries$': mocks,
    '@/lib/hooks/use-personal-finances$': mocks,
    '@/lib/database$': mocks, '@/lib/supabase$': mocks, '@/lib/supabase/client$': mocks,
    ...Object.fromEntries(['condo', 'tenant', 'rent', 'financial', 'personal-finance', 'document', 'user'].map(name => [`@/app/actions/${name}-actions$`, mocks])),
    'next/link$': mocks, 'next/navigation$': mocks, '@': root,
  } },
  module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: path.join(__dirname, 'ui-preview', 'loader.cjs') }] },
}, (error, stats) => {
  if (error || stats.hasErrors()) { console.error(error || stats.toString({ all: false, errors: true })); process.exitCode = 1; return; }
  const html = '<!doctype html><html lang="th" class="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>CondoManager UI preview — simulated data</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/fonts.css"><style>html,body,#root{height:100%;margin:0}#root{display:flex;flex-direction:column}.preview-page{flex:1;min-height:0;overflow:auto}.preview-page>div{height:100%}</style></head><body class="font-sans"><div id="root"></div><script src="/bundle.js"></script></body></html>';
  http.createServer((req, res) => {
    const asset = { '/bundle.js': ['bundle.js', 'application/javascript'], '/style.css': ['style.css', 'text/css'], '/fonts.css': ['fonts.css', 'text/css'] }[req.url];
    res.setHeader('Cache-Control', 'no-store');
    if (req.url.startsWith('/_next/static/media/') || req.url.startsWith('/media/')) {
      const name = path.basename(req.url);
      const file = path.join(root, '.next/static/media', name);
      if (name.endsWith('.woff2') && fs.existsSync(file)) { res.setHeader('Content-Type', 'font/woff2'); res.end(fs.readFileSync(file)); }
      else { res.statusCode = 404; res.end(); }
      return;
    }
    const chunkName = path.basename(new URL(req.url, 'http://localhost').pathname);
    if (asset) { res.setHeader('Content-Type', asset[1]); res.end(fs.readFileSync(path.join(output, asset[0]))); }
    else if (/^[a-zA-Z0-9_.-]+\.js$/.test(chunkName) && fs.existsSync(path.join(output, chunkName))) {
      res.setHeader('Content-Type', 'application/javascript'); res.end(fs.readFileSync(path.join(output, chunkName)));
    }
    else { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html); }
  }).listen(3101, '127.0.0.1', () => console.log('Isolated UI preview: http://localhost:3101 (fake data; no Supabase)'));
});
}).catch(error => { console.error(error); process.exitCode = 1; });
