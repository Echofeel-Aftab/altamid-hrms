import { Router, UrlTree } from '@angular/router';

const AUTH_PATHS = ['/login', '/forgot', '/reset', '/start'];

/** Same-app path only — blocks open redirects like //evil.com. */
export function safeReturnUrl(value: string | null | undefined): string {
  const raw = String(value || '').trim();
  if (!raw.startsWith('/') || raw.startsWith('//')) return '';
  const path = raw.split('?')[0].split('#')[0];
  if (AUTH_PATHS.some((prefix) => path === prefix || path.startsWith(prefix + '/'))) return '';
  return raw;
}

export function isAuthRoute(url: string): boolean {
  const path = (url || '/').split('?')[0].split('#')[0] || '/';
  return AUTH_PATHS.some((prefix) => path === prefix || path.startsWith(prefix + '/'));
}

export function loginTree(
  router: Router,
  opts?: { reason?: string; returnUrl?: string | null },
): UrlTree {
  const queryParams: Record<string, string> = {};
  if (opts?.reason) queryParams['reason'] = opts.reason;
  const back = safeReturnUrl(opts?.returnUrl);
  if (back) queryParams['returnUrl'] = back;
  return router.createUrlTree(['/login'], { queryParams });
}
