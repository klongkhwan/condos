// Regression tests for the full-system audit fixes (December 2026).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./load-ts.cjs');

// Query double whose answer is decided per call: respond(table, operations) -> { data, error }.
function scriptedDatabase(respond) {
  const calls = [];
  const client = {
    from(table) {
      const call = { table, operations: [] };
      const query = new Proxy({}, {
        get(_, method) {
          if (method === 'then') return (resolve, reject) => {
            calls.push(call);
            return Promise.resolve(respond(table, call.operations)).then(r => r ?? { data: [], error: null }).then(resolve, reject);
          };
          return (...args) => { call.operations.push([method, ...args]); return query; };
        },
      });
      return query;
    },
  };
  return { client, calls };
}
const op = (ops, name) => ops.find(o => o[0] === name);
// Like PostgREST: a request without a range still stops at 1,000 rows, silently.
const page = (rows, ops) => { const r = op(ops, 'range'); return r ? rows.slice(r[1], Math.min(r[2] + 1, r[1] + 1000)) : rows.slice(0, 1000); };

function notifications(respond, sent) {
  const db = scriptedDatabase(respond);
  const api = loadTs('lib/notifications.ts', {
    './supabase': { supabase: db.client, supabaseAdmin: db.client },
    nodemailer: { createTransport: () => ({ sendMail: async (mail) => { sent.push(mail); } }) },
  });
  return { db, api };
}

const overdue = [{
  id: 'p1', amount: 5000, due_date: '2026-10-01', status: 'unpaid',
  tenant: { id: 't1', full_name: '<img src=x onerror=alert(1)>', condo: { id: 'c1', name: 'A&B', room_number: '1', user_id: 'u1' } },
}];

test('notification emails escape tenant and condo names typed by users', async () => {
  process.env.NOTIFICATION_EMAIL_USER = 'bot'; process.env.NOTIFICATION_EMAIL_PASS = 'x'; process.env.NOTIFICATION_EMAIL_TO = 'admin@example.test';
  try {
    const sent = [];
    const { api } = notifications((table, ops) => {
      if (table === 'rent_payments' && op(ops, 'lt')) return { data: page(overdue, ops), error: null };
      if (table === 'users') return { data: [{ id: 'u1', email: 'owner@example.test', full_name: '<b>Owner</b>' }], error: null };
      return { data: [], error: null };
    }, sent);
    await api.checkAndGenerateNotifications(new Date('2026-10-06T18:30:00Z'));
    assert.equal(sent.length, 2, 'admin and owner');
    for (const mail of sent) {
      assert.ok(!mail.html.includes('<img'), 'no raw markup from tenant name');
      assert.ok(!mail.html.includes('<b>Owner'), 'no raw markup from recipient name');
      assert.ok(mail.html.includes('&lt;img src=x'), 'name still shown as text');
    }
  } finally {
    delete process.env.NOTIFICATION_EMAIL_USER; delete process.env.NOTIFICATION_EMAIL_PASS; delete process.env.NOTIFICATION_EMAIL_TO;
  }
});

test('running the notification check twice in a day adds and emails nothing new', async () => {
  process.env.NOTIFICATION_EMAIL_USER = 'bot'; process.env.NOTIFICATION_EMAIL_PASS = 'x';
  try {
    const sent = [];
    let stored = null;
    const { db, api } = notifications((table, ops) => {
      if (table === 'rent_payments' && op(ops, 'lt')) return { data: page(overdue, ops), error: null };
      if (table === 'users') return { data: [{ id: 'u1', email: 'owner@example.test', full_name: 'Owner' }], error: null };
      if (table === 'notification_summaries' && op(ops, 'select')) return { data: stored ? [stored] : [], error: null };
      if (table === 'notification_summaries' && op(ops, 'insert')) { stored = { id: 's1', user_id: 'u1', ...op(ops, 'insert')[1], email_sent: false }; }
      if (table === 'notification_summaries' && op(ops, 'update') && op(ops, 'update')[1].email_sent) stored.email_sent = true;
      return { data: [], error: null };
    }, sent);
    const now = new Date('2026-10-06T18:30:00Z');
    const first = await api.checkAndGenerateNotifications(now);
    assert.equal(first.created, 1);
    assert.equal(sent.length, 1);
    const second = await api.checkAndGenerateNotifications(now);
    assert.equal(second.updated, 0, 'no duplicate items written');
    assert.equal(sent.length, 1, 'no second email');
    assert.equal(stored.items.length, 1);
    assert.ok(!db.calls.some(c => c.table === 'notification_summaries' && op(c.operations, 'update') && op(c.operations, 'update')[1].items), 'summary not rewritten');
  } finally {
    delete process.env.NOTIFICATION_EMAIL_USER; delete process.env.NOTIFICATION_EMAIL_PASS;
  }
});

test('condo installment due days are read from free text and late days fall on month end', () => {
  const { parseDueDay, isDueToday, escapeHtml } = loadTs('lib/notifications.ts', { './supabase': {}, nodemailer: {} });
  assert.equal(parseDueDay('5'), 5);
  assert.equal(parseDueDay('ทุกวันที่ 25'), 25);
  assert.equal(parseDueDay('99'), null);
  assert.equal(parseDueDay(null), null);
  const feb28 = new Date('2027-02-28T00:00:00Z');
  assert.equal(isDueToday(31, feb28), true, 'day 31 is due on the last day of February');
  assert.equal(isDueToday(28, feb28), true);
  assert.equal(isDueToday(31, new Date('2027-03-28T00:00:00Z')), false);
  assert.equal(escapeHtml(`<a href="x">'`), '&lt;a href=&quot;x&quot;&gt;&#39;');
});

function backupModule(rowsByTable, storage = {}) {
  const uploads = [];
  const db = scriptedDatabase((table, ops) => ({ data: page(rowsByTable[table] ?? [], ops), error: null }));
  db.client.storage = {
    from: (bucket) => ({
      list: async (folder, { limit, offset = 0 }) => ({ data: (storage[`${bucket}/${folder}`] ?? []).slice(offset, offset + limit), error: null }),
      download: async () => ({ data: new Blob(['file-bytes']), error: null }),
      upload: async (name, body) => { uploads.push({ bucket, name, size: body.length }); return { error: null }; },
      createSignedUrl: async () => ({ data: { signedUrl: 'https://signed' } }),
      remove: async () => ({ error: null }),
    }),
  };
  const api = loadTs('lib/backup.ts', { './supabase': { supabaseAdmin: db.client }, nodemailer: {} });
  return { api, uploads, db };
}

test('backups export every row, not only the first 1,000 per table', async () => {
  const tenants = Array.from({ length: 2345 }, (_, i) => ({ id: `t${i}` }));
  const { api } = backupModule({ tenants });
  const data = await api.exportAllTables();
  assert.equal(data.tenants.length, 2345);
  assert.ok('notification_summaries' in data, 'notification summaries are backed up');
});

test('a backup with storage files finishes and lists folders past 1,000 entries', async () => {
  const many = Array.from({ length: 1500 }, (_, i) => ({ id: `f${i}`, name: `f${i}.pdf` }));
  const { api, uploads } = backupModule({ condos: [{ id: 'c1' }] }, {
    'documents/': [{ id: null, name: 'condos' }],
    'documents/condos': many,
  });
  const files = await api.listStorageFiles();
  assert.equal(files.length, 1500);
  assert.equal(files[0].path, 'condos/f0.pdf');
  const result = await Promise.race([
    api.createAndUploadBackup({ includeStorage: true }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('backup hung')), 20000)),
  ]);
  assert.equal(result.success, true, result.error);
  assert.equal(result.stats.files, 1500);
  assert.equal(uploads.length, 1);
});

test('old JSON backups are cleaned up along with ZIP backups', async () => {
  const removed = [];
  const { api, db } = backupModule({});
  const names = ['a.zip', 'b.json', 'c.zip', 'd.json', 'notes.txt'];
  db.client.storage.from = () => ({
    list: async () => ({ data: names.map(name => ({ name, created_at: '', metadata: { size: 1 } })), error: null }),
    remove: async (files) => { removed.push(...files); return { error: null }; },
  });
  assert.equal(await api.cleanupOldBackups(2), 2);
  assert.deepEqual(removed, ['c.zip', 'd.json']);
});

test('backup endpoint accepts the secret as a bearer header and rejects wrong ones', async () => {
  process.env.BACKUP_SECRET_KEY = 'right-secret';
  try {
    let listed = 0;
    const route = loadTs('app/api/backup/route.ts', {
      '@/lib/backup': { listBackups: async () => { listed++; return []; } },
    });
    const call = (headers, qs = '') => route.GET(Object.assign(new Request(`http://localhost/api/backup?list=true${qs}`, { headers }), { nextUrl: new URL(`http://localhost/api/backup?list=true${qs}`) }));
    assert.equal((await call({ authorization: 'Bearer wrong-secret' })).status, 401);
    assert.equal((await call({}, '&secret_key=short')).status, 401);
    assert.equal((await call({ authorization: 'Bearer right-secret' })).status, 200);
    assert.equal((await call({}, '&secret_key=right-secret')).status, 200, 'legacy query parameter still works');
    assert.equal(listed, 2);
  } finally {
    delete process.env.BACKUP_SECRET_KEY;
  }
});

test('a document with only an invalid income id is rejected instead of saved with no owner', async () => {
  const db = scriptedDatabase(() => ({ data: [], error: null }));
  let uploaded = 0;
  db.client.storage = { from: () => ({ upload: async () => { uploaded++; return { data: { path: 'x' }, error: null }; } }) };
  const { uploadDocument } = loadTs('app/actions/document-actions.ts', {
    '@/lib/supabase/server': { createAuthenticatedSupabaseClient: async () => db.client },
  });
  const form = new FormData();
  form.append('file', new File(['x'], 'a.pdf'));
  form.append('incomeId', 'not-a-uuid');
  form.append('documentType', 'receipt');
  const result = await uploadDocument(form);
  assert.equal(result.success, false);
  assert.equal(uploaded, 0);
  assert.equal(db.calls.length, 0);
});

test('ending a contract undoes the history row when the tenant update fails', async () => {
  const db = scriptedDatabase((table, ops) => {
    if (table === 'tenant_history' && op(ops, 'insert')) return { data: { id: 'h1' }, error: null };
    if (table === 'tenants') return { data: null, error: { message: 'update failed' } };
    return { data: null, error: null };
  });
  const { endTenantContractAction } = loadTs('app/actions/tenant-actions.ts', {
    '@/lib/supabase/server': { createAuthenticatedSupabaseClient: async () => db.client },
    'next/cache': { revalidatePath() {} },
  });
  const result = await endTenantContractAction('t1', { condo_id: 'c1', full_name: 'A' }, { end_reason: 'expired', actual_end_date: '2026-12-01' });
  assert.equal(result.success, false);
  const undo = db.calls.find(c => c.table === 'tenant_history' && op(c.operations, 'delete'));
  assert.ok(undo, 'history row removed');
  assert.deepEqual(op(undo.operations, 'eq'), ['eq', 'id', 'h1']);
});

test('the yearly personal finance report totals more than 1,000 records', async () => {
  const records = Array.from({ length: 1500 }, (_, i) => ({ id: `r${i}`, amount: 10, type: i % 2 ? 'expense' : 'income', date: '2026-03-31' }));
  const db = scriptedDatabase((table, ops) => ({ data: page(records, ops), error: null }));
  const actions = loadTs('app/actions/personal-finance-actions.ts', {
    '@/lib/supabase/server': { createAuthenticatedSupabaseClient: async () => db.client },
    'next/cache': { revalidatePath() {} },
  });
  const result = await actions.getYearlyPersonalFinanceSummaryAction(2026, 'u1');
  assert.equal(result.success, true);
  const march = result.data[2];
  assert.equal(march.income + march.expense, 15000);
  assert.equal(result.data.reduce((n, m) => n + m.income + m.expense, 0), 15000, 'stays in March');
});

test('days until a date count calendar days, including before 07:00', () => {
  const { daysUntil, toDateValue } = loadTs('lib/date-utils.ts');
  const early = new Date(2026, 9, 7, 3, 0); // 03:00 local on 7 Oct
  assert.equal(daysUntil('2026-10-07', early), 0, 'due today');
  assert.equal(daysUntil('2026-10-08', early), 1);
  assert.equal(daysUntil('2026-10-06', new Date(2026, 9, 7, 23, 0)), -1);
  const d = toDateValue('2026-10-07');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2026, 9, 7, 0]);
});
