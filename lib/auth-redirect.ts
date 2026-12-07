/** Accept only known local pages so sign-in cannot redirect to another site. */
export function safeAuthRedirect(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/dashboard'
  const url = new URL(value, 'https://local.invalid')
  const pages = ['/dashboard', '/condos', '/tenants', '/tenant-history', '/rent', '/financials', '/personal-finance', '/reports', '/notifications']
  return url.origin === 'https://local.invalid' && pages.includes(url.pathname) ? `${url.pathname}${url.search}${url.hash}` : '/dashboard'
}
