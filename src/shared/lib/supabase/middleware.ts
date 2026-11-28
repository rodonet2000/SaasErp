import { NextResponse, type NextRequest } from 'next/server'
import { verifyToken, SESSION_COOKIE } from '@/shared/lib/db/auth'

export async function updateSession(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value ?? null
  const session = token ? await verifyToken(token) : null

  const pathname = request.nextUrl.pathname
  const isPortalAuthRoute = pathname.startsWith('/portal-login')
  const isInternalAuthRoute = pathname.startsWith('/login') || pathname.startsWith('/signup')
  // Portal público de autofactura: sin login, accesible con o sin sesión.
  const isPublicPortalRoute = pathname.startsWith('/autofactura')
  const isAuthRoute = isInternalAuthRoute || isPortalAuthRoute || isPublicPortalRoute
  const isPortalRoute = pathname.startsWith('/portal')

  if (!session && !isAuthRoute) {
    const url = request.nextUrl.clone()
    url.pathname = isPortalRoute ? '/portal-login' : '/login'
    return NextResponse.redirect(url)
  }

  if (session && isAuthRoute && !isPublicPortalRoute) {
    const url = request.nextUrl.clone()
    if (session.role === 'doctor' && isPortalAuthRoute) {
      url.pathname = '/portal'
      return NextResponse.redirect(url)
    }
    if (session.role !== 'doctor' && isInternalAuthRoute) {
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }
  }

  if (session && isPortalRoute) {
    if (session.role !== 'doctor') {
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }
  }

  return NextResponse.next()
}
