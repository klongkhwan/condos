const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTs, mockDatabase } = require('./load-ts.cjs');

const DOC_ID = '11111111-1111-4111-8111-111111111111';
const CONDO_ID = '22222222-2222-4222-8222-222222222222';

// Minimal Supabase double: each table resolves to `results[table]` per call in order.
function scriptedClient(results) {
  const calls = [];
  const removed = [];
  const uploads = [];
  const client = {
    from(table) {
      const call = { table, operations: [] };
      calls.push(call);
      const query = new Proxy({}, {
        get(_, method) {
          if (method === 'then') return (resolve, reject) => {
            const queue = results[table] || [];
            return Promise.resolve(queue.shift() ?? { data: null, error: null }).then(resolve, reject);
          };
          return (...args) => { call.operations.push([method, ...args]); return query; };
        },
      });
      return query;
    },
    storage: { from: () => ({
      remove: async paths => { removed.push(...paths); return { error: null }; },
      upload: async (path, file, opts) => { uploads.push({ path, opts }); return { data: { path }, error: null }; },
      getPublicUrl: path => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/documents/${path}` } }),
    }) },
  };
  return { client, calls, removed, uploads };
}

function documentActions(db) {
  return loadTs('app/actions/document-actions.ts', {
    '@/lib/supabase/server': { createAuthenticatedSupabaseClient: async () => db.client },
  });
}

test('deleting a document uses the path from the readable row, not the client URL', async () => {
  const db = scriptedClient({ documents: [
    { data: { id: DOC_ID, file_url: 'https://x.supabase.co/storage/v1/object/public/documents/condos/a/contract/own.pdf' }, error: null },
    { data: [{ id: DOC_ID }], error: null },
  ] });
  const result = await documentActions(db).deleteDocumentAction(DOC_ID, 'https://x/public/documents/someone-else/secret.pdf');
  assert.equal(result.success, true);
  assert.deepEqual(db.removed, ['condos/a/contract/own.pdf']);
});

test('deleting a document the caller cannot read removes no file', async () => {
  const db = scriptedClient({ documents: [{ data: null, error: null }] });
  const result = await documentActions(db).deleteDocumentAction(DOC_ID, 'https://x/public/documents/someone-else/secret.pdf');
  assert.equal(result.success, false);
  assert.deepEqual(db.removed, []);
  assert.equal(db.calls.some(c => c.operations.some(op => op[0] === 'delete')), false);
});

test('deleting a row that RLS hides from delete keeps the file', async () => {
  const db = scriptedClient({ documents: [
    { data: { id: DOC_ID, file_url: 'https://x/public/documents/condos/a/contract/own.pdf' }, error: null },
    { data: [], error: null },
  ] });
  assert.equal((await documentActions(db).deleteDocumentAction(DOC_ID)).success, false);
  assert.deepEqual(db.removed, []);
});

function uploadForm(name, type, documentType = 'contract', extra = {}) {
  const form = new FormData();
  form.set('file', new File(['x'], name, { type }));
  form.set('condoId', CONDO_ID);
  form.set('documentType', documentType);
  for (const [k, v] of Object.entries(extra)) form.set(k, v);
  return form;
}

test('uploads reject active content, unsafe paths and serve allowed files with a server-chosen type', async () => {
  for (const form of [
    uploadForm('page.html', 'text/html'),
    uploadForm('image.svg', 'image/svg+xml'),
    uploadForm('noext', 'application/pdf'),
    uploadForm('ok.pdf', 'application/pdf', '../../profile-pictures'),
    uploadForm('ok.pdf', 'application/pdf', 'contract', { tenantId: '../other' }),
  ]) {
    const db = scriptedClient({});
    assert.equal((await documentActions(db).uploadDocument(form)).success, false);
    assert.equal(db.uploads.length, 0);
  }
  const db = scriptedClient({ documents: [{ data: { id: DOC_ID, file_url: 'u' }, error: null }] });
  const result = await documentActions(db).uploadDocument(uploadForm('Slip.PNG', 'text/html'));
  assert.equal(result.success, true);
  assert.equal(db.uploads[0].opts.contentType, 'image/png');
  assert.match(db.uploads[0].path, new RegExp(`^condos/${CONDO_ID}/contract/[0-9a-f-]+\\.png$`));
});

test('list queries read every page past the 1,000-row response cap', async () => {
  const payments = Array.from({ length: 2345 }, (_, i) => ({ id: `p${i}`, status: 'paid', due_date: '2026-01-01' }));
  const db = mockDatabase({ rows: { rent_payments: payments, income_records: payments, expense_records: [] } });
  const mocks = { '@/lib/supabase': { supabase: db.client }, './supabase': { supabase: db.client }, '@tanstack/react-query': {} };
  mocks['../database'] = loadTs('lib/database.ts', mocks);
  const api = loadTs('lib/hooks/use-queries.ts', mocks, 'export { fetchPayments, fetchFinancialRecords };');
  assert.equal((await api.fetchPayments('user-1')).length, 2345);
  const financial = await api.fetchFinancialRecords('user-1');
  assert.equal(financial.incomeRecords.length, 2345);
  assert.equal(financial.expenseRecords.length, 0);
  for (const call of db.calls) {
    const orders = call.operations.filter(op => op[0] === 'order').map(op => op[1]);
    assert.equal(orders.at(-1), 'id', 'pages need a unique final sort key');
  }
});

test('notification cron uses the Bangkok calendar day on a UTC server', async () => {
  const db = mockDatabase();
  const { checkAndGenerateNotifications } = loadTs('lib/notifications.ts', {
    './supabase': { supabase: db.client, supabaseAdmin: db.client },
    nodemailer: { createTransport: () => ({ sendMail: async () => {} }) },
  });
  // 01:30 on 7 October in Bangkok is still 6 October in UTC.
  await checkAndGenerateNotifications(new Date('2026-10-06T18:30:00Z'));
  const ops = db.calls.flatMap(c => c.operations);
  assert.ok(ops.some(op => op[0] === 'eq' && op[1] === 'due_date' && op[2] === '2026-10-08'), 'rent due tomorrow');
  assert.ok(ops.some(op => op[0] === 'lt' && op[1] === 'due_date' && op[2] === '2026-10-07'), 'overdue before today');
  assert.ok(ops.some(op => op[0] === 'lte' && op[1] === 'rental_end' && op[2] === '2026-12-06'), 'contracts within 60 days');
});

test('stored file URLs map to storage paths and nothing else', () => {
  const { documentStoragePath } = loadTs('lib/storage-paths.ts');
  assert.equal(documentStoragePath('https://x.supabase.co/storage/v1/object/public/documents/condos/a/b/c%20d.pdf'), 'condos/a/b/c d.pdf');
  assert.equal(documentStoragePath('https://x.supabase.co/storage/v1/object/sign/documents/tenants/a/b/c.png?token=t'), 'tenants/a/b/c.png');
  assert.equal(documentStoragePath('condos/a/b/c.pdf'), 'condos/a/b/c.pdf');
  for (const value of [null, '', '/documents/x.pdf', 'https://example.com/x.pdf']) assert.equal(documentStoragePath(value), null);
});

test('documents and avatars are served through signed URLs only', async () => {
  const signedCalls = [];
  const rows = {
    documents: [
      { id: 'd1', name: 'a.pdf', file_url: 'https://x/storage/v1/object/public/documents/condos/c/contract/a.pdf' },
      { id: 'd2', name: 'gone.pdf', file_url: 'https://x/storage/v1/object/public/documents/condos/c/contract/gone.pdf' },
    ],
  };
  const db = mockDatabase({ rows });
  db.client.storage = { from: () => ({
    createSignedUrls: async (paths, ttl) => { signedCalls.push({ paths, ttl }); return { data: paths.map(path => path.endsWith('gone.pdf') ? { path, signedUrl: null, error: 'Object not found' } : { path, signedUrl: `https://x/sign/${path}?token=t`, error: null }), error: null }; },
    createSignedUrl: async (path, ttl) => ({ data: { signedUrl: `https://x/sign/${path}?token=t` }, error: null }),
  }) };
  const mocks = { './supabase': { supabase: db.client } };
  const { documentService, userService } = loadTs('lib/database.ts', mocks);
  const docs = await documentService.getByCondoId('c');
  assert.equal(docs[0].file_url, 'https://x/sign/condos/c/contract/a.pdf?token=t');
  assert.equal(docs[1].file_url, undefined, 'a file that cannot be signed has no link');
  assert.equal(signedCalls[0].ttl, 3600);

  rows.users = { id: 'u1', profile_picture_url: 'https://x/storage/v1/object/public/documents/profile-pictures/u1-x.png' };
  const user = await userService.getById('u1');
  assert.equal(user.profile_picture_url, 'https://x/sign/profile-pictures/u1-x.png?token=t');
});
