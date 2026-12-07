const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { execFileSync } = require('node:child_process');

// Execute real TypeScript with explicit service doubles; never use production data.
function loadTs(relativePath, mocks = {}, extraExports = '') {
  const filename = path.resolve(__dirname, '..', relativePath);
  let source = fs.readFileSync(filename, 'utf8');
  if (process.env.TEST_BASELINE) {
    try {
      source = execFileSync('git', ['-c', 'safe.directory=D:/data/deverlop/condos', 'show', `${process.env.TEST_BASELINE}:${relativePath.replaceAll('\\', '/')}`], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      // Only new files may fall back; execution failures must not masquerade as a baseline run.
      if (!/does not exist in|exists on disk, but not in/.test(String(error.stderr))) throw error;
    }
  }
  source += '\n' + extraExports;
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: filename,
  });
  const module = { exports: {} };
  const localRequire = (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? path.resolve(__dirname, '..', name.slice(2)) : path.resolve(path.dirname(filename), name);
      const resolved = ['.ts', '.tsx'].map(ext => base + ext).find(fs.existsSync);
      if (resolved) return loadTs(path.relative(path.resolve(__dirname, '..'), resolved), mocks);
    }
    return require(name);
  };
  new Function('require', 'module', 'exports', outputText)(localRequire, module, module.exports);
  return module.exports;
}

function mockDatabase({ delay = 0, rows = {}, error = null } = {}) {
  const calls = [];
  const client = {
    from(table) {
      const call = { table, operations: [] };
      const query = new Proxy({}, {
        get(_, method) {
          if (method === 'then') return (resolve, reject) => {
            calls.push(call);
            const all = Object.hasOwn(rows, table) ? rows[table] : [];
            const range = call.operations.find(op => op[0] === 'range');
            const data = range && Array.isArray(all) ? all.slice(range[1], range[2] + 1) : all;
            return new Promise(done => setTimeout(() => done({ data, error }), delay)).then(resolve, reject);
          };
          return (...args) => { call.operations.push([method, ...args]); return query; };
        },
      });
      return query;
    },
  };
  return { client, calls };
}

module.exports = { loadTs, mockDatabase };
