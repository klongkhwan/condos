const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { loadTs } = require('./load-ts.cjs');

// Keep React and each real page/component intact; substitute only auth/network
// boundaries. A failed fetch must not render misleading zero totals or empty data.
for (const page of ['condos', 'tenants', 'rent', 'financials', 'dashboard', 'reports', 'tenant-history', 'personal-finance', 'notifications']) {
  test(`${page} shows an error and retry action when its data fails to load`, () => {
    const query = () => ({ condos: [], tenants: [], payments: [], incomeRecords: [], expenseRecords: [], tenantHistory: [], records: [], summaries: [], documents: [], summary: { total_income: 0, total_expense: 0 }, loading: false, error: 'offline', refetch: async () => {}, refresh: async () => {}, unreadCount: 0, totalItems: 0 });
    const mocks = {
      '@/components/layout/main-layout': { MainLayout: ({ children }) => React.createElement('main', null, children) },
      '@/lib/auth-context': { useAuth: () => ({ user: { id: 'test-owner' } }) },
      '@/lib/hooks/use-queries': {
        useCondos: query, useTenants: query, useRentPayments: query, useFinancialRecords: query,
        useTenantHistory: query, useNotifications: query, useDocuments: query, useArchivedTenant: query,
        useDataInvalidation: () => ({ afterTenantChange() {}, afterDocumentChange() {}, afterFinancialChange() {}, afterPaymentChange() {}, afterCondoChange() {} }),
      },
      '@/lib/hooks/use-personal-finances': { usePersonalFinancesByMonth: query },
      '@/lib/hooks/use-document-manager': { useDocumentManager: () => ({ uploadedFiles: [], isUploading: false, resetUpload() {} }) },
      '@tanstack/react-query': { useQueryClient: () => ({ invalidateQueries: async () => {} }) },
      '@/lib/supabase': { supabase: {} },
      '@/lib/supabase/client': { supabase: {} },
    };
    for (const action of ['user', 'tenant', 'rent', 'condo', 'document', 'financial', 'personal-finance']) mocks[`@/app/actions/${action}-actions`] = {};
    const Page = loadTs(`app/${page}/page.tsx`, mocks).default;
    const html = renderToStaticMarkup(React.createElement(Page));
    assert.match(html, /โหลดข้อมูลไม่สำเร็จ/);
    assert.match(html, /ลองอีกครั้ง/);
    assert.match(html, /role="alert"/);
    assert.doesNotMatch(html, /<table|฿0/);
  });
}

test('background account errors keep the current screen available with a retry alert', () => {
  const { MainLayout } = loadTs('components/layout/main-layout.tsx', {
    '@/lib/auth-context': { useAuth: () => ({ user: { id: 'own-id' }, isLoading: false, authError: 'โหลดข้อมูลบัญชีไม่สำเร็จ', refetchUser() {}, logout() {} }) },
    './sidebar': { Sidebar: () => null, MobileHeader: () => null },
    '@/components/ui/profile-settings-modal': { ProfileSettingsModal: () => null },
    '@/components/AuthInitializer': { AuthInitializer: () => null },
    'next/navigation': { useRouter: () => ({ push() {} }) },
  });
  const html = renderToStaticMarkup(React.createElement(MainLayout, null, 'unsaved-form-subtree'));
  assert.match(html, /unsaved-form-subtree/);
  assert.match(html, /role="alert"/);
  assert.match(html, /ลองอีกครั้ง/);
});

for (const state of ['loading', 'empty', 'success']) {
  test(`shared table renders an accessible ${state} state`, () => {
    const { DataTable } = loadTs('components/ui/data-table.tsx');
    const html = renderToStaticMarkup(React.createElement(DataTable, {
      data: state === 'success' ? [{ id: 'record-1', name: 'Example tenant' }] : [],
      columns: [{ key: 'name', header: 'ชื่อ' }],
      loading: state === 'loading', onRowClick() {},
    }));
    if (state === 'loading') assert.match(html, /role="status" aria-label="กำลังโหลดข้อมูล"/);
    if (state === 'empty') assert.match(html, /role="status"[^>]*>ไม่มีข้อมูล/);
    if (state === 'success') {
      assert.match(html, /Example tenant/);
      assert.match(html, /tabindex="0"/);
      assert.match(html, /scope="col"/);
    }
  });
}
