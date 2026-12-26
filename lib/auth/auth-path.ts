const AUTH_ALIAS_PATHS = new Set([
  '/auth',
  '/sign-in',
  '/signin',
  '/login',
  '/log-in',
  '/sign-up',
  '/signup',
])

export function isAuthPath(pathname: string) {
  return pathname.startsWith('/auth/') || AUTH_ALIAS_PATHS.has(pathname)
}
