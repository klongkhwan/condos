const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs, mockDatabase } = require('./load-ts.cjs');
const { hookRunner } = require('./hooks.cjs');

const tenantId = '11111111-1111-4111-8111-111111111111';
const validPayment = { tenant_id: tenantId, amount: 5000, due_date: '2099-01-01', status: 'unpaid' };

function paymentActions(db = mockDatabase()) {
  return { db, actions: loadTs('app/actions/rent-actions.ts', {
    '@/lib/supabase/server': { createAuthenticatedSupabaseClient: async () => db.client, createSupabaseServerClient: async () => db.client },
    'next/cache': { revalidatePath() {} },
  }) };
}

test('a payment changed from paid to unpaid clears the stored payment date', async () => {
  const { db, actions } = paymentActions();
  const result = await actions.updatePaymentAction('payment-1', { ...validPayment, paid_date: '2026-01-01' });
  assert.equal(result.success, true);
  const persisted = db.calls[0].operations.find(op => op[0] === 'update')[1];
  assert.equal(persisted.paid_date, null);
});

test('payment actions reject zero, negative and non-finite amounts before writing', async () => {
  for (const amount of [0, -1, NaN, Infinity]) {
    const { db, actions } = paymentActions();
    assert.equal((await actions.createPaymentAction({ ...validPayment, amount })).success, false);
    assert.equal(db.calls.length, 0);
  }
});

test('paid payments require a valid payment date', async () => {
  const { db, actions } = paymentActions();
  assert.equal((await actions.createPaymentAction({ ...validPayment, status: 'paid' })).success, false);
  assert.equal((await actions.createPaymentAction({ ...validPayment, status: 'paid', paid_date: '2026-02-30' })).success, false);
  assert.equal(db.calls.length, 0);
});

test('payment actions strip client-supplied ids and normalize overdue status', async () => {
  const { db, actions } = paymentActions();
  await actions.createPaymentAction({ ...validPayment, due_date: '2000-01-01', id: 'untrusted', created_at: '2000-01-01' });
  const persisted = db.calls[0].operations.find(op => op[0] === 'insert')[1][0];
  assert.equal(persisted.status, 'overdue');
  assert.equal(persisted.id, undefined);
});

test('calendar status respects midnight in Bangkok and preserves paid status', () => {
  const { bangkokToday, paymentStatusOnDate } = loadTs('lib/payment-validation.ts');
  assert.equal(bangkokToday(new Date('2026-10-06T18:00:00Z')), '2026-10-07');
  assert.equal(paymentStatusOnDate('unpaid', '2026-10-07', '2026-10-07'), 'unpaid');
  assert.equal(paymentStatusOnDate('unpaid', '2026-10-06', '2026-10-07'), 'overdue');
  assert.equal(paymentStatusOnDate('paid', '2026-10-06', '2026-10-07'), 'paid');
});

function queries(db) {
  const mocks = { '@/lib/supabase': { supabase: db.client }, './supabase': { supabase: db.client }, '@tanstack/react-query': {} };
  mocks['../database'] = loadTs('lib/database.ts', mocks);
  return loadTs('lib/hooks/use-queries.ts', mocks, 'export { fetchCondos, fetchTenants, fetchPayments, fetchFinancialRecords, fetchTenantHistory };');
}

test('loading payments never mutates the database and returns effective overdue status', async () => {
  const db = mockDatabase({ rows: { condos: [{ id: 'c1' }], rent_payments: [{ id: 'p1', status: 'unpaid', due_date: '2000-01-01', tenant: { condo_id: 'c1' } }] } });
  const result = await queries(db).fetchPayments('user-1');
  assert.equal(result[0].status, 'overdue');
  assert.equal(db.calls.some(call => call.operations.some(op => op[0] === 'update')), false);
});

test('a payment response uses one Bangkok calendar date across midnight and refreshes it for the next response', async () => {
  const rows = [
    { id: 'p1', status: 'unpaid', due_date: '2026-10-22', amount: 123, tenant: { full_name: 'Preserved' } },
    { id: 'p2', status: 'overdue', due_date: '2026-10-22', amount: 456 },
    { id: 'p3', status: 'paid', due_date: '2026-10-22', paid_date: '2026-10-21', notes: 'Preserved' },
  ];
  const db = mockDatabase({ rows: { rent_payments: rows } });
  const api = queries(db);
  const RealDate = Date;
  let ticks = 0;
  const beforeMidnight = RealDate.parse('2026-10-22T16:59:59.999Z');
  const afterMidnight = RealDate.parse('2026-10-22T17:00:00Z');
  global.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [ticks++ === 0 ? beforeMidnight : afterMidnight])); }
  };
  try {
    const first = await api.fetchPayments('user-1');
    assert.deepEqual(first.map(p => p.status), ['unpaid', 'unpaid', 'paid']);
    assert.deepEqual(first.map(({ status, ...rest }) => rest), rows.map(({ status, ...rest }) => rest));
    assert.deepEqual(rows.map(p => p.status), ['unpaid', 'overdue', 'paid']);
    const next = await api.fetchPayments('user-1');
    assert.deepEqual(next.map(p => p.status), ['overdue', 'overdue', 'paid']);
    assert.ok(db.calls.every(call => call.operations.every(([operation]) => !['insert', 'update', 'delete'].includes(operation))));
  } finally { global.Date = RealDate; }
});

test('payment responses handle missing owners, null data and empty results', async () => {
  const db = mockDatabase({ rows: { rent_payments: null } });
  assert.equal((await db.client.from('rent_payments').select('*')).data, null);
  db.calls.length = 0;
  const api = queries(db);
  assert.deepEqual(await api.fetchPayments(), []);
  assert.equal(db.calls.length, 0);
  assert.deepEqual(await api.fetchPayments('user-1'), []);
  assert.deepEqual(await queries(mockDatabase()).fetchPayments('user-1'), []);
});

test('failed condo, payment and financial loads propagate errors instead of showing zero totals', async () => {
  const db = mockDatabase({ error: new Error('offline') });
  const api = queries(db);
  for (const name of ['fetchCondos', 'fetchPayments', 'fetchFinancialRecords', 'fetchTenants', 'fetchTenantHistory']) {
    await assert.rejects(api[name]('user-1'), /offline/);
  }
});

test('query filters scope each request to the signed-in owner', async () => {
  const db = mockDatabase();
  const api = queries(db);
  await Promise.all([api.fetchTenants('user-1'), api.fetchPayments('user-1'), api.fetchFinancialRecords('user-1'), api.fetchTenantHistory('user-1')]);
  for (const call of db.calls) assert.ok(call.operations.some(op => op[0] === 'eq' && op[1].endsWith('user_id') && op[2] === 'user-1'));
});

test('profile writes reject attempts to edit another account and unauthenticated callers', async () => {
  let writes = 0;
  let authUser = { id: 'own-id' };
  const action = loadTs('app/actions/user-actions.ts', {
    '@/lib/supabase': { supabaseAdmin: {} },
    '@/lib/database': { userService: { update: async () => { writes++; return {}; } } },
    '@/lib/supabase/server': { createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: authUser }, error: null }) } }) },
  });
  const form = new FormData();
  form.set('userId', 'another-id'); form.set('full_name', 'Example');
  assert.equal((await action.updateUserProfile(form)).success, false);
  authUser = null;
  assert.equal((await action.updateUserProfile(form)).success, false);
  assert.equal(writes, 0);
});

test('safe login redirects preserve internal destination and reject external URLs', () => {
  const { safeAuthRedirect } = loadTs('lib/auth-redirect.ts');
  assert.equal(safeAuthRedirect('/rent?month=2026-10'), '/rent?month=2026-10');
  for (const url of ['https://example.com', '//example.com', '/\\example.com', '/login', '/unknown']) assert.equal(safeAuthRedirect(url), '/dashboard');
});

test('auth callback returns synchronously and a failed profile load stops loading with an error', async () => {
  const hooks = hookRunner();
  let listener;
  const api = loadTs('lib/auth-context.tsx', {
    react: hooks.react,
    './supabase/client': { supabase: { auth: { onAuthStateChange: fn => { listener = fn; return { data: { subscription: { unsubscribe() {} } } }; }, getSession: async () => ({ data: { session: null } }) } } },
    './database': { userService: { getById: async () => { throw new Error('offline'); } } },
    'next/navigation': { useRouter: () => ({ replace() {} }) },
    '@tanstack/react-query': { useQueryClient: () => ({ clear() {} }) },
    '@/app/actions/user-actions': { ensureUserProfile: async () => null },
  });
  hooks.render(() => api.AuthProvider({ children: null }));
  const dispose = hooks.effects[0]();
  assert.equal(listener('SIGNED_IN', { user: { id: 'own-id' } }), undefined);
  await new Promise(resolve => setTimeout(resolve, 15));
  const context = hooks.render(() => api.AuthProvider({ children: null })).props.value;
  assert.equal(context.isLoading, false);
  assert.match(context.authError, /ลองอีกครั้ง/);
  dispose();
});

test('same-account auth events and profile refresh keep open forms mounted', async () => {
  const hooks = hookRunner();
  let listener, resolveProfile, rejectProfile;
  let reads = 0;
  const queryClient = { clear() {} };
  const api = loadTs('lib/auth-context.tsx', {
    react: hooks.react,
    './supabase/client': { supabase: { auth: {
      onAuthStateChange: fn => { listener = fn; return { data: { subscription: { unsubscribe() {} } } }; },
      getUser: async () => ({ data: { user: { id: 'own-id' } }, error: null }),
    } } },
    './database': { userService: { getById: async () => {
      reads++;
      if (reads === 1) return { id: 'own-id', full_name: 'Original' };
      return new Promise((resolve, reject) => { resolveProfile = resolve; rejectProfile = reject; });
    } } },
    'next/navigation': { useRouter: () => ({ replace() {} }) },
    '@tanstack/react-query': { useQueryClient: () => queryClient },
    '@/app/actions/user-actions': { ensureUserProfile: async () => null },
  });
  const render = () => hooks.render(() => api.AuthProvider({ children: null })).props.value;
  render(); const dispose = hooks.effects[0]();
  listener('INITIAL_SESSION', { user: { id: 'own-id' } });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(render().isLoading, false);
  listener('SIGNED_IN', { user: { id: 'own-id' } });
  assert.equal(render().isLoading, false, 'tab focus must preserve the form subtree');
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(reads, 1, 'repeated SIGNED_IN must not refetch a loaded account');
  listener('USER_UPDATED', { user: { id: 'own-id' } });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(render().isLoading, false, 'password updates refresh in the background');
  resolveProfile({ id: 'own-id', full_name: 'Updated' });
  await new Promise(resolve => setTimeout(resolve, 0));
  const refresh = render().refetchUser();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(render().isLoading, false, 'explicit profile refresh preserves open forms');
  resolveProfile({ id: 'own-id', full_name: 'Latest' });
  await refresh;
  assert.equal(render().user.full_name, 'Latest');
  const failedRefresh = render().refetchUser();
  await new Promise(resolve => setTimeout(resolve, 0));
  rejectProfile(new Error('offline'));
  await failedRefresh;
  assert.equal(render().isLoading, false);
  assert.equal(render().user.full_name, 'Latest');
  assert.match(render().authError, /ลองอีกครั้ง/);
  listener('SIGNED_OUT', null);
  listener('SIGNED_IN', { user: { id: 'own-id' } });
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(render().isLoading, true, 'an account transition blocks until its new profile loads');
  resolveProfile({ id: 'own-id', full_name: 'New session' });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(render().user.full_name, 'New session');
  dispose();
});

test('payment editor closes after saving successfully', async () => {
  const hooks = hookRunner();
  const api = loadTs('app/rent/hooks/use-payment-editor.ts', {
    react: hooks.react,
    '@/lib/hooks/use-queries': { useDocuments: () => ({ documents: [], loading: false }) },
    '@/lib/hooks/use-document-manager': { useDocumentManager: () => ({ uploadedFiles: [], isUploading: false, resetUpload() {} }) },
    '@/app/actions/rent-actions': { createPaymentAction: async () => ({ success: true, data: { id: 'p1' } }) },
  });
  const render = () => hooks.render(() => api.usePaymentEditor({ tenants: [], notify() {}, onSaved() {}, onDocumentsChanged() {} }));
  let editor = render(); editor.openCreate(); editor = render();
  editor.setField('tenant_id', tenantId); editor.setField('amount', '5000'); editor.setField('due_date', '2099-01-01');
  await render().handleSubmit({ preventDefault() {} });
  assert.equal(render().isOpen, false);
});

test('failed attachment keeps the saved payment open so retry updates instead of creating a duplicate', async () => {
  const hooks = hookRunner();
  let inserts = 0, updates = 0, attempt = 0;
  const api = loadTs('app/rent/hooks/use-payment-editor.ts', {
    react: hooks.react,
    '@/lib/hooks/use-queries': { useDocuments: () => ({ documents: [], loading: false }) },
    '@/lib/hooks/use-document-manager': { useDocumentManager: () => ({ uploadedFiles: [new File(['x'], 'receipt.png')], isUploading: false, resetUpload() {}, upload: async () => ++attempt > 1 }) },
    '@/app/actions/rent-actions': {
      createPaymentAction: async () => { inserts++; return { success: true, data: { ...validPayment, id: 'saved-id' } }; },
      updatePaymentAction: async () => { updates++; return { success: true }; },
    },
  });
  const render = () => hooks.render(() => api.usePaymentEditor({ tenants: [], notify() {}, onSaved() {}, onDocumentsChanged() {} }));
  let editor = render(); editor.openCreate(); editor = render();
  editor.setField('tenant_id', tenantId); editor.setField('amount', '5000'); editor.setField('due_date', '2099-01-01');
  await render().handleSubmit({ preventDefault() {} });
  assert.equal(render().isOpen, true);
  assert.equal(render().selectedPayment.id, 'saved-id');
  await render().handleSubmit({ preventDefault() {} });
  assert.equal(inserts, 1); assert.equal(updates, 1); assert.equal(render().isOpen, false);
});

test('partial document upload removes completed files from the retry queue', async t => {
  t.mock.method(console, 'error', () => {});
  const hooks = hookRunner();
  let attempt = 0, refreshes = 0;
  const api = loadTs('lib/hooks/use-document-manager.ts', {
    react: hooks.react,
    '@/app/actions/document-actions': { uploadDocument: async () => ++attempt === 1 ? { success: true } : { success: false, message: 'offline' } },
  });
  const render = () => hooks.render(() => api.useDocumentManager({ notify() {}, onChanged() { refreshes++; } }));
  const first = new File(['1'], 'one.png'), second = new File(['2'], 'two.png');
  render().setUploadedFiles([first, second]);
  assert.equal(await render().upload(() => ({ paymentId: 'saved-id' }), { documentType: 'receipt' }), false);
  assert.deepEqual(render().uploadedFiles.map(f => f.name), ['two.png']);
  assert.equal(refreshes, 1);
});

test('notification cron fails closed when its secret is missing', async () => {
  const previous = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  let runs = 0;
  try {
    const api = loadTs('app/api/notifications/check/route.ts', {
      'next/server': { NextResponse: { json: (data, init) => Response.json(data, init) } },
      '@/lib/notifications': { checkAndGenerateNotifications: async () => { runs++; return { success: true }; } },
    });
    const response = await api.GET(new Request('http://localhost/api/notifications/check'));
    assert.equal(response.status, 503); assert.equal(runs, 0);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = previous;
  }
});

test('failed email confirmation returns to login rather than claiming a usable session', async () => {
  const api = loadTs('app/auth/callback/route.ts', {
    'next/server': { NextResponse: { redirect: url => new Response(null, { status: 307, headers: { location: String(url) } }) } },
    '@/lib/supabase/server': { createSupabaseServerClient: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: new Error('expired') }) } }) },
  });
  const response = await api.GET(new Request('http://localhost/auth/callback?code=expired'));
  assert.equal(response.headers.get('location'), 'http://localhost/login?error=confirmation');
});
