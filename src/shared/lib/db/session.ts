import 'server-only'
import { cookies } from 'next/headers'
import { verifyToken, SESSION_COOKIE, type SessionPayload } from './auth'
import { setTenantContext } from './session-context'

// Re-exportada por compatibilidad — la constante real vive en `auth.ts`
// (Edge-safe) para que `src/shared/lib/supabase/middleware.ts` (Edge
// Middleware) no tenga que importar este archivo, que sí depende de
// `node:async_hooks` vía `session-context.ts` (ver PRP-011 Fase 6).
export { SESSION_COOKIE }

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null
  const session = await verifyToken(token)
  if (session) {
    // Puebla el contexto de tenant/rol (AsyncLocalStorage) para que los
    // pool.query() posteriores dentro de esta misma cadena de `await` fijen
    // `app.tenant_id`/`app.role` automáticamente (ver PRP-011 Fase 1,
    // session-context.ts). No cambia el contrato de getSession(): sigue
    // devolviendo el mismo SessionPayload de siempre.
    setTenantContext({ tenantId: session.tenantId, role: session.role, userId: session.userId })
  }
  return session
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })
}

export async function clearSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}
