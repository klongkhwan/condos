const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('./load-ts.cjs');
const { hookRunner } = require('./hooks.cjs');

function elements(node, result = []) {
  if (!node || typeof node !== 'object') return result;
  if (Array.isArray(node)) { node.forEach(child => elements(child, result)); return result; }
  result.push(node);
  elements(node.props?.children, result);
  elements(node.props?.actions, result);
  return result;
}

test('error feedback remains readable until explicitly dismissed', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hooks = hookRunner();
  let closed = 0;
  global.document = { body: {}, querySelectorAll: () => [] };
  global.MutationObserver = class { observe() {} disconnect() {} };
  const { Notification } = loadTs('components/ui/notification.tsx', {
    react: hooks.react, 'react-dom': { createPortal: element => element },
  });
  const render = () => hooks.render(() => Notification({ message: 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง', type: 'error', onClose: () => closed++ }));
  try {
    render(); const cleanup = hooks.effects.map(effect => effect());
    t.mock.timers.tick(15000);
    assert.equal(closed, 0, 'errors must not disappear before they can be read');
    const toast = render();
    assert.equal(toast.props.role, 'alert');
    const closeButton = elements(toast).find(e => e.type === 'button');
    closeButton.props.onClick();
    render(); const disposeClose = hooks.effects.at(-1)();
    t.mock.timers.tick(300);
    assert.equal(closed, 1);
    cleanup.forEach(dispose => dispose?.());
    disposeClose?.();
  } finally { delete global.document; delete global.MutationObserver; }
});

test('repeating the same notification creates a fresh lifetime', () => {
  const hooks = hookRunner();
  const { useNotification } = loadTs('lib/hooks/use-notification.tsx', { react: hooks.react });
  const render = () => hooks.render(() => useNotification());
  render().setNotification({ message: 'บันทึกสำเร็จ', type: 'success' });
  const first = render().notificationElement.key;
  render().setNotification({ message: 'บันทึกสำเร็จ', type: 'success' });
  assert.notEqual(render().notificationElement.key, first);
});

test('success feedback pauses while focused and resumes its remaining lifetime', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const hooks = hookRunner();
  let closed = 0;
  global.document = { body: {}, querySelectorAll: () => [] };
  global.MutationObserver = class { observe() {} disconnect() {} };
  const { Notification } = loadTs('components/ui/notification.tsx', {
    react: hooks.react, 'react-dom': { createPortal: element => element },
  });
  const render = () => hooks.render(() => Notification({ message: 'บันทึกสำเร็จ', type: 'success', onClose: () => closed++ }));
  try {
    render(); const disposers = hooks.effects.map(effect => effect());
    t.mock.timers.tick(2000);
    render().props.onFocus();
    disposers[2]?.(); // React cleans up the active countdown when focus pauses it.
    render(); hooks.effects.at(-2)();
    t.mock.timers.tick(10000);
    assert.equal(closed, 0);
    render().props.onBlur({ currentTarget: { contains: () => false }, relatedTarget: null });
    render(); const resume = hooks.effects.at(-2)();
    t.mock.timers.tick(3000);
    render(); const finish = hooks.effects.at(-1)();
    t.mock.timers.tick(300);
    assert.equal(closed, 1);
    disposers.forEach(dispose => dispose?.()); resume?.(); finish?.();
  } finally { delete global.document; delete global.MutationObserver; }
});

test('opening a notification still shows its details when marking it read fails', async () => {
  const hooks = hookRunner();
  const summary = { id: 'summary-1', date: '2020-01-02', is_read: false, total_count: 1, high_count: 1, medium_count: 0, items: [] };
  const { default: Page } = loadTs('app/notifications/page.tsx', {
    react: hooks.react,
    '@/components/layout/main-layout': { MainLayout: 'main' },
    '@/components/ui/modal': { Modal: 'modal' },
    '@/components/ui/page-header': { PageHeader: 'header' },
    '@/components/ui/filter-bar': { FilterBar: 'filters', FilterSelect: 'select' },
    '@/components/ui/query-error': { QueryError: 'query-error' },
    '@/lib/auth-context': { useAuth: () => ({ user: { id: 'owner-1' } }) },
    '@/lib/hooks/use-queries': { useNotifications: () => ({ summaries: [summary], loading: false, error: null, unreadCount: 1, markAsRead: async () => { throw new Error('offline'); }, markAllAsRead: async () => {}, refetch() {} }) },
  });
  const render = () => hooks.render(() => Page());
  const card = elements(render()).find(e => e.key === summary.id);
  assert.ok(card, 'older notifications should not be hidden by a default year filter');
  assert.equal(card.type, 'button', 'notification cards must support keyboard activation');
  await assert.doesNotReject(card.props.onClick());
  const tree = elements(render());
  assert.ok(tree.find(e => e.props?.isOpen && e.props?.title?.includes('การแจ้งเตือน')));
  assert.ok(tree.find(e => e.props?.message?.includes('สถานะอ่าน')));
});
